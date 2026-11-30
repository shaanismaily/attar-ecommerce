
import client from "./client";

export type PaymentStatus = "PAID" | "PARTIAL" | "UNPAID";

export type PurchaseSupplier = {
  _id: string;
  name: string;
  phone: string;
  email?: string;
};

export type PurchaseRawMaterial = {
  _id: string;
  name: string;
  sku?: string;
  densityGramsPerMl?: number;
};

export type PurchaseUser = {
  _id: string;
  name: string;
  email: string;
};

export type PurchaseItem = {
  rawMaterial: string | PurchaseRawMaterial;
  materialName: string;
  quantityGrams: number;
  costPerGram: number;
  subtotal: number;
  allocatedAdditionalCosts: number;
  landedCostPerGram: number;
};

export type Purchase = {
  _id: string;
  supplier: string | PurchaseSupplier;
  items: PurchaseItem[];
  additionalCosts: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: PaymentStatus;
  purchaseDate: string;
  notes?: string;
  purchasedBy?: string | PurchaseUser;
  createdAt: string;
  updatedAt: string;
};

export type CreatePurchaseItem = {
  rawMaterialId: string;
  quantityGrams: number;
  costPerGram: number;
};

export type CreatePurchasePayload = {
  supplierId: string;
  items: CreatePurchaseItem[];
  additionalCosts?: number;
  paidAmount?: number;
  purchaseDate?: string;
  notes?: string;
};

export type PurchasesQueryParams = {
  page?: number;
  limit?: number;
  supplierId?: string;
  startDate?: string;
  endDate?: string;
};

export type PurchasesListResponse = {
  purchases: Purchase[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalPurchases: number;
    limit: number;
  };
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export const createPurchase = (data: CreatePurchasePayload) =>
  client.post<ApiResponse<Purchase>>("/purchases", data);

export const getPurchases = (params?: PurchasesQueryParams) =>
  client.get<ApiResponse<PurchasesListResponse>>("/purchases", { params });

export const getPurchaseById = (purchaseId: string) =>
  client.get<ApiResponse<Purchase>>(`/purchases/${purchaseId}`);
