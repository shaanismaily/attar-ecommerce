import client from "./client";

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export type NamedReference = {
  _id: string;
  name?: string;
  sku?: string;
  slug?: string;
  densityGramsPerMl?: number;
  fullName?: string;
  email?: string;
};

export type ProductionVariantReference = {
  _id: string;
  volume: 3 | 6 | 12;
  stock?: number;
  price?: number;
  averageCostPerUnit?: number;
  product?: string | NamedReference;
};

export type ProductionOutput = {
  variant: string | ProductionVariantReference;
  volumeMl: number;
  bottleCount: number;
  totalVolumeMl: number;
  packagingCostPerBottle: number;
  fragranceCostPerBottle: number;
  totalCostPerBottle: number;
  totalOutputCost: number;
};

export type ProductionBatch = {
  _id: string;
  rawMaterial: string | NamedReference;
  materialName: string;
  densityGramsPerMl: number;
  averageCostPerGramSnapshot: number;
  totalVolumeMl: number;
  consumedGrams: number;
  totalFragranceCost: number;
  totalPackagingCost: number;
  totalProductionCost: number;
  outputs: ProductionOutput[];
  productionDate: string;
  notes?: string;
  producedBy?: string | NamedReference;
  createdAt: string;
  updatedAt: string;
};

export type ProductionListParams = {
  page?: number;
  limit?: number;
  rawMaterialId?: string;
  startDate?: string;
  endDate?: string;
};

export type ProductionListResponse = {
  batches: ProductionBatch[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalBatches: number;
    limit: number;
  };
};

export type CreateProductionOutput = {
  variantId: string;
  bottleCount: number;
  packagingCostPerBottle: number;
};

export type CreateProductionPayload = {
  rawMaterialId: string;
  outputs: CreateProductionOutput[];
  productionDate?: string;
  notes?: string;
};

export const getProductionBatches = (params?: ProductionListParams) =>
  client.get<ApiResponse<ProductionListResponse>>("/production", { params });

export const getProductionBatchById = (batchId: string) =>
  client.get<ApiResponse<ProductionBatch>>(`/production/${batchId}`);

export const createProductionBatch = (data: CreateProductionPayload) =>
  client.post<ApiResponse<ProductionBatch>>("/production", data);
