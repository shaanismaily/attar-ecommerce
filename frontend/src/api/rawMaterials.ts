
import client from "./client";

export type RawMaterialProduct = {
  _id: string;
  name: string;
  slug?: string;
};

export type RawMaterial = {
  _id: string;
  name: string;
  sku?: string;
  densityGramsPerMl: number;
  stockGrams: number;
  product: string | RawMaterialProduct;
  minimumStockGrams: number;
  averageCostPerGram: number;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateRawMaterialPayload = {
  name: string;
  sku?: string;
  productId: string;
  densityGramsPerMl: number;
  minimumStockGrams?: number;
  notes?: string;
};

export type UpdateRawMaterialPayload = Partial<
  Omit<CreateRawMaterialPayload, "productId">
> & {
  isActive?: boolean;
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

// Create raw material
export const createRawMaterial = (
  data: CreateRawMaterialPayload
) =>
  client.post<ApiResponse<RawMaterial>>(
    "/raw-materials",
    data
  );

// Get all raw materials
export const getRawMaterials = () =>
  client.get<ApiResponse<RawMaterial[]>>(
    "/raw-materials"
  );

// Get raw material by ID
export const getRawMaterialById = (rawMaterialId: string) =>
  client.get<ApiResponse<RawMaterial>>(
    `/raw-materials/${rawMaterialId}`
  );

// Update raw material
export const updateRawMaterial = (
  rawMaterialId: string,
  data: UpdateRawMaterialPayload
) =>
  client.patch<ApiResponse<RawMaterial>>(
    `/raw-materials/${rawMaterialId}`,
    data
  );

// Deactivate raw material
export const deactivateRawMaterial = (
  rawMaterialId: string
) =>
  client.delete<ApiResponse<RawMaterial>>(
    `/raw-materials/${rawMaterialId}`
  );
