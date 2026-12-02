import client from "./client";
import type { Purchase } from "./purchases";
import type { Supplier } from "./suppliers";

export const supplierPaymentMethods = [
  "CASH",
  "UPI",
  "CARD",
  "BANK_TRANSFER",
] as const;

export type SupplierPaymentMethod = (typeof supplierPaymentMethods)[number];

export type SupplierPayment = {
  _id: string;
  supplier: string | Pick<Supplier, "_id" | "name" | "phone">;
  purchase:
    | string
    | Pick<Purchase, "_id" | "totalAmount" | "paidAmount" | "paymentStatus" | "purchaseDate">;
  amount: number;
  paymentMethod: SupplierPaymentMethod;
  paymentDate: string;
  balanceBefore: number;
  balanceAfter: number;
  referenceNumber?: string;
  notes?: string;
  recordedBy: string | { _id: string; fullName?: string; name?: string; email: string };
  createdAt: string;
};

export type RecordSupplierPaymentPayload = {
  amount: number;
  paymentMethod: SupplierPaymentMethod;
  paymentDate?: string;
  referenceNumber?: string;
  notes?: string;
};

export type Pagination = {
  currentPage: number;
  totalPages: number;
  totalPayments?: number;
  totalSuppliers?: number;
  limit: number;
};

export type SupplierBalance = {
  supplier: Pick<Supplier, "_id" | "name" | "phone" | "email" | "isActive">;
  totals: {
    totalPurchased: number;
    totalPaid: number;
    outstandingAmount: number;
    purchaseCount: number;
    oldestPurchaseDate: string | null;
    newestPurchaseDate: string | null;
  };
};

export type SupplierDue = {
  supplier: Pick<Supplier, "_id" | "name" | "phone" | "email" | "isActive">;
  totalPurchased: number;
  totalPaid: number;
  outstandingAmount: number;
  purchaseCount: number;
  oldestPurchaseDate?: string;
  newestPurchaseDate?: string;
};

export type SupplierDues = {
  dues: SupplierDue[];
  pagination: Pagination;
};

export type SupplierPaymentHistory = {
  supplier: Pick<Supplier, "_id" | "name" | "phone" | "isActive">;
  payments: SupplierPayment[];
  pagination: Pagination;
};

export type PurchasePaymentHistory = {
  purchase: Pick<Purchase, "_id" | "totalAmount" | "paidAmount" | "paymentStatus" | "purchaseDate"> & {
    outstandingAmount: number;
  };
  payments: SupplierPayment[];
  dataQuality: {
    unrecordedInitialPayment: number;
  };
  pagination: Pagination;
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export const getSupplierDues = (params?: { page?: number; limit?: number }) =>
  client.get<ApiResponse<SupplierDues>>("/supplier-payments/dues", { params });

export const getSupplierBalance = (supplierId: string) =>
  client.get<ApiResponse<SupplierBalance>>(
    `/supplier-payments/suppliers/${supplierId}/balance`,
  );

export const getSupplierPayments = (
  supplierId: string,
  params?: { page?: number; limit?: number },
) =>
  client.get<ApiResponse<SupplierPaymentHistory>>(
    `/supplier-payments/suppliers/${supplierId}/payments`,
    { params },
  );

export const getPurchasePayments = (
  purchaseId: string,
  params?: { page?: number; limit?: number },
) =>
  client.get<ApiResponse<PurchasePaymentHistory>>(
    `/supplier-payments/purchases/${purchaseId}/payments`,
    { params },
  );

export const recordSupplierPayment = (
  purchaseId: string,
  payload: RecordSupplierPaymentPayload,
) =>
  client.post<ApiResponse<SupplierPayment>>(
    `/supplier-payments/purchases/${purchaseId}/payments`,
    payload,
  );
