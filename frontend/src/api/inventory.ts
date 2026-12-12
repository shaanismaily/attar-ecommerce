import client from "./client";

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export type ProductReference = {
  _id: string;
  name: string;
  slug?: string;
  isPublished?: boolean;
};

export type VariantReference = {
  _id: string;
  volume: 3 | 6 | 12;
  price?: number;
};

export type UserReference = {
  _id: string;
  fullName?: string;
  name?: string;
  email?: string;
};

export type RawMaterialReference = {
  _id: string;
  name: string;
  sku?: string;
  densityGramsPerMl?: number;
};

export type InventoryOverview = {
  valuation: {
    finishedProducts: number;
    rawMaterials: number;
    total: number;
    isComplete: boolean;
  };
  counts: {
    variants: number;
    rawMaterials: number;
    lowRawMaterials: number;
    outOfStockVariants: number;
  };
  lowStockAlerts: {
    rawMaterials: Array<{
      _id: string;
      name: string;
      sku?: string;
      stockGrams: number;
      minimumStockGrams: number;
    }>;
    finishedVariants: Array<{
      _id: string;
      volume: number;
      stock: number;
      product?: string | ProductReference;
    }>;
  };
  dataQuality: {
    variantsWithMissingCost: number;
    rawMaterialsWithMissingCost: number;
  };
};

export type FinishedInventoryItem = {
  _id: string;
  product: string | ProductReference;
  volume: 3 | 6 | 12;
  stock: number;
  averageCostPerUnit: number;
  isAvailable: boolean;
  stockValue: number | null;
  valuationComplete: boolean;
};

export type RawMaterialInventoryItem = {
  _id: string;
  name: string;
  sku?: string;
  product: string | ProductReference;
  densityGramsPerMl: number;
  stockGrams: number;
  minimumStockGrams: number;
  averageCostPerGram: number;
  isActive: boolean;
  stockValue: number | null;
  stockQuantity: number;
  valuationComplete: boolean;
};

export type Pagination = {
  currentPage: number;
  totalPages: number;
  totalVariants?: number;
  totalRawMaterials?: number;
  totalMovements?: number;
  limit: number;
};

export type PaginatedInventory<T, TKey extends string> = {
  [key: string]: T[] | Pagination;
} & {
  pagination: Pagination;
} & Record<TKey, T[]>;

export type FinishedStockMovement = {
  _id: string;
  product: string | ProductReference;
  variant: string | VariantReference;
  movementType:
    | "PURCHASE"
    | "PRODUCTION"
    | "POS_SALE"
    | "ONLINE_ORDER"
    | "ORDER_CANCELLATION"
    | "CUSTOMER_RETURN"
    | "DAMAGE"
    | "ADJUSTMENT";
  direction: "IN" | "OUT";
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  referenceType?: string;
  referenceId?: string;
  note?: string;
  unitCost?: number;
  totalCost?: number;
  lossUnitCost?: number;
  lossValue?: number;
  adjustmentReason?: string;
  performedBy?: string | UserReference;
  createdAt: string;
};

export type RawMaterialMovement = {
  _id: string;
  rawMaterial: string | RawMaterialReference;
  movementType: "PURCHASE" | "BOTTLING" | "ADJUSTMENT";
  direction: "IN" | "OUT";
  quantityGrams: number;
  stockBefore: number;
  stockAfter: number;
  referenceType: string;
  referenceId?: string;
  note?: string;
  unitCostPerGram?: number;
  totalCost?: number;
  lossUnitCostPerGram?: number;
  lossValue?: number;
  adjustmentReason?: string;
  performedBy?: string | UserReference;
  createdAt: string;
};

export type ListInventoryParams = {
  page?: number;
  limit?: number;
  productId?: string;
  variantId?: string;
  rawMaterialId?: string;
  lowStockOnly?: boolean;
  startDate?: string;
  endDate?: string;
};

export type VariantAdjustmentReason =
  | "OPENING_INVENTORY"
  | "STOCKTAKE_CORRECTION"
  | "DAMAGE"
  | "WASTAGE"
  | "THEFT"
  | "OTHER_LOSS"
  | "CUSTOMER_RETURN"
  | "OTHER";

export type RawMaterialAdjustmentReason = Exclude<
  VariantAdjustmentReason,
  "CUSTOMER_RETURN"
>;

export type FinishedStockAdjustment = {
  quantity: number;
  direction: "IN" | "OUT";
  unitCost?: number;
  reason: VariantAdjustmentReason;
  note?: string;
};

export type RawMaterialStockAdjustment = {
  quantityGrams: number;
  direction: "IN" | "OUT";
  unitCostPerGram?: number;
  reason: RawMaterialAdjustmentReason;
  note?: string;
};

export const getInventoryOverview = () =>
  client.get<ApiResponse<InventoryOverview>>("/inventory/overview");

export const getFinishedInventory = (params?: ListInventoryParams) =>
  client.get<ApiResponse<PaginatedInventory<FinishedInventoryItem, "variants">>>(
    "/inventory/finished-products",
    { params }
  );

export const getRawMaterialInventory = (params?: ListInventoryParams) =>
  client.get<ApiResponse<PaginatedInventory<RawMaterialInventoryItem, "rawMaterials">>>(
    "/inventory/raw-materials",
    { params }
  );

export const getFinishedStockMovements = (params?: ListInventoryParams) =>
  client.get<ApiResponse<PaginatedInventory<FinishedStockMovement, "movements">>>(
    "/inventory/stock-movements",
    { params }
  );

export const getRawMaterialMovements = (params?: ListInventoryParams) =>
  client.get<ApiResponse<PaginatedInventory<RawMaterialMovement, "movements">>>(
    "/inventory/raw-material-movements",
    { params }
  );

export const recordFinishedStockAdjustment = (
  variantId: string,
  data: FinishedStockAdjustment
) =>
  client.post<ApiResponse<unknown>>(
    `/inventory/finished-products/${variantId}/adjustments`,
    data
  );

export const recordRawMaterialStockAdjustment = (
  rawMaterialId: string,
  data: RawMaterialStockAdjustment
) =>
  client.post<ApiResponse<unknown>>(
    `/inventory/raw-materials/${rawMaterialId}/adjustments`,
    data
  );
