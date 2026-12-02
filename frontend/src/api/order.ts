import client from "./client";
import type { Address } from "./addresses";

export type OrderStatus =
  | "pending"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

// V1 intentionally supports only payment methods whose collection or
// verification can be handled by staff. Neither selection means payment is
// complete when the order is placed.
export type PaymentMethod = "CASH_ON_DELIVERY" | "MANUAL_UPI";

export type OrderProduct = {
  _id: string;
  name: string;
  slug?: string;
  images?: { url: string; publicId: string }[];
};

export type OrderVariant = {
  _id: string;
  volume: number;
  price: number;
  stock?: number;
};

export type OrderItem = {
  product: string | OrderProduct;
  variant: string | OrderVariant;
  productName: string;
  volume: number;
  price: number;
  quantity: number;
  subtotal: number;
  unitCost?: number;
  totalCost?: number;
  grossProfit?: number;
};

export type ShippingAddressSnapshot = {
  firstName: string;
  lastName: string;
  phone: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  country: string;
  zipCode: string;
  addressType: "home" | "work" | "other";
};

export type Order = {
  _id: string;
  createdAt?: string;
  orderedBy: string;
  subtotal: number;
  shippingCharge: number;
  totalAmount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveredAt?: string;
  shippingAddress?: Address;
  shippingAddressSnapshot?: ShippingAddressSnapshot;
  orderItems: OrderItem[];
};

export type OrderItemData = {
  productId: string;
  variantId: string;
  quantity: number;
};

export type OrderData = {
  addressId: string;
  items: OrderItemData[];
  paymentMethod: PaymentMethod;
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export type OrderPagination = {
  currentPage: number;
  totalPages: number;
  totalOrders: number;
  limit: number;
};

export type AdminOrdersData = {
  orders: Order[];
  pagination: OrderPagination;
};

export type OrderParams = {
  page?: number;
  limit?: number;
  query?: string;
  sortType?: "asc" | "desc";
};

export const createOrder = (data: OrderData) =>
  client.post<ApiResponse<Order>>("/orders", data);

export const getOrders = (signal?: AbortSignal) =>
  client.get<ApiResponse<Order[]>>("/orders/me", { signal });

export const getOrder = (orderId: string, signal?: AbortSignal) =>
  client.get<ApiResponse<Order>>(`/orders/${orderId}`, { signal });

export const cancelOrder = (orderId: string) =>
  client.patch<ApiResponse<null>>(`/orders/${orderId}/cancel`);

export const getAllOrders = (params: OrderParams, signal?: AbortSignal) =>
  client.get<ApiResponse<AdminOrdersData>>("/admin/orders", {
    params,
    signal,
  });

export const updateOrderStatus = (
  orderId: string,
  updatedStatus: OrderStatus,
) =>
  client.patch<ApiResponse<{ orderStatus: OrderStatus; deliveredAt?: string }>>(
    `/admin/orders/${orderId}/status`,
    { updatedStatus },
  );

export const updateOrderPaymentStatus = (
  orderId: string,
  paymentStatus: PaymentStatus,
) =>
  client.patch<ApiResponse<{ paymentStatus: PaymentStatus }>>(
    `/admin/orders/${orderId}/payment-status`,
    { paymentStatus },
  );
