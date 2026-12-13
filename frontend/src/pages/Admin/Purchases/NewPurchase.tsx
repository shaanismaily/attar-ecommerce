import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  LoaderCircle,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { createPurchase, type CreatePurchaseItem } from "../../../api/purchases";
import { getRawMaterials, type RawMaterial } from "../../../api/rawMaterials";
import { getSuppliers, type Supplier } from "../../../api/suppliers";

type PurchaseLine = {
  id: string;
  rawMaterialId: string;
  quantityGrams: string;
  costPerGram: string;
};

const createLine = (): PurchaseLine => ({
  id: crypto.randomUUID(),
  rawMaterialId: "",
  quantityGrams: "",
  costPerGram: "",
});

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const toFiniteNumber = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

const getErrorMessage = (error: unknown) => {
  const value = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };

  return (
    value.response?.data?.message || value.message || "Something went wrong"
  );
};

function NewPurchase() {
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [additionalCosts, setAdditionalCosts] = useState("0");
  const [paidAmount, setPaidAmount] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([createLine()]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;

    const loadOptions = async () => {
      try {
        setLoadingOptions(true);
        setLoadingError("");
        const [supplierResponse, materialResponse] = await Promise.all([
          getSuppliers(),
          getRawMaterials(),
        ]);

        if (!mounted) return;

        setSuppliers(
          supplierResponse.data.data.filter((supplier) => supplier.isActive),
        );
        setRawMaterials(
          materialResponse.data.data.filter((material) => material.isActive),
        );
      } catch (requestError) {
        if (mounted) {
          setLoadingError(getErrorMessage(requestError));
        }
      } finally {
        if (mounted) setLoadingOptions(false);
      }
    };

    void loadOptions();

    return () => {
      mounted = false;
    };
  }, []);

  const materialById = useMemo(
    () => new Map(rawMaterials.map((material) => [material._id, material])),
    [rawMaterials],
  );

  const lineTotals = useMemo(
    () =>
      lines.map((line) => {
        const quantity = toFiniteNumber(line.quantityGrams);
        const unitCost = toFiniteNumber(line.costPerGram);

        return Number.isFinite(quantity) && Number.isFinite(unitCost)
          ? Math.max(0, quantity) * Math.max(0, unitCost)
          : 0;
      }),
    [lines],
  );

  const itemsTotal = lineTotals.reduce((sum, value) => sum + value, 0);
  const parsedAdditionalCosts = toFiniteNumber(additionalCosts);
  const normalizedAdditionalCosts = Number.isFinite(parsedAdditionalCosts)
    ? Math.max(0, parsedAdditionalCosts)
    : 0;
  const totalAmount = itemsTotal + normalizedAdditionalCosts;
  const parsedPaidAmount = toFiniteNumber(paidAmount);

  const selectedMaterialIds = new Set(
    lines.map((line) => line.rawMaterialId).filter(Boolean),
  );

  const updateLine = (
    id: string,
    field: keyof Omit<PurchaseLine, "id">,
    value: string,
  ) => {
    setLines((current) =>
      current.map((line) =>
        line.id === id ? { ...line, [field]: value } : line,
      ),
    );
  };

  const removeLine = (id: string) => {
    setLines((current) =>
      current.length === 1 ? current : current.filter((line) => line.id !== id),
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!supplierId) {
      setError("Select the supplier for this purchase.");
      return;
    }

    if (!purchaseDate) {
      setError("Enter a purchase date.");
      return;
    }

    if (!Number.isFinite(parsedAdditionalCosts) || parsedAdditionalCosts < 0) {
      setError("Additional costs must be a non-negative amount.");
      return;
    }

    if (!Number.isFinite(parsedPaidAmount) || parsedPaidAmount < 0) {
      setError("Paid amount must be a non-negative amount.");
      return;
    }

    if (parsedPaidAmount > totalAmount) {
      setError("Paid amount cannot exceed the purchase total.");
      return;
    }

    const rawMaterialIds = new Set<string>();
    const items: CreatePurchaseItem[] = [];

    for (const line of lines) {
      const quantityGrams = toFiniteNumber(line.quantityGrams);
      const costPerGram = toFiniteNumber(line.costPerGram);

      if (!line.rawMaterialId) {
        setError("Select a raw material for every purchase line.");
        return;
      }

      if (!materialById.has(line.rawMaterialId)) {
        setError(
          "One selected raw material is unavailable. Refresh and try again.",
        );
        return;
      }

      if (rawMaterialIds.has(line.rawMaterialId)) {
        setError("Each raw material can only be included once in a purchase.");
        return;
      }

      if (!Number.isFinite(quantityGrams) || quantityGrams <= 0) {
        setError("Every quantity must be greater than zero.");
        return;
      }

      if (!Number.isFinite(costPerGram) || costPerGram < 0) {
        setError("Every cost per gram must be zero or greater.");
        return;
      }

      rawMaterialIds.add(line.rawMaterialId);
      items.push({
        rawMaterialId: line.rawMaterialId,
        quantityGrams,
        costPerGram,
      });
    }

    try {
      setSubmitting(true);
      const response = await createPurchase({
        supplierId,
        items,
        additionalCosts: normalizedAdditionalCosts,
        paidAmount: parsedPaidAmount,
        purchaseDate,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });

      navigate(`/admin/purchases/${response.data.data._id}`, {
        replace: true,
        state: {
          success: "Purchase recorded and inventory valuation updated.",
        },
      });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-7 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 border-b border-[#e5e1d7] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to="/admin/purchases"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5132] transition hover:text-[#0b3522]"
          >
            <ArrowLeft size={16} />
            Purchases
          </Link>
          <p className="mt-4 text-sm text-[#8b887e]">Inventory & Operations</p>
          <h1 className="font-display text-3xl text-[#0b3522]">
            Record purchase
          </h1>
          <p className="mt-1 text-sm text-[#77746b]">
            Record bulk attar purchases. Landed cost and raw-material valuation
            are calculated on the server.
          </p>
        </div>
      </div>

      {loadingError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 shrink-0" size={19} />
            <div>
              <p className="font-medium">Purchase options could not load</p>
              <p className="mt-1">{loadingError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-3 font-medium underline"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={submit}
          className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]"
        >
          <div className="space-y-6">
            {error && (
              <div
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                {error}
              </div>
            )}

            <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
              <h2 className="font-display text-xl text-[#0b3522]">
                Purchase details
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <label>
                  <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                    Supplier
                  </span>
                  <select
                    required
                    value={supplierId}
                    onChange={(event) => setSupplierId(event.target.value)}
                    disabled={loadingOptions || submitting}
                    className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                  >
                    <option value="">
                      {loadingOptions
                        ? "Loading suppliers…"
                        : "Select supplier"}
                    </option>
                    {suppliers.map((supplier) => (
                      <option key={supplier._id} value={supplier._id}>
                        {supplier.name} · {supplier.phone}
                      </option>
                    ))}
                  </select>
                  {!loadingOptions && suppliers.length === 0 && (
                    <span className="mt-2 block text-xs text-amber-700">
                      Create an active supplier before recording a purchase.
                    </span>
                  )}
                </label>

                <label>
                  <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                    Purchase date
                  </span>
                  <input
                    required
                    type="date"
                    value={purchaseDate}
                    onChange={(event) => setPurchaseDate(event.target.value)}
                    disabled={submitting}
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                  />
                </label>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
              <div className="flex flex-col gap-3 border-b border-[#e5e1d7] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <div>
                  <h2 className="font-display text-xl text-[#0b3522]">
                    Raw materials
                  </h2>
                  <p className="mt-1 text-sm text-[#77746b]">
                    Quantities are recorded in grams.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setLines((current) => [...current, createLine()])
                  }
                  disabled={
                    loadingOptions || submitting || rawMaterials.length === 0
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#0F5132] px-4 py-2.5 text-sm font-medium text-[#0F5132] transition hover:bg-[#f0f6f2] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus size={16} />
                  Add item
                </button>
              </div>

              <div className="divide-y divide-[#eeeae1]">
                {lines.map((line, index) => {
                  const quantity = toFiniteNumber(line.quantityGrams);
                  const subtotal = lineTotals[index];
                  const allocation =
                    itemsTotal > 0
                      ? (subtotal / itemsTotal) * normalizedAdditionalCosts
                      : 0;
                  const landedCost =
                    Number.isFinite(quantity) && quantity > 0
                      ? (subtotal + allocation) / quantity
                      : 0;

                  return (
                    <div
                      key={line.id}
                      className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_9rem_9rem_auto] sm:items-end sm:px-7"
                    >
                      <label>
                        <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                          Raw material
                        </span>
                        <select
                          required
                          value={line.rawMaterialId}
                          onChange={(event) =>
                            updateLine(
                              line.id,
                              "rawMaterialId",
                              event.target.value,
                            )
                          }
                          disabled={loadingOptions || submitting}
                          className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                        >
                          <option value="">Select raw material</option>
                          {rawMaterials.map((material) => (
                            <option
                              key={material._id}
                              value={material._id}
                              disabled={
                                selectedMaterialIds.has(material._id) &&
                                material._id !== line.rawMaterialId
                              }
                            >
                              {material.name}
                              {material.sku ? ` (${material.sku})` : ""}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                          Quantity (g)
                        </span>
                        <input
                          required
                          min="0.001"
                          step="0.001"
                          inputMode="decimal"
                          type="number"
                          value={line.quantityGrams}
                          onChange={(event) =>
                            updateLine(
                              line.id,
                              "quantityGrams",
                              event.target.value,
                            )
                          }
                          disabled={submitting}
                          className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                        />
                      </label>

                      <label>
                        <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                          Cost / g
                        </span>
                        <input
                          required
                          min="0"
                          step="0.0001"
                          inputMode="decimal"
                          type="number"
                          value={line.costPerGram}
                          onChange={(event) =>
                            updateLine(
                              line.id,
                              "costPerGram",
                              event.target.value,
                            )
                          }
                          disabled={submitting}
                          className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                        />
                      </label>

                      <div className="flex items-center gap-3 sm:pb-0.5">
                        <div className="min-w-0 sm:hidden">
                          <p className="text-xs text-[#77746b]">
                            Estimated landed cost
                          </p>
                          <p className="mt-1 text-sm font-medium text-[#0b3522]">
                            {formatCurrency(landedCost)}/g
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeLine(line.id)}
                          disabled={lines.length === 1 || submitting}
                          className="rounded-lg border border-[#e5e1d7] p-3 text-[#77746b] transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-35"
                          aria-label="Remove purchase item"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className="sm:col-span-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#77746b]">
                        <span>
                          Item value:{" "}
                          <strong className="font-medium text-[#4e4a41]">
                            {formatCurrency(subtotal)}
                          </strong>
                        </span>
                        <span>
                          Additional-cost allocation:{" "}
                          <strong className="font-medium text-[#4e4a41]">
                            {formatCurrency(allocation)}
                          </strong>
                        </span>
                        <span>
                          Estimated landed cost:{" "}
                          <strong className="font-medium text-[#0F5132]">
                            {formatCurrency(landedCost)}/g
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
              <h2 className="font-display text-xl text-[#0b3522]">
                Payment and notes
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <label>
                  <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                    Additional costs
                  </span>
                  <input
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    type="number"
                    value={additionalCosts}
                    onChange={(event) => setAdditionalCosts(event.target.value)}
                    disabled={submitting}
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                  />
                  <span className="mt-2 block text-xs text-[#77746b]">
                    Allocated proportionally by item value.
                  </span>
                </label>

                <label>
                  <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                    Paid now
                  </span>
                  <input
                    min="0"
                    max={totalAmount || undefined}
                    step="0.01"
                    inputMode="decimal"
                    type="number"
                    value={paidAmount}
                    onChange={(event) => setPaidAmount(event.target.value)}
                    disabled={submitting}
                    className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                  />
                  <span className="mt-2 block text-xs text-[#77746b]">
                    Subsequent supplier payments are recorded separately.
                  </span>
                </label>
              </div>

              <label className="mt-5 block">
                <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#77746b]">
                  Notes
                </span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  disabled={submitting}
                  placeholder="Optional reference or purchase notes"
                  className="w-full resize-y rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132] disabled:bg-[#f7f6f2]"
                />
              </label>
            </section>
          </div>

          <aside className="h-fit rounded-xl border border-[#e5e1d7] bg-white p-5 xl:sticky xl:top-6">
            <div className="flex items-center gap-2 text-[#0F5132]">
              <Calculator size={18} />
              <h2 className="font-display text-xl text-[#0b3522]">
                Purchase summary
              </h2>
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4 text-[#77746b]">
                <dt>Items total</dt>
                <dd className="font-medium text-[#0b3522]">
                  {formatCurrency(itemsTotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 text-[#77746b]">
                <dt>Additional costs</dt>
                <dd className="font-medium text-[#0b3522]">
                  {formatCurrency(normalizedAdditionalCosts)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-[#e5e1d7] pt-3 text-base font-semibold text-[#0b3522]">
                <dt>Purchase total</dt>
                <dd>{formatCurrency(totalAmount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 text-[#77746b]">
                <dt>Outstanding</dt>
                <dd className="font-medium text-amber-700">
                  {formatCurrency(
                    Math.max(
                      0,
                      totalAmount -
                        (Number.isFinite(parsedPaidAmount)
                          ? parsedPaidAmount
                          : 0),
                    ),
                  )}
                </dd>
              </div>
            </dl>

            <button
              type="submit"
              disabled={
                submitting ||
                loadingOptions ||
                suppliers.length === 0 ||
                rawMaterials.length === 0
              }
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <LoaderCircle className="animate-spin" size={17} />
              ) : (
                <Save size={17} />
              )}
              {submitting ? "Recording purchase…" : "Record purchase"}
            </button>
            <p className="mt-3 text-center text-xs leading-relaxed text-[#77746b]">
              Stock and weighted-average cost are calculated by the server in
              one inventory transaction.
            </p>
          </aside>
        </form>
      )}
    </div>
  );
}

export default NewPurchase;
