
import client from "./client";

export type PaymentMethod = "CASH" | "UPI" | "CARD";

export type CreateSaleItem = {
  variantId: string;
  quantity: number;
  sellingPrice: number;
};

export type CreateSalePayload = {
  items: CreateSaleItem[];
  paymentMethod: PaymentMethod;
  amountReceived: number;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
};

export type SaleItem = {
  product: string | { _id: string; name: string; slug?: string };
  variant: string | { _id: string; volume: number; price: number };
  productName: string;
  volume: number;
  listedPrice: number;
  sellingPrice: number;
  quantity: number;
  subtotal: number;
  unitCost: number;
  totalCost: number;
  grossProfit: number;
};

export type Sale = {
  _id: string;
  receiptNumber: string;
  items: SaleItem[];
  subtotal: number;
  totalAmount: number;
  totalCost: number;
  grossProfit: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  changeReturned: number;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  soldBy:
    | string
    | { _id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
};

export type SalesListResponse = {
  sales: Sale[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalSales: number;
    limit: number;
  };
};

export type SalesQueryParams = {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  customerPhone?: string;
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export const createSale = (data: CreateSalePayload) =>
  client.post<ApiResponse<Sale>>("/sales", data);

export const getSales = (params?: SalesQueryParams) =>
  client.get<ApiResponse<SalesListResponse>>("/sales", { params });

export const getSaleById = (saleId: string) =>
  client.get<ApiResponse<Sale>>(`/sales/${saleId}`);
