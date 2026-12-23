import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import test, { after, before, beforeEach } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";

import { Address } from "../models/address.model.js";
import { Category } from "../models/category.model.js";
import Customer from "../models/customer.model.js";
import { Expense } from "../models/expense.model.js";
import { Order } from "../models/order.model.js";
import { Product } from "../models/product.model.js";
import { Purchase } from "../models/purchase.model.js";
import { RawMaterial } from "../models/rawMaterial.model.js";
import { Sale } from "../models/sale.model.js";
import StockMovement from "../models/stockMovement.model.js";
import { Supplier } from "../models/supplier.model.js";
import { User } from "../models/user.model.js";
import { Variant } from "../models/variant.model.js";

type ApiResponse = {
  success: boolean;
  data?: unknown;
  message?: string;
};

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH";
  token?: string;
  body?: Record<string, unknown>;
};

let replSet: MongoMemoryReplSet;
let server: Server;
let apiBaseUrl = "";

const request = async (path: string, options: RequestOptions = {}) => {
  const headers: Record<string, string> = {};

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.body) {
    headers["Content-Type"] = "application/json";
  }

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

const assertCustomerOrderDoesNotExposeValuation = (
  order: Record<string, unknown>
) => {
  assert.equal("totalCost" in order, false);
  assert.equal("grossProfit" in order, false);
  assert.ok(Array.isArray(order.orderItems));

  for (const item of order.orderItems) {
    assert.ok(item && typeof item === "object");
    const orderItem = item as Record<string, unknown>;
    assert.equal("unitCost" in orderItem, false);
    assert.equal("totalCost" in orderItem, false);
    assert.equal("grossProfit" in orderItem, false);
  }
};

