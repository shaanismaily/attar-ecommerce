
import client from "./client";

export type Supplier = {
  _id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateSupplierPayload = {
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
};

export type UpdateSupplierPayload = Partial<CreateSupplierPayload> & {
  isActive?: boolean;
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

// Create supplier
export const createSupplier = (data: CreateSupplierPayload) =>
  client.post<ApiResponse<Supplier>>("/suppliers", data);

// Get all suppliers
export const getSuppliers = () =>
  client.get<ApiResponse<Supplier[]>>("/suppliers");

// Get supplier by ID
export const getSupplierById = (supplierId: string) =>
  client.get<ApiResponse<Supplier>>(`/suppliers/${supplierId}`);

// Update supplier
export const updateSupplier = (
  supplierId: string,
  data: UpdateSupplierPayload
) =>
  client.patch<ApiResponse<Supplier>>(
    `/suppliers/${supplierId}`,
    data
  );

// Deactivate supplier
export const deactivateSupplier = (supplierId: string) =>
  client.delete<ApiResponse<Supplier>>(`/suppliers/${supplierId}`);
