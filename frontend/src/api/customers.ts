import client from "./client";

export type CustomerChannel = "ONLINE" | "OFFLINE";

export type CustomerUser = {
  _id: string;
  fullName: string;
  email: string;
};

export type Customer = {
  _id: string;
  fullName: string;
  phone?: string;
  email?: string;
  user?: string | CustomerUser | null;
  channels: CustomerChannel[];
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CustomersQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  channel?: "ONLINE" | "OFFLINE" | "BOTH";
  isActive?: boolean;
  sort?: "newest" | "oldest";
};

export type CustomerPagination = {
  currentPage: number;
  totalPages: number;
  totalCustomers: number;
  limit: number;
};

export type CustomersListResponse = {
  customers: Customer[];
  pagination: CustomerPagination;
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export type CustomerProfileStatistics = {
  posSpent: number;
  onlineSpent: number;
  lifetimeSpent: number;
  posPurchaseCount: number;
  onlinePurchaseCount: number;
  totalPurchaseCount: number;
  lastPurchase: string | null;
};

export type PopularProduct = {
  productName: string;
  quantity: number;
  revenue: number;
};

export type CustomerProfile = {
  customer: Customer;
  statistics: CustomerProfileStatistics;
  popularProducts: PopularProduct[];
};

export type CustomerTransactionItem = {
  productName: string;
  volume: number;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

export type CustomerTransaction = {
  _id: string;
  transactionType: "POS" | "ONLINE";
  reference: string;
  amount: number;
  status: string;
  paymentStatus: string;
  paymentMethod?: "CASH" | "UPI" | "CARD";
  grossProfit?: number;
  deliveredAt?: string;
  createdAt: string;
  items: CustomerTransactionItem[];
};

export type CustomerTransactionsResponse = {
  transactions: CustomerTransaction[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalTransactions: number;
    limit: number;
  };
};

export const getCustomers = (params?: CustomersQueryParams) =>
  client.get<ApiResponse<CustomersListResponse>>("/customers", {
    params,
  });

export const getCustomerById = (customerId: string) =>
  client.get<ApiResponse<CustomerProfile>>(`/customers/${customerId}`);

export const getCustomerTransactions = (
  customerId: string,
  params?: { page?: number; limit?: number },
) =>
  client.get<ApiResponse<CustomerTransactionsResponse>>(
    `/customers/${customerId}/transactions`,
    { params },
  );