before(async () => {
  // These values deliberately replace process-local test configuration before
  // importing the HTTP app. The test never uses a business URI.
  process.env.NODE_ENV = "test";
  process.env.DEPLOYMENT_ENVIRONMENT = "test";
  process.env.ACCESS_TOKEN_SECRET = "isolated-commerce-test-access-secret";
  process.env.ACCESS_TOKEN_EXPIRY = "1h";
  process.env.REFRESH_TOKEN_SECRET = "isolated-commerce-test-refresh-secret";
  process.env.REFRESH_TOKEN_EXPIRY = "1h";
  process.env.CORS_ORIGIN = "http://localhost";
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  process.env.MONGODB_URI = replSet.getUri("shaan_v1_commerce_isolated");
  process.env.MONGODB_DB_NAME = "shaan_v1_commerce_isolated";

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

const createActorsAndVariant = async (stock = 10) => {
  const admin = await User.create({
    fullName: "Integration Admin",
    email: "admin@example.test",
    password: "CorrectHorseBatteryStaple1!",
    role: "admin",
  });
  const shopper = await User.create({
    fullName: "Integration Shopper",
    email: "shopper@example.test",
    password: "CorrectHorseBatteryStaple2!",
    role: "user",
  });
  const category = await Category.create({
    name: "Integration Oud",
    description: "Isolated test category",
    image: "https://example.test/category.jpg",
    imagePublicId: "isolated-category-image",
  });
  const product = await Product.create({
    name: "Integration White Oud",
    description: "Isolated test product",
    gender: "unisex",
    category: category._id,
    images: [
      {
        url: "https://example.test/product.jpg",
        publicId: "isolated-product-image",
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
    stock,
    isAvailable: true,
    averageCostPerUnit: 50,
  });
  const address = await Address.create({
    user: shopper._id,
    firstName: "Integration",
    lastName: "Shopper",
    phone: "9876543210",
    street: "1 Test Street",
    city: "Test City",
    state: "Test State",
    country: "India",
    zipCode: "560001",
    addressType: "home",
    isDefault: true,
  });

  return {
    admin,
    shopper,
    product,
    variant,
    address,
    adminToken: admin.generateAccessToken(),
    shopperToken: shopper.generateAccessToken(),
  };
};

test("refresh without a valid token returns 401 even when the request has no body", async () => {
  for (const body of [undefined, {}, { refreshToken: 123 }, { refreshToken: "" }]) {
    const result = await request("/users/refresh-token", { method: "POST", body });
    assert.equal(result.status, 401);
    assert.equal(result.body.success, false);
  }
});

test("POS records negotiated pricing, receipt snapshots, stock and customer linkage", async () => {
  const { adminToken, variant } = await createActorsAndVariant();

  const response = await request("/sales", {
    method: "POST",
    token: adminToken,
    body: {
      items: [
        {
          variantId: variant._id.toString(),
          quantity: 2,
          sellingPrice: 85,
        },
      ],
      paymentMethod: "CASH",
      amountReceived: 200,
      customerName: "Walk In Customer",
      customerPhone: "9876543210",
    },
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  const sale = response.body.data as {
    _id: string;
    receiptNumber: string;
    totalAmount: number;
    changeReturned: number;
    totalCost: number;
    grossProfit: number;
    customer?: string;
    items: Array<{ sellingPrice: number; listedPrice: number; totalCost: number }>;
  };

  assert.match(sale.receiptNumber, /^SH-/);
  assert.equal(sale.totalAmount, 170);
  assert.equal(sale.changeReturned, 30);
  assert.equal(sale.totalCost, 100);
  assert.equal(sale.grossProfit, 70);
  assert.equal(sale.items[0]?.listedPrice, 100);
  assert.equal(sale.items[0]?.sellingPrice, 85);
  assert.equal(sale.items[0]?.totalCost, 100);

  const receiptResponse = await request(`/sales/${sale._id}`, { token: adminToken });
  assert.equal(receiptResponse.status, 200);
  const receipt = receiptResponse.body.data as {
    receiptNumber: string;
    customer?: { fullName: string; phone: string };
    items: Array<{
      productName: string;
      listedPrice: number;
      sellingPrice: number;
      quantity: number;
    }>;
  };
  assert.equal(receipt.receiptNumber, sale.receiptNumber);
  assert.equal(receipt.customer?.fullName, "Walk In Customer");
  assert.equal(receipt.customer?.phone, "9876543210");
  assert.equal(receipt.items[0]?.productName, "Integration White Oud");
  assert.equal(receipt.items[0]?.listedPrice, 100);
  assert.equal(receipt.items[0]?.sellingPrice, 85);
  assert.equal(receipt.items[0]?.quantity, 2);

  const rejectedOversell = await request("/sales", {
    method: "POST",
    token: adminToken,
    body: {
      items: [
        {
          variantId: variant._id.toString(),
          quantity: 9,
          sellingPrice: 85,
        },
      ],
      paymentMethod: "CASH",
      amountReceived: 765,
    },
  });
  assert.equal(rejectedOversell.status, 409);
  assert.equal(await Sale.countDocuments(), 1);
  assert.equal(await StockMovement.countDocuments({ movementType: "POS_SALE" }), 1);

  const updatedVariant = await Variant.findById(variant._id).lean();
  assert.equal(updatedVariant?.stock, 8);
  assert.equal(await Customer.countDocuments({ phone: "9876543210" }), 1);
  assert.equal(await StockMovement.countDocuments({ movementType: "POS_SALE" }), 1);

  const noTokenResponse = await request("/sales", {
    method: "POST",
    body: {
      items: [{ variantId: variant._id.toString(), quantity: 1, sellingPrice: 85 }],
      paymentMethod: "CASH",
      amountReceived: 85,
    },
  });
  assert.equal(noTokenResponse.status, 401);
});

test("concurrent POS deductions allow only one sale when one unit remains", async () => {
  const { adminToken, variant } = await createActorsAndVariant(1);
  const salePayload = {
    items: [{ variantId: variant._id.toString(), quantity: 1, sellingPrice: 90 }],
    paymentMethod: "CASH",
    amountReceived: 90,
  };

  const results = await Promise.all([
    request("/sales", { method: "POST", token: adminToken, body: salePayload }),
    request("/sales", { method: "POST", token: adminToken, body: salePayload }),
  ]);

  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal(await Sale.countDocuments(), 1);
  assert.equal((await Variant.findById(variant._id).lean())?.stock, 0);
});

test("online orders use server totals, aggregate duplicates, enforce authorization and restore stock once", async () => {
  const { adminToken, shopperToken, product, variant, address } =
    await createActorsAndVariant(6);
  const unauthorisedAdminRead = await request("/admin/orders", {
    token: shopperToken,
  });
  assert.equal(unauthorisedAdminRead.status, 403);

  const orderResponse = await request("/orders", {
    method: "POST",
    token: shopperToken,
    body: {
      addressId: address._id.toString(),
      paymentMethod: "MANUAL_UPI",
      items: [
        { productId: product._id.toString(), variantId: variant._id.toString(), quantity: 1 },
        { productId: product._id.toString(), variantId: variant._id.toString(), quantity: 2 },
      ],
    },
  });

  assert.equal(orderResponse.status, 201);
  const order = orderResponse.body.data as {
    _id: string;
    subtotal: number;
    shippingCharge: number;
    totalAmount: number;
    paymentMethod: string;
    orderItems: Array<{ quantity: number; subtotal: number }>;
    totalCost?: number;
    grossProfit?: number;
  };
  assert.equal(order.subtotal, 300);
  assert.equal(order.shippingCharge, 0);
  assert.equal(order.totalAmount, 300);
  assert.equal(order.paymentMethod, "MANUAL_UPI");
  assert.equal(order.orderItems.length, 1);
  assert.equal(order.orderItems[0]?.quantity, 3);
  assert.equal(order.orderItems[0]?.subtotal, 300);
  assertCustomerOrderDoesNotExposeValuation(
    order as unknown as Record<string, unknown>
  );

  const persistedOrder = await Order.findById(order._id).lean();
  assert.equal(persistedOrder?.totalCost, 150);
  assert.equal(persistedOrder?.grossProfit, 150);
  assert.equal(persistedOrder?.orderItems[0]?.totalCost, 150);
  assert.equal((await Variant.findById(variant._id).lean())?.stock, 3);

  const customerOrderList = await request("/orders/me", { token: shopperToken });
  assert.equal(customerOrderList.status, 200);
  const customerListedOrder = (customerOrderList.body.data as Array<Record<string, unknown>>)
    .find((candidate) => candidate._id === order._id);
  assert.ok(customerListedOrder);
  assertCustomerOrderDoesNotExposeValuation(customerListedOrder);

  const customerOrderDetail = await request(`/orders/${order._id}`, { token: shopperToken });
  assert.equal(customerOrderDetail.status, 200);
  const customerDetailedOrder = customerOrderDetail.body.data as Record<string, unknown>;
  assertCustomerOrderDoesNotExposeValuation(customerDetailedOrder);

  const adminOrderList = await request("/admin/orders", { token: adminToken });
  assert.equal(adminOrderList.status, 200);
  const adminListedOrder = (
    adminOrderList.body.data as { orders: Array<Record<string, unknown>> }
  ).orders.find((candidate) => candidate._id === order._id);
  assert.ok(adminListedOrder);
  assert.equal(adminListedOrder.totalCost, 150);
  assert.equal(adminListedOrder.grossProfit, 150);
  assert.equal(
    (adminListedOrder.orderItems as Array<Record<string, unknown>>)[0]?.totalCost,
    150
  );

  const cancelResult = await request(`/orders/${order._id}/cancel`, {
    method: "PATCH",
    token: shopperToken,
  });
  assert.equal(cancelResult.status, 200);
  assert.equal((await Variant.findById(variant._id).lean())?.stock, 6);

  const repeatedCancel = await request(`/orders/${order._id}/cancel`, {
    method: "PATCH",
    token: shopperToken,
  });
  assert.equal(repeatedCancel.status, 409);
  assert.equal((await Variant.findById(variant._id).lean())?.stock, 6);

  const invalidOrder = await request("/orders", {
    method: "POST",
    token: shopperToken,
    body: {
      addressId: address._id.toString(),
      items: [
        { productId: product._id.toString(), variantId: variant._id.toString(), quantity: 1 },
        { productId: product._id.toString(), variantId: new mongoose.Types.ObjectId().toString(), quantity: 1 },
      ],
    },
  });
  assert.equal(invalidOrder.status, 400);
  assert.equal((await Variant.findById(variant._id).lean())?.stock, 6);

  const orderForLifecycle = await request("/orders", {
    method: "POST",
    token: shopperToken,
    body: {
      addressId: address._id.toString(),
      items: [{ productId: product._id.toString(), variantId: variant._id.toString(), quantity: 1 }],
    },
  });
  assert.equal(orderForLifecycle.status, 201);
  const lifecycleOrder = orderForLifecycle.body.data as { _id: string };

  for (const updatedStatus of ["packed", "shipped", "delivered"]) {
    const result = await request(`/admin/orders/${lifecycleOrder._id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { updatedStatus },
    });
    assert.equal(result.status, 200);
  }

  const paymentResult = await request(
    `/admin/orders/${lifecycleOrder._id}/payment-status`,
    {
      method: "PATCH",
      token: adminToken,
      body: { paymentStatus: "paid" },
    }
  );
  assert.equal(paymentResult.status, 200);
  assert.equal((await Order.findById(lifecycleOrder._id).lean())?.paymentStatus, "paid");
});

test("supplier payments, expense reversals and P&L retain financial history", async () => {
  const { admin, adminToken, product } = await createActorsAndVariant();
  const supplier = await Supplier.create({ name: "Test Supplier", phone: "9000000001" });
  const rawMaterial = await RawMaterial.create({
    name: "Test Bulk Oil",
    sku: "TEST-BULK-001",
    product: product._id,
    densityGramsPerMl: 0.9,
    stockGrams: 0,
    averageCostPerGram: 0,
    minimumStockGrams: 0,
    isActive: true,
  });
  const purchase = await Purchase.create({
    supplier: supplier._id,
    items: [
      {
        rawMaterial: rawMaterial._id,
        materialName: rawMaterial.name,
        quantityGrams: 100,
        costPerGram: 5,
        subtotal: 500,
        allocatedAdditionalCosts: 0,
        landedCostPerGram: 5,
      },
    ],
    additionalCosts: 0,
    totalAmount: 500,
    paidAmount: 0,
    paymentStatus: "UNPAID",
    purchasedBy: admin._id,
  });

  const partialPayment = await request(
    `/supplier-payments/purchases/${purchase._id}/payments`,
    {
      method: "POST",
      token: adminToken,
      body: {
        amount: 200,
        paymentMethod: "UPI",
        referenceNumber: "TEST-PAYMENT-001",
      },
    }
  );
  assert.equal(partialPayment.status, 201);
  const updatedPurchase = await Purchase.findById(purchase._id).lean();
  assert.equal(updatedPurchase?.paidAmount, 200);
  assert.equal(updatedPurchase?.paymentStatus, "PARTIAL");

  const overpayment = await request(
    `/supplier-payments/purchases/${purchase._id}/payments`,
    {
      method: "POST",
      token: adminToken,
      body: { amount: 301, paymentMethod: "CASH" },
    }
  );
  assert.equal(overpayment.status, 400);

  const dues = await request("/supplier-payments/dues", { token: adminToken });
  assert.equal(dues.status, 200);
  const dueRows = (dues.body.data as { dues: Array<{ outstandingAmount: number }> }).dues;
  assert.equal(dueRows[0]?.outstandingAmount, 300);

  const expense = await request("/expenses", {
    method: "POST",
    token: adminToken,
    body: {
      category: "MARKETING",
      description: "Isolated marketing expense",
      amount: 125,
      paymentMethod: "CARD",
      expenseDate: `${todayInUtc()}T12:00:00.000Z`,
    },
  });
  assert.equal(expense.status, 201);
  const expenseId = (expense.body.data as { _id: string })._id;

  const reversal = await request(`/expenses/${expenseId}/reversal`, {
    method: "POST",
    token: adminToken,
    body: { reason: "Isolated correction" },
  });
  assert.equal(reversal.status, 201);
  const duplicateReversal = await request(`/expenses/${expenseId}/reversal`, {
    method: "POST",
    token: adminToken,
    body: { reason: "Duplicate correction" },
  });
  assert.equal(duplicateReversal.status, 409);
  assert.equal(await Expense.countDocuments(), 2);

  const report = await request(
    `/reports/profit-loss?period=daily&date=${todayInUtc()}&timezone=UTC`,
    { token: adminToken }
  );
  assert.equal(report.status, 200);
  const reportData = report.body.data as {
    totals: { operatingExpenses: number };
  };
  assert.equal(reportData.totals.operatingExpenses, 0);
});
