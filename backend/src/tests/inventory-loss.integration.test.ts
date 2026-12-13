import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import test, { after, before, beforeEach } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";

import { Category } from "../models/category.model.js";
import { Expense } from "../models/expense.model.js";
import { Product } from "../models/product.model.js";
import { RawMaterial } from "../models/rawMaterial.model.js";
import { RawMaterialMovement } from "../models/rawMaterialMovement.model.js";
import StockMovement from "../models/stockMovement.model.js";
import { User } from "../models/user.model.js";
import { Variant } from "../models/variant.model.js";
import inventoryService from "../services/inventory.service.js";

type ApiResponse = {
  success: boolean;
  data?: unknown;
  message?: string;
};

type RequestOptions = {
  method?: "GET" | "POST";
  token?: string;
  body?: Record<string, unknown>;
};

let replSet: MongoMemoryReplSet;
let server: Server;
let apiBaseUrl = "";

const request = async (path: string, options: RequestOptions = {}) => {
  const headers: Record<string, string> = {};

  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body) headers["Content-Type"] = "application/json";

  const response = await fetch(`${apiBaseUrl}/api/v1${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  return {
    status: response.status,
    body: (await response.json()) as ApiResponse,
  };
};

const todayInUtc = () => new Date().toISOString().slice(0, 10);
const previousDateInUtc = () =>
  new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.DEPLOYMENT_ENVIRONMENT = "test";
  process.env.ACCESS_TOKEN_SECRET = "isolated-inventory-loss-access-secret";
  process.env.ACCESS_TOKEN_EXPIRY = "1h";
  process.env.REFRESH_TOKEN_SECRET = "isolated-inventory-loss-refresh-secret";
  process.env.REFRESH_TOKEN_EXPIRY = "1h";
  process.env.CORS_ORIGIN = "http://localhost";
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  process.env.MONGODB_URI = replSet.getUri("shaan_v1_inventory_loss_isolated");
  process.env.MONGODB_DB_NAME = "shaan_v1_inventory_loss_isolated";

  const { default: connectDB } = await import("../db/index.js");
  await connectDB();

  const { default: app } = await import("../app.js");
  server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not allocate an isolated HTTP test port");
  }

  apiBaseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  await mongoose.disconnect();
  await replSet.stop();
});

beforeEach(async () => {
  if (!mongoose.connection.db) {
    throw new Error("Isolated test database did not connect");
  }

  await mongoose.connection.db.dropDatabase();
});

const createInventoryFixture = async () => {
  const admin = await User.create({
    fullName: "Inventory Loss Admin",
    email: "inventory-loss-admin@example.test",
    password: "CorrectHorseBatteryStaple1!",
    role: "admin",
  });
  const category = await Category.create({
    name: "Inventory Loss Test Category",
    description: "Isolated category",
    image: "https://example.test/category.jpg",
    imagePublicId: "inventory-loss-category-image",
  });
  const product = await Product.create({
    name: "Inventory Loss Test Oud",
    description: "Isolated product",
    gender: "unisex",
    category: category._id,
    images: [
      {
        url: "https://example.test/product.jpg",
        publicId: "inventory-loss-product-image",
      },
    ],
    fragranceNotes: {
      top: { notes: ["Bergamot"] },
      heart: { notes: ["Oud"] },
      base: { notes: ["Musk"] },
    },
    longevity: "Long lasting",
    sillage: "Moderate",
    concentration: "Attar oil",
    isPublished: true,
  });
  const variant = await Variant.create({
    product: product._id,
    volume: 6,
    price: 100,
    stock: 10,
    isAvailable: true,
    averageCostPerUnit: 15,
  });
  const rawMaterial = await RawMaterial.create({
    name: "Inventory Loss Test Oil",
    sku: "INV-LOSS-OIL-001",
    product: product._id,
    densityGramsPerMl: 0.9,
    stockGrams: 10,
    averageCostPerGram: 5,
    minimumStockGrams: 0,
    isActive: true,
  });

  return {
    admin,
    adminToken: admin.generateAccessToken(),
    product,
    variant,
    rawMaterial,
  };
};

test("classified inventory losses reduce valuation and net profit without changing sales or COGS", async () => {
  const { adminToken, variant, rawMaterial } = await createInventoryFixture();
  const reportPath = `/reports/profit-loss?period=daily&date=${todayInUtc()}&timezone=UTC`;
  const valuationBefore = await request("/reports/inventory-valuation", {
    token: adminToken,
  });
  const reportBefore = await request(reportPath, { token: adminToken });

  assert.equal(valuationBefore.status, 200);
  assert.equal(reportBefore.status, 200);

  const damagedBottle = await request(
    `/inventory/finished-products/${variant._id}/adjustments`,
    {
      method: "POST",
      token: adminToken,
      body: {
        quantity: 1,
        direction: "OUT",
        reason: "DAMAGE",
        note: "Isolated damaged bottle",
      },
    }
  );
  const wastedMaterial = await request(
    `/inventory/raw-materials/${rawMaterial._id}/adjustments`,
    {
      method: "POST",
      token: adminToken,
      body: {
        quantityGrams: 2.8,
        direction: "OUT",
        reason: "WASTAGE",
        note: "Isolated material wastage",
      },
    }
  );

  assert.equal(damagedBottle.status, 201);
  assert.equal(wastedMaterial.status, 201);

  const finishedMovement = await StockMovement.findOne({
    variant: variant._id,
    adjustmentReason: "DAMAGE",
  }).lean();
  const rawMovement = await RawMaterialMovement.findOne({
    rawMaterial: rawMaterial._id,
    adjustmentReason: "WASTAGE",
  }).lean();
  assert.equal(finishedMovement?.lossUnitCost, 15);
  assert.equal(finishedMovement?.lossValue, 15);
  assert.equal(rawMovement?.lossUnitCostPerGram, 5);
  assert.equal(rawMovement?.lossValue, 14);

  const updatedVariant = await Variant.findById(variant._id).lean();
  const updatedRawMaterial = await RawMaterial.findById(rawMaterial._id).lean();
  assert.equal(updatedVariant?.stock, 9);
  assert.equal(updatedRawMaterial?.stockGrams, 7.2);

  const valuationAfter = await request("/reports/inventory-valuation", {
    token: adminToken,
  });
  const reportAfter = await request(reportPath, { token: adminToken });
  const expenseBreakdown = await request(
    `/reports/expense-breakdown?period=daily&date=${todayInUtc()}&timezone=UTC`,
    { token: adminToken }
  );
  const priorPeriodReport = await request(
    `/reports/profit-loss?period=daily&date=${previousDateInUtc()}&timezone=UTC`,
    { token: adminToken }
  );

  const beforeValuation = valuationBefore.body.data as { totals: { total: number } };
  const afterValuation = valuationAfter.body.data as { totals: { total: number } };
  const beforeReport = reportBefore.body.data as {
    totals: { totalRevenue: number; totalCogs: number | null; grossProfit: number | null; netProfit: number | null };
  };
  const afterReport = reportAfter.body.data as {
    totals: { totalRevenue: number; totalCogs: number | null; grossProfit: number | null; operatingExpenses: number; inventoryLosses: number | null; netProfit: number | null };
    dataQuality: { recordCounts: { inventoryLosses: number } };
  };
  const expenses = expenseBreakdown.body.data as {
    totalAmount: number;
    inventoryLosses: { totalAmount: number | null; count: number };
  };
  const priorPeriod = priorPeriodReport.body.data as {
    totals: { inventoryLosses: number | null };
  };

  assert.equal(priorPeriodReport.status, 200);
  assert.equal(beforeValuation.totals.total - afterValuation.totals.total, 29);
  assert.equal(afterReport.totals.inventoryLosses, 29);
  assert.equal(afterReport.totals.operatingExpenses, 0);
  assert.equal(afterReport.totals.netProfit, -29);
  assert.equal(afterReport.totals.totalRevenue, beforeReport.totals.totalRevenue);
  assert.equal(afterReport.totals.totalCogs, beforeReport.totals.totalCogs);
  assert.equal(afterReport.totals.grossProfit, beforeReport.totals.grossProfit);
  assert.equal(afterReport.dataQuality.recordCounts.inventoryLosses, 2);
  assert.equal(expenses.totalAmount, 0);
  assert.equal(expenses.inventoryLosses.totalAmount, 29);
  assert.equal(expenses.inventoryLosses.count, 2);
  assert.equal(priorPeriod.totals.inventoryLosses, 0);
  assert.equal(await Expense.countDocuments(), 0);
});

test("keeps generic adjustments, production consumption, and operating expenses out of inventory-loss totals", async () => {
  const { adminToken, product, variant, rawMaterial } = await createInventoryFixture();
  const reportPath = `/reports/profit-loss?period=daily&date=${todayInUtc()}&timezone=UTC`;

  assert.equal(
    (
      await request(`/inventory/finished-products/${variant._id}/adjustments`, {
        method: "POST",
        token: adminToken,
        body: { quantity: 1, direction: "OUT", reason: "THEFT" },
      })
    ).status,
    201
  );
  assert.equal(
    (
      await request(`/inventory/finished-products/${variant._id}/adjustments`, {
        method: "POST",
        token: adminToken,
        body: { quantity: 1, direction: "OUT", reason: "OTHER" },
      })
    ).status,
    201
  );
  await RawMaterialMovement.create({
    rawMaterial: rawMaterial._id,
    movementType: "BOTTLING",
    direction: "OUT",
    quantityGrams: 1,
    stockBefore: 10,
    stockAfter: 9,
    referenceType: "PRODUCTION_BATCH",
    unitCostPerGram: 5,
    totalCost: 5,
    note: `Production consumption for ${product._id}`,
  });
  const expense = await request("/expenses", {
    method: "POST",
    token: adminToken,
    body: {
      category: "MARKETING",
      description: "Isolated operating expense",
      amount: 10,
      paymentMethod: "CARD",
      expenseDate: `${todayInUtc()}T12:00:00.000Z`,
    },
  });
  assert.equal(expense.status, 201);

  const report = await request(reportPath, { token: adminToken });
  const data = report.body.data as {
    totals: { operatingExpenses: number; inventoryLosses: number | null; netProfit: number | null };
    dataQuality: { recordCounts: { inventoryLosses: number } };
  };

  assert.equal(report.status, 200);
  assert.equal(data.totals.operatingExpenses, 10);
  assert.equal(data.totals.inventoryLosses, 15);
  assert.equal(data.totals.netProfit, -25);
  assert.equal(data.dataQuality.recordCounts.inventoryLosses, 1);
  assert.equal(await Expense.countDocuments(), 1);
});

test("does not value historical classified losses from current inventory costs", async () => {
  const { adminToken, product, variant } = await createInventoryFixture();

  await StockMovement.create({
    product: product._id,
    variant: variant._id,
    movementType: "DAMAGE",
    direction: "OUT",
    quantity: 1,
    stockBefore: 10,
    stockAfter: 9,
    referenceType: "MANUAL",
    adjustmentReason: "DAMAGE",
  });
  await Variant.updateOne(
    { _id: variant._id },
    { $set: { averageCostPerUnit: 999 } }
  );

  const report = await request(
    `/reports/profit-loss?period=daily&date=${todayInUtc()}&timezone=UTC`,
    { token: adminToken }
  );
  const data = report.body.data as {
    totals: { inventoryLosses: number | null; netProfit: number | null };
    dataQuality: {
      incompleteInventoryLossSnapshots: { count: number; sampleIds: string[]; impact: string | null };
    };
  };

  assert.equal(report.status, 200);
  assert.equal(data.totals.inventoryLosses, null);
  assert.equal(data.totals.netProfit, null);
  assert.equal(data.dataQuality.incompleteInventoryLossSnapshots.count, 1);
  assert.equal(data.dataQuality.incompleteInventoryLossSnapshots.sampleIds.length, 1);
  assert.match(data.dataQuality.incompleteInventoryLossSnapshots.impact ?? "", /current inventory costs/i);
});

test("preserves legacy immutable loss snapshots instead of using current costs", async () => {
  const { adminToken, product, variant } = await createInventoryFixture();

  await StockMovement.create({
    product: product._id,
    variant: variant._id,
    movementType: "DAMAGE",
    direction: "OUT",
    quantity: 1,
    stockBefore: 10,
    stockAfter: 9,
    referenceType: "MANUAL",
    adjustmentReason: "DAMAGE",
    unitCost: 15,
    totalCost: 15,
  });
  await Variant.updateOne(
    { _id: variant._id },
    { $set: { averageCostPerUnit: 999 } }
  );

  const report = await request(
    `/reports/profit-loss?period=daily&date=${todayInUtc()}&timezone=UTC`,
    { token: adminToken }
  );
  const data = report.body.data as {
    totals: { inventoryLosses: number | null; netProfit: number | null };
    dataQuality: {
      incompleteInventoryLossSnapshots: { count: number };
    };
  };

  assert.equal(report.status, 200);
  assert.equal(data.totals.inventoryLosses, 15);
  assert.equal(data.totals.netProfit, -15);
  assert.equal(data.dataQuality.incompleteInventoryLossSnapshots.count, 0);
});

test("rolls back a loss deduction when its movement snapshot write fails", async () => {
  const { admin, variant } = await createInventoryFixture();
  const model = StockMovement as unknown as {
    create: (...args: unknown[]) => Promise<unknown>;
  };
  const originalCreate = model.create;
  model.create = async () => {
    throw new Error("forced inventory-loss movement failure");
  };

  try {
    await assert.rejects(
      inventoryService.recordVariantAdjustment({
        variantId: variant._id.toString(),
        quantity: 1,
        direction: "OUT",
        reason: "DAMAGE",
        performedBy: admin._id.toString(),
      }),
      /forced inventory-loss movement failure/
    );
  } finally {
    model.create = originalCreate;
  }

  const unchangedVariant = await Variant.findById(variant._id).lean();
  assert.equal(unchangedVariant?.stock, 10);
  assert.equal(unchangedVariant?.averageCostPerUnit, 15);
  assert.equal(await StockMovement.countDocuments({ variant: variant._id }), 0);
});
