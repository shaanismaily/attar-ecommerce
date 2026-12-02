import client from "./client"

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export type Variant = {
  _id: string;
  product: string;
  volume: 3 | 6 | 12;
  price: number;
  stock: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
};

/** New variants begin at zero stock; stock is owned by audited inventory APIs. */
export type CreateVariantData = {
  product: string;
  volume: 3 | 6 | 12;
  price: number;
  isAvailable?: boolean;
  stock?: 0;
};

/** Catalogue edits cannot mutate on-hand stock or inventory valuation. */
export type UpdateVariantData = {
  price?: number;
  isAvailable?: boolean;
};

export const getVariants = (productId: string) =>
  client.get<ApiResponse<Variant[]>>(`/products/${productId}/variants`);

export const createVariant = (data: CreateVariantData) =>
  client.post<ApiResponse<Variant>>("/admin/variants", data);

export const updateVariant = (data: UpdateVariantData, variantId: string) =>
  client.patch<ApiResponse<Variant>>(`/admin/variants/${variantId}`, data);
