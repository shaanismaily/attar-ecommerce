
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import {
  Plus,
  Search,
  FlaskConical,
  Pencil,
  Power,
  X,
  AlertTriangle,
  Package,
} from "lucide-react";

import {
  createRawMaterial,
  getRawMaterials,
  updateRawMaterial,
  deactivateRawMaterial,
  type RawMaterial,
  type CreateRawMaterialPayload,
} from "../../api/rawMaterials";

import {
  getProducts,
  type Product,
} from "../../api/products";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

type FormData = {
  name: string;
  sku: string;
  productId: string;
  densityGramsPerMl: string;
  minimumStockGrams: string;
  notes: string;
};

const emptyForm: FormData = {
  name: "",
  sku: "",
  productId: "",
  densityGramsPerMl: "1",
  minimumStockGrams: "0",
  notes: "",
};

const getErrorMessage = (
  error: unknown,
  fallback: string
) => {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.message ||
      fallback
    );
  }

  return error instanceof Error ? error.message : fallback;
};

const getProductName = (
  product: RawMaterial["product"]
) => {
  if (typeof product === "string") {
    return "Product unavailable";
  }

  return product?.name || "Product unavailable";
};

function RawMaterials() {
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] =
    useState<RawMaterial | null>(null);

  const [form, setForm] = useState<FormData>(emptyForm);

  // Fetch raw materials and products
  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");

      const [materialsResponse, productsResponse] =
        await Promise.all([
          getRawMaterials(),
          getProducts({ limit: 100 }),
        ]);

      setRawMaterials(materialsResponse.data.data);
      setProducts(
        productsResponse.data.data.products.filter(
          (product) => product.isPublished
        )
      );
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to load inventory data.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  // Inventory calculations
  const activeMaterials = rawMaterials.filter(
    (material) => material.isActive
  );

  const activeCount = activeMaterials.length;

  const lowStockMaterials = activeMaterials.filter(
    (material) =>
      material.stockGrams <= material.minimumStockGrams
  );

  const totalStock = activeMaterials.reduce(
    (total, material) => total + material.stockGrams,
    0
  );

  // Search and filters
  const filteredMaterials = useMemo(() => {
    const query = search.trim().toLowerCase();

    return rawMaterials.filter((material) => {
      const productName = getProductName(material.product);

      const matchesSearch =
        !query ||
        material.name.toLowerCase().includes(query) ||
        material.sku?.toLowerCase().includes(query) ||
        productName.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && material.isActive) ||
        (statusFilter === "INACTIVE" && !material.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [rawMaterials, search, statusFilter]);

  // Modal handlers
  const openAddModal = () => {
    setEditingMaterial(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (material: RawMaterial) => {
    setEditingMaterial(material);

    setForm({
      name: material.name,
      sku: material.sku || "",
      productId:
        typeof material.product === "string"
          ? material.product
          : material.product._id,
      densityGramsPerMl: String(
        material.densityGramsPerMl
      ),
      minimumStockGrams: String(
        material.minimumStockGrams
      ),
      notes: material.notes || "",
    });

    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;

    setModalOpen(false);
    setEditingMaterial(null);
    setForm(emptyForm);
    setError("");
  };

  // Create / update
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const density = Number(form.densityGramsPerMl);
    const minimumStock = Number(form.minimumStockGrams);

    if (
      !form.name.trim() ||
      !Number.isFinite(density) ||
      density <= 0 ||
      !Number.isFinite(minimumStock) ||
      minimumStock < 0
    ) {
      setError("Please enter valid raw material details.");
      return;
    }

    if (!editingMaterial && !form.productId) {
      setError("Please select an associated product.");
      return;
    }

    const payload: Omit<CreateRawMaterialPayload, "productId"> = {
      name: form.name.trim(),
      densityGramsPerMl: density,
      minimumStockGrams: minimumStock,
      ...(form.sku.trim() && {
        sku: form.sku.trim(),
      }),
      ...(form.notes.trim() && {
        notes: form.notes.trim(),
      }),
    };

    try {
      setSubmitting(true);

      if (editingMaterial) {
        const response = await updateRawMaterial(
          editingMaterial._id,
          {
            name: payload.name,
            sku: payload.sku,
            densityGramsPerMl: payload.densityGramsPerMl,
            minimumStockGrams: payload.minimumStockGrams,
            notes: payload.notes,
          }
        );

        setRawMaterials((previous) =>
          previous.map((material) =>
            material._id === editingMaterial._id
              ? response.data.data
              : material
          )
        );

        setSuccess("Raw material updated successfully.");
      } else {
        const response = await createRawMaterial({
          ...payload,
          productId: form.productId,
        });

        setRawMaterials((previous) => [
          response.data.data,
          ...previous,
        ]);

        setSuccess("Raw material created successfully.");
      }

      setModalOpen(false);
      setEditingMaterial(null);
      setForm(emptyForm);
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to save raw material.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Deactivate
  const handleDeactivate = async (material: RawMaterial) => {
    const confirmed = window.confirm(
      `Deactivate ${material.name}? It will remain in your records but will no longer be active.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const response = await deactivateRawMaterial(
        material._id
      );

      setRawMaterials((previous) =>
        previous.map((item) =>
          item._id === material._id
            ? response.data.data
            : item
        )
      );

      setSuccess(`${material.name} has been deactivated.`);
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to deactivate raw material.")
      );
    }
  };

  // Reactivate
  const handleReactivate = async (material: RawMaterial) => {
    setError("");
    setSuccess("");

    try {
      const response = await updateRawMaterial(
        material._id,
        { isActive: true }
      );

      setRawMaterials((previous) =>
        previous.map((item) =>
          item._id === material._id
            ? response.data.data
            : item
        )
      );

      setSuccess(`${material.name} has been reactivated.`);
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to reactivate raw material.")
      );
    }
  };

  const formatNumber = (value: number) =>
    new Intl.NumberFormat("en-IN", {
      maximumFractionDigits: 3,
    }).format(value);

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0b3522]">
            Raw Materials
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage fragrance oils and raw material inventory.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Plus size={18} />
          Add raw material
        </button>
      </div>

      {/* Notifications */}
      {error && !modalOpen && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {success}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-[#f7f6f2] text-[#0F5132]">
              <FlaskConical size={21} />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total materials</p>
              <p className="text-2xl font-semibold text-[#0b3522]">
                {rawMaterials.length}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="text-sm text-gray-500">Active materials</p>
          <p className="mt-2 text-2xl font-semibold text-[#0F5132]">
            {activeCount}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <AlertTriangle size={15} />
            Low / out of stock
          </div>
          <p className="mt-2 text-2xl font-semibold text-amber-600">
            {lowStockMaterials.length}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="text-sm text-gray-500">
            Total available stock
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#0b3522]">
            {formatNumber(totalStock)}
            <span className="ml-1 text-sm font-normal text-gray-500">
              g
            </span>
          </p>
        </div>
      </div>

      {/* Low stock alert */}
      {!loading && lowStockMaterials.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle
            size={19}
            className="mt-0.5 shrink-0 text-amber-600"
          />
          <div>
            <p className="text-sm font-medium text-amber-900">
              Stock attention required
            </p>
            <p className="mt-1 text-xs text-amber-800">
              {lowStockMaterials.length} active raw material(s)
              have reached or fallen below their minimum stock level.
            </p>
          </div>
        </div>
      )}

      {/* Search and filters */}
      <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-md">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search material, SKU or product..."
              className="w-full rounded-lg border border-[#e5e1d7] py-3 pl-10 pr-4 text-sm outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(["ALL", "ACTIVE", "INACTIVE"] as StatusFilter[]).map(
              (status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-lg border px-4 py-2.5 text-xs font-medium transition ${
                    statusFilter === status
                      ? "border-[#0F5132] bg-[#0F5132] text-white"
                      : "border-[#e5e1d7] text-gray-600 hover:border-[#0F5132]"
                  }`}
                >
                  {status}
                </button>
              )
            )}
          </div>
        </div>
      </section>

      {/* Directory */}
      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="border-b border-[#e5e1d7] px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-[#0b3522]">
            Raw material directory
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            {filteredMaterials.length} materials displayed
          </p>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Loading raw materials...
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="p-12 text-center">
            <FlaskConical
              size={36}
              className="mx-auto mb-3 text-gray-300"
            />
            <p className="font-medium text-[#0b3522]">
              No raw materials found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Add a raw material or adjust your search filters.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#e5e1d7]">
            {filteredMaterials.map((material) => {
              const isLowStock =
                material.stockGrams <=
                material.minimumStockGrams;

              const isOutOfStock = material.stockGrams === 0;

              return (
                <div
                  key={material._id}
                  className="flex flex-col gap-4 p-5 transition hover:bg-[#fdfcf9] xl:flex-row xl:items-center xl:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#f7f6f2] text-[#0F5132]">
                      <FlaskConical size={21} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium text-[#0b3522]">
                          {material.name}
                        </h3>

                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${
                            material.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {material.isActive ? "ACTIVE" : "INACTIVE"}
                        </span>

                        {material.isActive && isLowStock && (
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-medium text-amber-700">
                            {isOutOfStock ? "OUT OF STOCK" : "LOW STOCK"}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-gray-500">
                        {material.sku || "No SKU"}
                        <span className="mx-2">·</span>
                        Product: {getProductName(material.product)}
                      </p>

                      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                        <div>
                          <p className="text-[11px] text-gray-400">
                            Available stock
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#0b3522]">
                            {formatNumber(material.stockGrams)} g
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] text-gray-400">
                            Minimum stock
                          </p>
                          <p className="mt-1 text-sm font-medium text-gray-700">
                            {formatNumber(material.minimumStockGrams)} g
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] text-gray-400">
                            Average cost
                          </p>
                          <p className="mt-1 text-sm font-medium text-gray-700">
                            ₹{formatNumber(material.averageCostPerGram)}/g
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] text-gray-400">
                            Density
                          </p>
                          <p className="mt-1 text-sm font-medium text-gray-700">
                            {formatNumber(material.densityGramsPerMl)} g/ml
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2 xl:justify-end">
                    <button
                      onClick={() => openEditModal(material)}
                      className="flex items-center gap-2 rounded-lg border border-[#e5e1d7] px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-[#0F5132] hover:text-[#0F5132]"
                    >
                      <Pencil size={14} />
                      Edit
                    </button>

                    {material.isActive ? (
                      <button
                        onClick={() =>
                          void handleDeactivate(material)
                        }
                        className="flex items-center gap-2 rounded-lg border border-[#e5e1d7] px-3 py-2 text-xs font-medium text-gray-500 transition hover:border-red-300 hover:text-red-600"
                      >
                        <Power size={14} />
                        Deactivate
                      </button>
                    ) : (
                      <button
                        onClick={() =>
                          void handleReactivate(material)
                        }
                        className="flex items-center gap-2 rounded-lg border border-green-200 px-3 py-2 text-xs font-medium text-green-700 transition hover:bg-green-50"
                      >
                        <Power size={14} />
                        Reactivate
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-100 flex items-center justify-center bg-[#082f1c]/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e5e1d7] p-5">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0b3522]">
                  {editingMaterial
                    ? "Edit raw material"
                    : "Add raw material"}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Enter the raw material details.
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={submitting}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-4 p-5"
            >
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Raw material name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. White Oud"
                  className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  SKU
                </label>
                <input
                  value={form.sku}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      sku: event.target.value,
                    }))
                  }
                  placeholder="e.g. RAW-WO-001"
                  className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>

              {!editingMaterial ? (
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-600">
                    Associated product *
                  </label>
                  <select
                    required
                    value={form.productId}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        productId: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                  >
                    <option value="">Select a product</option>
                    {products.map((product) => (
                      <option
                        key={product._id}
                        value={product._id}
                      >
                        {product.name}
                      </option>
                    ))}
                  </select>

                  {products.length === 0 && (
                    <p className="mt-2 text-xs text-amber-700">
                      No published products available. Publish a
                      product before creating its raw material.
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-600">
                    Associated product
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] px-3 py-3 text-sm text-gray-600">
                    <Package size={16} />
                    {getProductName(editingMaterial.product)}
                  </div>
                  <p className="mt-1 text-xs text-gray-400">
                    Product association cannot be changed.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-600">
                    Density (g/ml) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0.000001"
                    step="any"
                    value={form.densityGramsPerMl}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        densityGramsPerMl: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-600">
                    Minimum stock (grams)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.minimumStockGrams}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        minimumStockGrams: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Notes
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Additional information..."
                  className="w-full resize-none rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>

              <div className="rounded-lg bg-[#f7f6f2] p-3 text-xs leading-relaxed text-gray-500">
                Stock quantity and average cost are automatically
                maintained by purchase and production operations.
                They cannot be edited here.
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-[#e5e1d7] pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="rounded-lg border border-[#e5e1d7] px-5 py-3 text-sm font-medium text-gray-600 transition hover:border-gray-400"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0F5132] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522] disabled:opacity-50"
                >
                  {submitting
                    ? "Saving..."
                    : editingMaterial
                      ? "Save changes"
                      : "Create raw material"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default RawMaterials;
