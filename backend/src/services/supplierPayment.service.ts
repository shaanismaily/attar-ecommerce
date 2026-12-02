import mongoose, { Types } from "mongoose";
import { Purchase } from "../models/purchase.model.js";
import { Supplier } from "../models/supplier.model.js";
import {
  SupplierPayment,
  supplierPaymentMethods,
} from "../models/supplierPayment.model.js";
import { ApiError } from "../utils/ApiError.js";

type SupplierPaymentMethod = (typeof supplierPaymentMethods)[number];

export interface RecordSupplierPaymentInput {
  purchaseId: string;
  amount: unknown;
  paymentMethod: unknown;
  paymentDate?: unknown;
  referenceNumber?: unknown;
  notes?: unknown;
  recordedBy?: string;
}

interface PaginationQuery {
  page?: unknown;
  limit?: unknown;
}

const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const assertObjectId = (id: string, field: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${field}`);
  }
};

const parseMoney = (value: unknown, field: string) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ApiError(400, `${field} must be a positive monetary amount`);
  }

  const rounded = roundMoney(value);

  if (Math.abs(value - rounded) > Number.EPSILON) {
    throw new ApiError(400, `${field} cannot contain more than two decimal places`);
  }

  return rounded;
};

const parsePaymentMethod = (value: unknown): SupplierPaymentMethod => {
  if (
    typeof value !== "string" ||
    !supplierPaymentMethods.includes(value as SupplierPaymentMethod)
  ) {
    throw new ApiError(400, "Invalid payment method");
  }

  return value as SupplierPaymentMethod;
};

const parseOptionalText = (
  value: unknown,
  field: string,
  maximumLength: number
) => {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new ApiError(400, `Invalid ${field}`);
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return undefined;
  }

  if (trimmed.length > maximumLength) {
    throw new ApiError(400, `${field} is too long`);
  }

  return trimmed;
};

const parsePaymentDate = (value: unknown) => {
  if (value === undefined || value === null || value === "") {
    return new Date();
  }

  if (typeof value !== "string" && !(value instanceof Date)) {
    throw new ApiError(400, "Invalid payment date");
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid payment date");
  }

  return date;
};

const parsePagination = (query: PaginationQuery) => {
  const parse = (
    value: unknown,
    field: string,
    fallback: number,
    maximum: number
  ) => {
    if (value === undefined) return fallback;

    if (typeof value !== "string" && typeof value !== "number") {
      throw new ApiError(400, `Invalid ${field}`);
    }

    const parsed = Number(value);

    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
      throw new ApiError(400, `Invalid ${field}`);
    }

    return parsed;
  };

  return {
    page: parse(query.page, "page", 1, 1_000_000),
    limit: parse(query.limit, "limit", 20, 100),
  };
};

const getPurchaseOutstanding = (purchase: {
  totalAmount: number;
  paidAmount: number;
}) => {
  if (
    !Number.isFinite(purchase.totalAmount) ||
    !Number.isFinite(purchase.paidAmount) ||
    purchase.totalAmount < 0 ||
    purchase.paidAmount < 0 ||
    purchase.paidAmount > purchase.totalAmount
  ) {
    throw new ApiError(
      409,
      "Purchase payment data is invalid and needs an accounting correction"
    );
  }

  return roundMoney(purchase.totalAmount - purchase.paidAmount);
};

export const recordSupplierPayment = async (
  input: RecordSupplierPaymentInput
) => {
  const {
    purchaseId,
    amount: rawAmount,
    paymentMethod: rawPaymentMethod,
    paymentDate: rawPaymentDate,
    referenceNumber: rawReferenceNumber,
    notes: rawNotes,
    recordedBy,
  } = input;

  assertObjectId(purchaseId, "purchase ID");

  if (!recordedBy) {
    throw new ApiError(401, "Unauthorized request");
  }

  assertObjectId(recordedBy, "user ID");

  const amount = parseMoney(rawAmount, "Payment amount");
  const paymentMethod = parsePaymentMethod(rawPaymentMethod);
  const paymentDate = parsePaymentDate(rawPaymentDate);
  const referenceNumber = parseOptionalText(
    rawReferenceNumber,
    "Reference number",
    120
  );
  const notes = parseOptionalText(rawNotes, "Notes", 1_000);

  const session = await mongoose.startSession();
  let paymentId: Types.ObjectId | undefined;

  try {
    await session.withTransaction(async () => {
      const purchase = await Purchase.findById(purchaseId).session(session);

      if (!purchase) {
        throw new ApiError(404, "Purchase not found");
      }

      // This sequential read also keeps the historical supplier relationship
      // explicit if a supplier has since been deactivated.
      const supplier = await Supplier.findById(purchase.supplier).session(session);

      if (!supplier) {
        throw new ApiError(409, "Purchase supplier is missing");
      }

      const balanceBefore = getPurchaseOutstanding(purchase);

      if (amount - balanceBefore > Number.EPSILON) {
        throw new ApiError(400, "Payment amount cannot exceed purchase outstanding balance");
      }

      const paidAmount = roundMoney(purchase.paidAmount + amount);
      const balanceAfter = roundMoney(balanceBefore - amount);
      const paymentStatus =
        balanceAfter === 0
          ? "PAID"
          : paidAmount === 0
            ? "UNPAID"
            : "PARTIAL";

      // Compare the previous balance in the write predicate so an overlapping
      // settlement cannot silently overwrite another transaction's update.
      const updateResult = await Purchase.updateOne(
        {
          _id: purchase._id,
          paidAmount: purchase.paidAmount,
          paymentStatus: purchase.paymentStatus,
        },
        {
          $set: {
            paidAmount,
            paymentStatus,
          },
        },
        { session }
      );

      if (updateResult.modifiedCount !== 1) {
        throw new ApiError(409, "Purchase payment changed concurrently. Please retry.");
      }

      const [payment] = await SupplierPayment.create(
        [
          {
            supplier: supplier._id,
            purchase: purchase._id,
            amount,
            paymentMethod,
            paymentDate,
            balanceBefore,
            balanceAfter,
            referenceNumber,
            notes,
            recordedBy,
          },
        ],
        { session }
      );

      paymentId = payment._id;
    });

    if (!paymentId) {
      throw new ApiError(500, "Supplier payment was not recorded");
    }

    return SupplierPayment.findById(paymentId)
      .populate("supplier", "name phone")
      .populate("purchase", "totalAmount paidAmount paymentStatus purchaseDate")
      .populate("recordedBy", "fullName email")
      .lean();
  } finally {
    await session.endSession();
  }
};

export const getPurchasePaymentHistory = async (
  purchaseId: string,
  query: PaginationQuery
) => {
  assertObjectId(purchaseId, "purchase ID");
  const { page, limit } = parsePagination(query);

  const purchase = await Purchase.findById(purchaseId)
    .select("supplier totalAmount paidAmount paymentStatus purchaseDate")
    .lean();

  if (!purchase) {
    throw new ApiError(404, "Purchase not found");
  }

  const [payments, totalPayments, recordedAmounts] = await Promise.all([
    SupplierPayment.find({ purchase: purchase._id })
      .populate("recordedBy", "fullName email")
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    SupplierPayment.countDocuments({ purchase: purchase._id }),
    SupplierPayment.aggregate<{ total: number }>([
      { $match: { purchase: purchase._id } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);

  const recordedPaymentTotal = roundMoney(recordedAmounts[0]?.total ?? 0);
  const unrecordedInitialPayment = roundMoney(
    Math.max(0, purchase.paidAmount - recordedPaymentTotal)
  );

  return {
    purchase: {
      ...purchase,
      outstandingAmount: getPurchaseOutstanding(purchase),
    },
    payments,
    dataQuality: {
      // Purchases created before this module may already contain a paidAmount
      // without a matching immutable payment record. Expose it rather than
      // fabricating a method, date, or reference.
      unrecordedInitialPayment,
    },
    pagination: {
      currentPage: page,
      totalPages: Math.max(1, Math.ceil(totalPayments / limit)),
      totalPayments,
      limit,
    },
  };
};

export const getSupplierPaymentHistory = async (
  supplierId: string,
  query: PaginationQuery
) => {
  assertObjectId(supplierId, "supplier ID");
  const { page, limit } = parsePagination(query);

  const supplier = await Supplier.findById(supplierId)
    .select("name phone isActive")
    .lean();

  if (!supplier) {
    throw new ApiError(404, "Supplier not found");
  }

  const [payments, totalPayments] = await Promise.all([
    SupplierPayment.find({ supplier: supplier._id })
      .populate("purchase", "totalAmount paidAmount paymentStatus purchaseDate")
      .populate("recordedBy", "fullName email")
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    SupplierPayment.countDocuments({ supplier: supplier._id }),
  ]);

  return {
    supplier,
    payments,
    pagination: {
      currentPage: page,
      totalPages: Math.max(1, Math.ceil(totalPayments / limit)),
      totalPayments,
      limit,
    },
  };
};

const supplierBalancePipeline = [
  {
    $group: {
      _id: "$supplier",
      totalPurchased: { $sum: "$totalAmount" },
      totalPaid: { $sum: "$paidAmount" },
      purchaseCount: { $sum: 1 },
      oldestPurchaseDate: { $min: "$purchaseDate" },
      newestPurchaseDate: { $max: "$purchaseDate" },
    },
  },
  {
    $project: {
      totalPurchased: 1,
      totalPaid: 1,
      purchaseCount: 1,
      oldestPurchaseDate: 1,
      newestPurchaseDate: 1,
      outstandingAmount: { $subtract: ["$totalPurchased", "$totalPaid"] },
    },
  },
];

const supplierDuePipeline = [
  ...supplierBalancePipeline,
  { $match: { outstandingAmount: { $gt: 0 } } },
  {
    $lookup: {
      from: "suppliers",
      localField: "_id",
      foreignField: "_id",
      as: "supplier",
    },
  },
  { $unwind: "$supplier" },
];

export const getSupplierOutstandingBalance = async (supplierId: string) => {
  assertObjectId(supplierId, "supplier ID");

  const supplier = await Supplier.findById(supplierId)
    .select("name phone email isActive")
    .lean();

  if (!supplier) {
    throw new ApiError(404, "Supplier not found");
  }

  const [balance] = await Purchase.aggregate<{
    totalPurchased: number;
    totalPaid: number;
    purchaseCount: number;
    outstandingAmount: number;
    oldestPurchaseDate?: Date;
    newestPurchaseDate?: Date;
  }>([
    { $match: { supplier: new Types.ObjectId(supplierId) } },
    ...supplierBalancePipeline,
  ]);

  return {
    supplier,
    totals: {
      totalPurchased: roundMoney(balance?.totalPurchased ?? 0),
      totalPaid: roundMoney(balance?.totalPaid ?? 0),
      outstandingAmount: roundMoney(balance?.outstandingAmount ?? 0),
      purchaseCount: balance?.purchaseCount ?? 0,
      oldestPurchaseDate: balance?.oldestPurchaseDate ?? null,
      newestPurchaseDate: balance?.newestPurchaseDate ?? null,
    },
  };
};

export const getSupplierDues = async (query: PaginationQuery) => {
  const { page, limit } = parsePagination(query);
  const skip = (page - 1) * limit;
  const countPipeline = [...supplierDuePipeline, { $count: "total" }];

  const [dues, countRows] = await Promise.all([
    Purchase.aggregate([
      ...supplierDuePipeline,
      { $sort: { outstandingAmount: -1, newestPurchaseDate: -1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          supplier: {
            _id: "$supplier._id",
            name: "$supplier.name",
            phone: "$supplier.phone",
            email: "$supplier.email",
            isActive: "$supplier.isActive",
          },
          totalPurchased: 1,
          totalPaid: 1,
          outstandingAmount: 1,
          purchaseCount: 1,
          oldestPurchaseDate: 1,
          newestPurchaseDate: 1,
        },
      },
    ]),
    Purchase.aggregate<{ total: number }>(countPipeline),
  ]);

  return {
    dues: dues.map((due) => ({
      ...due,
      totalPurchased: roundMoney(due.totalPurchased as number),
      totalPaid: roundMoney(due.totalPaid as number),
      outstandingAmount: roundMoney(due.outstandingAmount as number),
    })),
    pagination: {
      currentPage: page,
      totalPages: Math.max(1, Math.ceil((countRows[0]?.total ?? 0) / limit)),
      totalSuppliers: countRows[0]?.total ?? 0,
      limit,
    },
  };
};
