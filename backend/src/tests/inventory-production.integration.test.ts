import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { v2 as cloudinary } from "cloudinary";

import { Category } from "../models/category.model.js";
import { Product } from "../models/product.model.js";
import { RawMaterial } from "../models/rawMaterial.model.js";
import { User } from "../models/user.model.js";
import { Variant } from "../models/variant.model.js";
import inventoryService from "../services/inventory.service.js";

type ApiEnvelope<T> = {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
};

type MockUploader = {
  upload: (path: string, options?: unknown) => Promise<{
    secure_url: string;
    public_id: string;
  }>;
  destroy: (publicId: string, options?: unknown) => Promise<unknown>;
};

const readJson = async <T>(response: Response) =>
  (await response.json()) as ApiEnvelope<T>;

const closeServer = async (server: Server) =>
  new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });

test(
  "isolated replica-set inventory workflow preserves valuation and transaction safety",
  { timeout: 180_000 },
  async () => {
    const replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    const databaseName = "shaan_v1_release_audit";
    const originalUpload = (cloudinary.uploader as MockUploader).upload;
    const originalDestroy = (cloudinary.uploader as MockUploader).destroy;
    const mockUploader = cloudinary.uploader as unknown as MockUploader;
    const uploadedPublicIds: string[] = [];
    const destroyedPublicIds: string[] = [];
    let server: Server | undefined;

    try {
      // These values exist only in this test process and replace every
      // database-affecting setting before the app is imported.
      // Connect directly to the generated replica-set URI before loading the
      // app, so request handling sees an already-isolated Mongoose connection
      // and never reads MONGODB_URI from user configuration.
      process.env.NODE_ENV = "test";
      process.env.DEPLOYMENT_ENVIRONMENT = "test";
      process.env.ACCESS_TOKEN_SECRET = "isolated-test-access-secret";
      process.env.ACCESS_TOKEN_EXPIRY = "1h";
      process.env.REFRESH_TOKEN_SECRET = "isolated-test-refresh-secret";
      process.env.REFRESH_TOKEN_EXPIRY = "1d";
      process.env.CORS_ORIGIN = "http://isolated.test";
      process.env.MONGODB_DB_NAME = databaseName;

      await mongoose.connect(replSet.getUri(databaseName));

      mockUploader.upload = async () => {
        const publicId = `isolated-product-${uploadedPublicIds.length + 1}`;
        uploadedPublicIds.push(publicId);
        return {
          secure_url: `https://mock.cloudinary.test/${publicId}.png`,
          public_id: publicId,
        };
      };
      mockUploader.destroy = async (publicId) => {
        destroyedPublicIds.push(publicId);
        return { result: "ok" };
      };

      // Import only after test-only configuration and mock installation.
      const { default: app } = await import("../app.js");
      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}/api/v1`;

      const request = async <T>(
        path: string,
        init: RequestInit = {}
      ) => {
        const response = await fetch(`${baseUrl}${path}`, init);
        return { response, body: await readJson<T>(response) };
      };

      // The health request verifies the app against the real isolated replica
      // set. Subsequent workflow mutations exercise actual transactions.
      const health = await request<{ status: string }>("/");
      assert.equal(health.response.status, 200);
      assert.equal(health.body.data.status, "OK");

      const admin = await User.create({
        fullName: "Isolated Admin",
        email: "isolated-admin@example.test",
        password: "safe-test-password",
        role: "admin",
      });
      const adminToken = jwt.sign(
        {
          _id: admin._id.toString(),
          email: admin.email,
          fullName: admin.fullName,
          role: admin.role,
        },
        process.env.ACCESS_TOKEN_SECRET!,
        { expiresIn: "1h" }
      );
      const authHeaders = { Authorization: `Bearer ${adminToken}` };
      const shopper = await User.create({
        fullName: "Isolated Shopper",
        email: "isolated-shopper@example.test",
        password: "safe-test-shopper-password",
        role: "user",
      });
      const shopperToken = jwt.sign(
        {
          _id: shopper._id.toString(),
          email: shopper.email,
          fullName: shopper.fullName,
          role: shopper.role,
        },
        process.env.ACCESS_TOKEN_SECRET!,
        { expiresIn: "1h" }
      );

      const category = await Category.create({
        name: "Isolated Test Category",
        description: "Fixture category for release verification",
        image: "https://mock.cloudinary.test/category.png",
        imagePublicId: "isolated-category",
      });

      const productForm = new FormData();
      productForm.set("name", "Isolated White Oud");
      productForm.set("description", "A release-audit product fixture");
      productForm.set("categoryId", category._id.toString());
      productForm.set("gender", "unisex");
      productForm.set("longevity", "Long lasting");
      productForm.set("sillage", "Moderate");
      productForm.set("concentration", "Attar");
      productForm.set("isPublished", "true");
      productForm.set(
        "fragranceNotes",
        JSON.stringify({
          top: { notes: ["Bergamot"] },
          heart: { notes: ["Oud"] },
          base: { notes: ["Musk"] },
        })
      );
      productForm.set(
        "variants",
        JSON.stringify([{ volume: 3, price: 100, stock: 0, isAvailable: true }])
      );
      productForm.append(
        "images",
        new Blob([Uint8Array.from([137, 80, 78, 71])], {
          type: "image/png",
        }),
        "isolated.png"
      );

      const productModel = Product as unknown as {
        exists: typeof Product.exists;
      };
      const categoryModel = Category as unknown as {
        findById: typeof Category.findById;
      };
      const originalProductExists = productModel.exists;
      const originalCategoryFindById = categoryModel.findById;
      let duplicateCheckCompleted = false;
      let categoryReadBeganAfterDuplicateCheck = false;

      // The original implementation invoked these session-bound reads via
      // Promise.all. This probe makes the second read fail if it starts before
      // the first one resolves, making the regression deterministic even when
      // a particular MongoDB driver version does not surface the transaction
      // number error on every parallel read.
      productModel.exists = (() =>
        ({
          session: async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            duplicateCheckCompleted = true;
            return null;
          },
        })) as unknown as typeof Product.exists;
      categoryModel.findById = (() =>
        ({
          session: async () => {
            categoryReadBeganAfterDuplicateCheck = duplicateCheckCompleted;
            if (!duplicateCheckCompleted) {
              throw new Error("Session-bound reads were started concurrently");
            }

            return category;
          },
        })) as unknown as typeof Category.findById;

      // This executes the exact route that formerly ran parallel operations
      // on one transaction session. On a replica set it must commit without a
      // transaction-number error and create only zero-stock variants.
      let productResponse: {
        response: Response;
        body: ApiEnvelope<{
          product: { _id: string };
          variants: Array<{
            _id: string;
            stock: number;
            averageCostPerUnit: number;
          }>;
        }>;
      };

      try {
        productResponse = await request<{
          product: { _id: string };
          variants: Array<{
            _id: string;
            stock: number;
            averageCostPerUnit: number;
          }>;
        }>("/admin/products", {
          method: "POST",
          headers: authHeaders,
          body: productForm,
        });
      } finally {
        productModel.exists = originalProductExists;
        categoryModel.findById = originalCategoryFindById;
      }
      assert.equal(productResponse.response.status, 201);
      assert.equal(productResponse.body.success, true);
      assert.equal(categoryReadBeganAfterDuplicateCheck, true);
      assert.equal(productResponse.body.data.variants.length, 1);
      assert.equal(productResponse.body.data.variants[0]?.stock, 0);
      assert.equal(productResponse.body.data.variants[0]?.averageCostPerUnit, 0);
      const productId = productResponse.body.data.product._id;
      const variantId = productResponse.body.data.variants[0]!._id;

      const replacementImagesForm = new FormData();
      replacementImagesForm.append(
        "images",
        new Blob([Uint8Array.from([137, 80, 78, 71])], {
          type: "image/png",
        }),
        "replacement-one.png"
      );
      replacementImagesForm.append(
        "images",
        new Blob([Uint8Array.from([137, 80, 78, 71])], {
          type: "image/png",
        }),
        "replacement-two.png"
      );
      const replacementResponse = await request<{
        images: Array<{ publicId: string }>;
      }>(`/admin/products/${productId}/images`, {
        method: "PATCH",
        headers: authHeaders,
        body: replacementImagesForm,
      });
      assert.equal(replacementResponse.response.status, 200);
      assert.deepEqual(
        replacementResponse.body.data.images.map((image) => image.publicId),
        ["isolated-product-2", "isolated-product-3"]
      );
      assert.deepEqual(destroyedPublicIds, ["isolated-product-1"]);
      assert.deepEqual(
        (await Product.findById(productId).lean())?.images.map(
          (image) => image.publicId
        ),
        ["isolated-product-2", "isolated-product-3"]
      );
      const variantAfterImageUpdate = await Variant.findById(variantId).lean();
      assert.equal(variantAfterImageUpdate?.stock, 0);
      assert.equal(variantAfterImageUpdate?.averageCostPerUnit, 0);

      const supplierResponse = await request<{ _id: string }>("/suppliers", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Isolated Supplier",
          phone: "+919999999999",
        }),
      });
      assert.equal(supplierResponse.response.status, 201);
      const supplierId = supplierResponse.body.data._id;

      const rawMaterialResponse = await request<{ _id: string }>(
        "/raw-materials",
        {
          method: "POST",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Isolated White Oud Oil",
            sku: "ISO-WO-001",
            productId,
            densityGramsPerMl: 0.8,
            minimumStockGrams: 10,
          }),
        }
      );
      assert.equal(rawMaterialResponse.response.status, 201);
      const rawMaterialId = rawMaterialResponse.body.data._id;

      const purchaseResponse = await request<{
        _id: string;
        totalAmount: number;
        paymentStatus: string;
        items: Array<{ landedCostPerGram: number }>;
      }>("/purchases", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          items: [
            {
              rawMaterialId,
              quantityGrams: 100,
              costPerGram: 5,
            },
          ],
          additionalCosts: 50,
          paidAmount: 300,
          notes: "Isolated release-audit purchase",
        }),
      });
      assert.equal(purchaseResponse.response.status, 201);
      assert.equal(purchaseResponse.body.data.totalAmount, 550);
      assert.equal(purchaseResponse.body.data.paymentStatus, "PARTIAL");
      assert.equal(purchaseResponse.body.data.items[0]?.landedCostPerGram, 5.5);

      const rawMaterialAfterPurchase = await RawMaterial.findById(rawMaterialId).lean();
      assert.equal(rawMaterialAfterPurchase?.stockGrams, 100);
      assert.equal(rawMaterialAfterPurchase?.averageCostPerGram, 5.5);

      const productionResponse = await request<{
        _id: string;
        consumedGrams: number;
        outputs: Array<{ totalCostPerBottle: number; bottleCount: number }>;
      }>("/production", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          rawMaterialId,
          outputs: [
            {
              variantId,
              bottleCount: 10,
              packagingCostPerBottle: 2,
            },
          ],
          notes: "Isolated release-audit bottling batch",
        }),
      });
      assert.equal(productionResponse.response.status, 201);
      assert.equal(productionResponse.body.data.consumedGrams, 24);
      assert.equal(productionResponse.body.data.outputs[0]?.totalCostPerBottle, 15.2);
      assert.equal(productionResponse.body.data.outputs[0]?.bottleCount, 10);

      const [rawMaterialAfterProduction, variantAfterProduction] = await Promise.all([
        RawMaterial.findById(rawMaterialId).lean(),
        Variant.findById(variantId).lean(),
      ]);
      assert.equal(rawMaterialAfterProduction?.stockGrams, 76);
      assert.equal(variantAfterProduction?.stock, 10);
      assert.equal(variantAfterProduction?.averageCostPerUnit, 15.2);

      // A separately created unpublished product must stay out of the public
      // catalogue. The public representation of the stocked product must not
      // expose its internal valuation field.
      const unpublishedForm = new FormData();
      for (const [key, value] of productForm.entries()) {
        if (
          key !== "images" &&
          key !== "name" &&
          key !== "isPublished" &&
          key !== "variants"
        ) {
          unpublishedForm.append(key, value);
        }
      }
      unpublishedForm.set("name", "Isolated Hidden Oud");
      unpublishedForm.set("isPublished", "false");
      unpublishedForm.set(
        "variants",
        JSON.stringify([{ volume: 6, price: 125, stock: 0, isAvailable: true }])
      );
      unpublishedForm.append(
        "images",
        new Blob([Uint8Array.from([137, 80, 78, 71])], {
          type: "image/png",
        }),
        "hidden.png"
      );
      const unpublishedProduct = await request<{ product: { _id: string } }>(
        "/admin/products",
        {
          method: "POST",
          headers: authHeaders,
          body: unpublishedForm,
        }
      );
      assert.equal(unpublishedProduct.response.status, 201);

      const publicCatalogue = await request<{
        products: Array<{
          _id: string;
          variants: Array<Record<string, unknown>>;
        }>;
        totalProducts: number;
      }>("/products?limit=10");
      assert.equal(publicCatalogue.response.status, 200);
      assert.equal(publicCatalogue.body.data.totalProducts, 1);
      assert.deepEqual(
        publicCatalogue.body.data.products.map((product) => product._id),
        [productId]
      );
      assert.equal(
        "averageCostPerUnit" in publicCatalogue.body.data.products[0]!.variants[0]!,
        false
      );

      // Staff must be able to finish an unpublished product in the protected
      // admin catalogue, while the public catalogue must keep it hidden.
      const adminCatalogue = await request<{
        products: Array<{
          _id: string;
          isPublished: boolean;
          variants: Array<Record<string, unknown>>;
        }>;
        totalProducts: number;
      }>("/admin/products?limit=10", { headers: authHeaders });
      assert.equal(adminCatalogue.response.status, 200);
      assert.equal(adminCatalogue.body.data.totalProducts, 2);
      assert.deepEqual(
        new Set(adminCatalogue.body.data.products.map((product) => product._id)),
        new Set([productId, unpublishedProduct.body.data.product._id])
      );
      const returnedDraft = adminCatalogue.body.data.products.find(
        (product) => product._id === unpublishedProduct.body.data.product._id
      );
      assert.equal(returnedDraft?.isPublished, false);
      assert.equal(
        "averageCostPerUnit" in returnedDraft!.variants[0]!,
        false
      );

      const anonymousAdminCatalogue = await request<unknown>(
        "/admin/products?limit=10"
      );
      assert.equal(anonymousAdminCatalogue.response.status, 401);

      const shopperAdminCatalogue = await request<unknown>(
        "/admin/products?limit=10",
        { headers: { Authorization: `Bearer ${shopperToken}` } }
      );
      assert.equal(shopperAdminCatalogue.response.status, 403);

      const malformedJson = await request<unknown>("/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      });
      assert.equal(malformedJson.response.status, 400);
      assert.equal(malformedJson.body.success, false);
      assert.equal(malformedJson.body.message, "Invalid JSON request body");

      const overview = await request<{
        valuation: { finishedProducts: number; rawMaterials: number; total: number };
      }>("/inventory/overview", { headers: authHeaders });
      assert.equal(overview.response.status, 200);
      assert.equal(overview.body.data.valuation.finishedProducts, 152);
      assert.equal(overview.body.data.valuation.rawMaterials, 418);
      assert.equal(overview.body.data.valuation.total, 570);

      const stockMovements = await request<{
        movements: Array<{ movementType: string; referenceType: string; quantity: number }>;
      }>(`/inventory/stock-movements?variantId=${variantId}`, {
        headers: authHeaders,
      });
      assert.equal(stockMovements.response.status, 200);
      assert.equal(stockMovements.body.data.movements.length, 1);
      assert.equal(stockMovements.body.data.movements[0]?.movementType, "PRODUCTION");
      assert.equal(
        stockMovements.body.data.movements[0]?.referenceType,
        "PRODUCTION_BATCH"
      );
      assert.equal(stockMovements.body.data.movements[0]?.quantity, 10);

      // A failed transactional deduction must leave both stock and movements
      // unchanged. Concurrent deductions of seven from ten permit one commit
      // and reject the other; neither can produce negative stock.
      await assert.rejects(
        inventoryService.removeStock({
          variantId,
          quantity: 11,
          movementType: "POS_SALE",
          performedBy: admin._id.toString(),
        }),
        /Insufficient stock/
      );
      assert.equal((await Variant.findById(variantId).lean())?.stock, 10);

      const concurrentDeductions = await Promise.allSettled([
        inventoryService.removeStock({
          variantId,
          quantity: 7,
          movementType: "POS_SALE",
          performedBy: admin._id.toString(),
        }),
        inventoryService.removeStock({
          variantId,
          quantity: 7,
          movementType: "POS_SALE",
          performedBy: admin._id.toString(),
        }),
      ]);
      assert.equal(
        concurrentDeductions.filter((result) => result.status === "fulfilled").length,
        1
      );
      assert.equal(
        concurrentDeductions.filter((result) => result.status === "rejected").length,
        1
      );
      assert.equal((await Variant.findById(variantId).lean())?.stock, 3);

      // Duplicate product persistence fails after an uploaded mock image. The
      // controller must compensate the newly uploaded external resource.
      const duplicateForm = new FormData();
      for (const [key, value] of productForm.entries()) {
        if (key !== "images") duplicateForm.append(key, value);
      }
      duplicateForm.append(
        "images",
        new Blob([Uint8Array.from([137, 80, 78, 71])], {
          type: "image/png",
        }),
        "duplicate.png"
      );
      const duplicateProduct = await request<unknown>("/admin/products", {
        method: "POST",
        headers: authHeaders,
        body: duplicateForm,
      });
      assert.equal(duplicateProduct.response.status, 409);
      assert.equal(uploadedPublicIds.length, 5);
      assert.deepEqual(destroyedPublicIds, ["isolated-product-1", "isolated-product-5"]);
      assert.equal(await Product.countDocuments({}), 2);
    } finally {
      (cloudinary.uploader as unknown as MockUploader).upload = originalUpload;
      (cloudinary.uploader as unknown as MockUploader).destroy = originalDestroy;
      if (server) await closeServer(server);
      await mongoose.disconnect().catch(() => undefined);
      await replSet.stop();
    }
  }
);
