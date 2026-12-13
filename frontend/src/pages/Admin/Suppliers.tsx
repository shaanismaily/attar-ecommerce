
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Truck,
  Pencil,
  Phone,
  Mail,
  MapPin,
  X,
  Power,
} from "lucide-react";

import {
  createSupplier,
  getSuppliers,
  updateSupplier,
  deactivateSupplier,
  type Supplier,
  type CreateSupplierPayload,
} from "../../api/suppliers";

const emptyForm: CreateSupplierPayload = {
  name: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
};

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

function Suppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] =
    useState<Supplier | null>(null);
  const [form, setForm] =
    useState<CreateSupplierPayload>(emptyForm);

  const fetchSuppliers = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getSuppliers();
      setSuppliers(response.data.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load suppliers."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchSuppliers();
  }, []);

  const filteredSuppliers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return suppliers.filter((supplier) => {
      const matchesSearch =
        !query ||
        supplier.name.toLowerCase().includes(query) ||
        supplier.phone.toLowerCase().includes(query) ||
        supplier.contactPerson?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && supplier.isActive) ||
        (statusFilter === "INACTIVE" && !supplier.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [suppliers, search, statusFilter]);

  const activeCount = suppliers.filter(
    (supplier) => supplier.isActive
  ).length;

  const inactiveCount = suppliers.length - activeCount;

  const openAddModal = () => {
    setEditingSupplier(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setForm({
      name: supplier.name,
      contactPerson: supplier.contactPerson || "",
      phone: supplier.phone,
      email: supplier.email || "",
      address: supplier.address || "",
      notes: supplier.notes || "",
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;

    setModalOpen(false);
    setEditingSupplier(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const payload: CreateSupplierPayload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      ...(form.contactPerson?.trim() && {
        contactPerson: form.contactPerson.trim(),
      }),
      ...(form.email?.trim() && {
        email: form.email.trim(),
      }),
      ...(form.address?.trim() && {
        address: form.address.trim(),
      }),
      ...(form.notes?.trim() && {
        notes: form.notes.trim(),
      }),
    };

    if (!payload.name || !payload.phone) {
      setError("Supplier name and phone are required.");
      return;
    }

    try {
      setSubmitting(true);

      if (editingSupplier) {
        const response = await updateSupplier(
          editingSupplier._id,
          payload
        );

        setSuppliers((previous) =>
          previous.map((supplier) =>
            supplier._id === editingSupplier._id
              ? response.data.data
              : supplier
          )
        );

        setSuccess("Supplier updated successfully.");
      } else {
        const response = await createSupplier(payload);

        setSuppliers((previous) => [
          response.data.data,
          ...previous,
        ]);

        setSuccess("Supplier created successfully.");
      }

      setModalOpen(false);
      setEditingSupplier(null);
      setForm(emptyForm);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save supplier."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (supplier: Supplier) => {
    const confirmed = window.confirm(
      `Deactivate ${supplier.name}? This supplier will remain in your records but will no longer be active.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setUpdatingStatusId(supplier._id);

    try {
      const response = await deactivateSupplier(supplier._id);

      setSuppliers((previous) =>
        previous.map((item) =>
          item._id === supplier._id
            ? response.data.data
            : item
        )
      );

      setSuccess(`${supplier.name} has been deactivated.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to deactivate supplier."
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleReactivate = async (supplier: Supplier) => {
    setError("");
    setSuccess("");
    setUpdatingStatusId(supplier._id);

    try {
      const response = await updateSupplier(supplier._id, { isActive: true });

      setSuppliers((previous) =>
        previous.map((item) =>
          item._id === supplier._id ? response.data.data : item
        )
      );

      setSuccess(`${supplier.name} has been reactivated.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reactivate supplier."
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0b3522]">
            Suppliers
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your fragrance and packaging suppliers.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Plus size={18} />
          Add supplier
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

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-[#f7f6f2] text-[#0F5132]">
              <Truck size={21} />
            </div>
            <div>
              <p className="text-sm text-gray-500">
                Total suppliers
              </p>
              <p className="text-2xl font-semibold text-[#0b3522]">
                {suppliers.length}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="text-sm text-gray-500">Active suppliers</p>
          <p className="mt-2 text-2xl font-semibold text-[#0F5132]">
            {activeCount}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="text-sm text-gray-500">Inactive suppliers</p>
          <p className="mt-2 text-2xl font-semibold text-gray-500">
            {inactiveCount}
          </p>
        </div>
      </div>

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
              placeholder="Search by supplier, contact or phone..."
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

      {/* Supplier directory */}
      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="border-b border-[#e5e1d7] px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-[#0b3522]">
            Supplier directory
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            {filteredSuppliers.length} suppliers displayed
          </p>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Loading suppliers...
          </div>
        ) : filteredSuppliers.length === 0 ? (
          <div className="p-12 text-center">
            <Truck
              size={36}
              className="mx-auto mb-3 text-gray-300"
            />
            <p className="font-medium text-[#0b3522]">
              No suppliers found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Add a supplier or adjust your search filters.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#e5e1d7]">
            {filteredSuppliers.map((supplier) => (
              <div
                key={supplier._id}
                className="flex flex-col gap-4 p-5 transition hover:bg-[#fdfcf9] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#f7f6f2] text-[#0F5132]">
                    <Truck size={21} />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium text-[#0b3522]">
                        {supplier.name}
                      </h3>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${
                          supplier.isActive
                            ? "bg-green-50 text-green-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {supplier.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </div>

                    {supplier.contactPerson && (
                      <p className="mt-1 text-sm text-gray-500">
                        Contact: {supplier.contactPerson}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
                      <span className="flex items-center gap-1.5">
                        <Phone size={13} />
                        {supplier.phone}
                      </span>

                      {supplier.email && (
                        <span className="flex items-center gap-1.5">
                          <Mail size={13} />
                          {supplier.email}
                        </span>
                      )}

                      {supplier.address && (
                        <span className="flex items-center gap-1.5">
                          <MapPin size={13} />
                          {supplier.address}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 gap-2 sm:justify-end">
                  <button
                    onClick={() => openEditModal(supplier)}
                    className="flex items-center gap-2 rounded-lg border border-[#e5e1d7] px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-[#0F5132] hover:text-[#0F5132]"
                  >
                    <Pencil size={14} />
                    Edit
                  </button>

                  {supplier.isActive && (
                    <button
                      disabled={updatingStatusId === supplier._id}
                      onClick={() =>
                        void handleDeactivate(supplier)
                      }
                      className="flex items-center gap-2 rounded-lg border border-[#e5e1d7] px-3 py-2 text-xs font-medium text-gray-500 transition hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Power size={14} />
                      {updatingStatusId === supplier._id
                        ? "Deactivating..."
                        : "Deactivate"}
                    </button>
                  )}
                  {!supplier.isActive && (
                    <button
                      disabled={updatingStatusId === supplier._id}
                      onClick={() => void handleReactivate(supplier)}
                      className="flex items-center gap-2 rounded-lg border border-[#0F5132]/30 px-3 py-2 text-xs font-medium text-[#0F5132] transition hover:border-[#0F5132] hover:bg-[#f3f8f4] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Power size={14} />
                      {updatingStatusId === supplier._id
                        ? "Reactivating..."
                        : "Reactivate"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add/Edit modal */}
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
                  {editingSupplier
                    ? "Edit supplier"
                    : "Add supplier"}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Enter supplier contact information.
                </p>
              </div>

              <button
                onClick={closeModal}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Supplier name *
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
                  placeholder="e.g. Al-Haram Fragrances"
                  className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-600">
                    Contact person
                  </label>
                  <input
                    value={form.contactPerson}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        contactPerson: event.target.value,
                      }))
                    }
                    placeholder="Contact name"
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-600">
                    Phone number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={form.phone}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        phone: event.target.value,
                      }))
                    }
                    placeholder="Phone number"
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      email: event.target.value,
                    }))
                  }
                  placeholder="supplier@example.com"
                  className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Address
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      address: event.target.value,
                    }))
                  }
                  placeholder="Supplier address"
                  className="w-full resize-none rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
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
                  placeholder="Additional supplier information..."
                  className="w-full resize-none rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
                />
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
                    : editingSupplier
                      ? "Save changes"
                      : "Create supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Suppliers;
