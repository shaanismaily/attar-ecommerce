import client from "./client";
import type { AxiosRequestConfig } from "axios";

export type SortOption =
  "featured" | "price-asc" | "price-desc" | "rating" | "newest";

export type Gender = "men" | "women" | "unisex";

export type Variant = {
  _id: string;
  volume: number;
  price: number;
  stock: number;
  isAvailable: boolean;
};

/**
 * Catalogue creation deliberately does not establish inventory. Finished
 * bottles receive quantity and valuation only through the audited inventory
 * workflow (for example, production or an opening-inventory adjustment).
 */
export type CreateProductVariant = {
  volume: 3 | 6 | 12;
  price: number;
  stock: 0;
  isAvailable: boolean;
};

export type ProductImage = {
  url: string;
  publicId: string;
};

type Category = {
  _id: string;
  name: string;
  slug: string;
};

export type FragranceNoteSection = {
  description?: string;
  notes: string[];
};

export type FragranceNotes = {
  top: FragranceNoteSection;
  heart: FragranceNoteSection;
  base: FragranceNoteSection;
};

export type Product = {
  _id: string;
  name: string;
  slug: string;
  tagline?: string;
  description: string;

  isFeatured: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isPublished: boolean;

  gender: Gender;

  images: ProductImage[];
  category: Category;
  variants: Variant[];

  fragranceNotes: FragranceNotes;

  longevity: string;
  sillage: string;
  concentration: string;

  startingPrice?: number;
};

/** Product returned by catalogue mutations; variants are returned separately
 * on creation and are not guaranteed to be populated on archive/update. */
export type AdminProduct = Omit<Product, "variants"> & {
  variants?: Variant[];
};

export type CreateProductData = {
  name: string;
  tagline?: string;
  description: string;

  isFeatured: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isPublished: boolean;

  gender: "men" | "women" | "unisex";

  images: File[];

  categoryId: string;

  fragranceNotes: FragranceNotes;

  longevity: string;
  sillage: string;
  concentration: string;

  variants: CreateProductVariant[];
};

export type UpdateProductData = Partial<
  Omit<CreateProductData, "images" | "categoryId" | "variants">
> & {
  category?: string;
};

export type RelatedProduct = Pick<
  Product,
  "_id" | "name" | "slug" | "images" | "category"
> & {
  startingPrice: number;
};

export type ProductListResponse = {
  products: Product[];
  page: number;
  limit: number;
  totalProducts: number;
  totalPages: number;
  priceRange: {
    min: number;
    max: number;
  };
};

export type ProductDetailResponse = {
  product: Product;
  relatedProducts: RelatedProduct[];
};

export type CreateProductResponse = {
  product: AdminProduct;
  variants: Variant[];
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export const getProducts = (
  params?: Record<string, unknown>,
  signal?: AbortSignal,
) =>
  client.get<ApiResponse<ProductListResponse>>("/products", {
    params,
    signal,
  });

export const getAdminProducts = (
  params?: Record<string, unknown>,
  signal?: AbortSignal,
) =>
  client.get<ApiResponse<ProductListResponse>>("/admin/products", {
    params,
    signal,
  });

export const getProduct = (slug: string) =>
  client.get<ApiResponse<ProductDetailResponse>>(`/products/${slug}`);

export const getFeaturedProduct = (config?: AxiosRequestConfig) =>
  client.get<ApiResponse<Product>>("/products/featured", config);

export const createProduct = (data: CreateProductData) => {
  const formData = new FormData();

  formData.append("name", data.name);
  if (data.tagline) formData.append("tagline", data.tagline);
  formData.append("description", data.description);
  formData.append("categoryId", data.categoryId);
  formData.append("gender", data.gender);
  formData.append("fragranceNotes", JSON.stringify(data.fragranceNotes));
  formData.append("longevity", data.longevity);
  formData.append("sillage", data.sillage);
  formData.append("concentration", data.concentration);
  formData.append("isFeatured", String(data.isFeatured));
  formData.append("isBestSeller", String(data.isBestSeller));
  formData.append("isNewArrival", String(data.isNewArrival));
  formData.append("variants", JSON.stringify(data.variants));
  formData.append("isPublished", String(data.isPublished));
  data.images.forEach((image) => formData.append("images", image));

  return client.post<ApiResponse<CreateProductResponse>>(
    "/admin/products",
    formData,
  );
};

export const updateProduct = (productId: string, data: UpdateProductData) =>
  client.patch<ApiResponse<AdminProduct>>(`/admin/products/${productId}`, data);

export const updateProductImages = (productId: string, images: File[]) => {
  const formData = new FormData();
  images.forEach((image) => formData.append("images", image));

  return client.patch<ApiResponse<AdminProduct>>(
    `/admin/products/${productId}/images`,
    formData,
  );
};

export const deleteProduct = (productId: string) =>
  client.delete<ApiResponse<AdminProduct>>(`/admin/products/${productId}`);
