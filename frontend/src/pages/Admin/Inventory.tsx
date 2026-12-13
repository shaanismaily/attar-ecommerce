import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import {
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  FlaskConical,
  Package,
  RefreshCw,
  TrendingDown,
  X,
} from "lucide-react";
import {
  getFinishedInventory,
  getFinishedStockMovements,
  getInventoryOverview,
  getRawMaterialInventory,
  getRawMaterialMovements,
  recordFinishedStockAdjustment,
  recordRawMaterialStockAdjustment,
  type FinishedInventoryItem,
  type FinishedStockMovement,
  type InventoryOverview,
  type RawMaterialInventoryItem,
  type RawMaterialMovement,
  type VariantAdjustmentReason,
} from "../../api/inventory";
import Pagination from "../../components/Pagination";

type Tab = "overview" | "finished" | "raw" | "movements";

type AdjustmentTarget =
  | {
      kind: "finished";
      id: string;
      label: string;
      currentStock: number;
      currentCost: number;
    }
  | {
      kind: "raw";
      id: string;
      label: string;
      currentStock: number;
      currentCost: number;
    };

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const errorMessage = (error: unknown) =>
  axios.isAxiosError(error)
    ? error.response?.data?.message || error.message || "Unable to load inventory."
    : error instanceof Error
      ? error.message
      : "Unable to load inventory.";

const productName = (product: string | { name: string }) =>
  typeof product === "string" ? "Product unavailable" : product.name;

const variantLabel = (item: FinishedInventoryItem) =>
  `${productName(item.product)} · ${item.volume} ml`;

const rawAdjustmentReasons: Array<Exclude<VariantAdjustmentReason, "CUSTOMER_RETURN">> = [
  "OPENING_INVENTORY",
  "STOCKTAKE_CORRECTION",
  "DAMAGE",
  "WASTAGE",
  "THEFT",
  "OTHER_LOSS",
  "OTHER",
];

const inventoryLossReasons: VariantAdjustmentReason[] = [
  "DAMAGE",
  "WASTAGE",
  "THEFT",
  "OTHER_LOSS",
];

const adjustmentLabels: Record<VariantAdjustmentReason, string> = {
  OPENING_INVENTORY: "Opening inventory",
  STOCKTAKE_CORRECTION: "Stocktake correction",
  DAMAGE: "Damage / write-off",
  WASTAGE: "Material wastage",
  THEFT: "Theft / shrinkage",
  OTHER_LOSS: "Other classified loss",
  CUSTOMER_RETURN: "Customer return",
  OTHER: "Other documented reason",
};

function Inventory() {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<InventoryOverview | null>(null);
  const [finished, setFinished] = useState<FinishedInventoryItem[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterialInventoryItem[]>([]);
  const [finishedMovements, setFinishedMovements] = useState<FinishedStockMovement[]>([]);
  const [rawMovements, setRawMovements] = useState<RawMaterialMovement[]>([]);
  const [finishedPage, setFinishedPage] = useState(1);
  const [rawPage, setRawPage] = useState(1);
  const [movementPage, setMovementPage] = useState(1);
  const [finishedPages, setFinishedPages] = useState(1);
  const [rawPages, setRawPages] = useState(1);
  const [movementPages, setMovementPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [target, setTarget] = useState<AdjustmentTarget | null>(null);
  const [direction, setDirection] = useState<"IN" | "OUT">("IN");
  const [reason, setReason] = useState<VariantAdjustmentReason>("STOCKTAKE_CORRECTION");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [note, setNote] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const fetchOverview = useCallback(async () => {
    const response = await getInventoryOverview();
    setOverview(response.data.data);
  }, []);

  const fetchFinished = useCallback(async () => {
    const response = await getFinishedInventory({
      page: finishedPage,
      limit: 10,
      ...(lowStockOnly ? { lowStockOnly: true } : {}),
    });
    setFinished(response.data.data.variants);
    setFinishedPages(Math.max(1, response.data.data.pagination.totalPages));
  }, [finishedPage, lowStockOnly]);

  const fetchRaw = useCallback(async () => {
    const response = await getRawMaterialInventory({
      page: rawPage,
      limit: 10,
      ...(lowStockOnly ? { lowStockOnly: true } : {}),
    });
    setRawMaterials(response.data.data.rawMaterials);
    setRawPages(Math.max(1, response.data.data.pagination.totalPages));
  }, [lowStockOnly, rawPage]);

  const fetchMovements = useCallback(async () => {
    const [finishedResponse, rawResponse] = await Promise.all([
      getFinishedStockMovements({ page: movementPage, limit: 10 }),
      getRawMaterialMovements({ page: movementPage, limit: 10 }),
    ]);
    setFinishedMovements(finishedResponse.data.data.movements);
    setRawMovements(rawResponse.data.data.movements);
    setMovementPages(
      Math.max(
        1,
        finishedResponse.data.data.pagination.totalPages,
        rawResponse.data.data.pagination.totalPages
      )
    );
  }, [movementPage]);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      await Promise.all([fetchOverview(), fetchFinished(), fetchRaw(), fetchMovements()]);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [fetchFinished, fetchMovements, fetchOverview, fetchRaw]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openAdjustment = (nextTarget: AdjustmentTarget) => {
    setTarget(nextTarget);
    setDirection("IN");
    setReason(nextTarget.currentStock === 0 ? "OPENING_INVENTORY" : "STOCKTAKE_CORRECTION");
    setQuantity("");
    setUnitCost(nextTarget.currentCost > 0 ? String(nextTarget.currentCost) : "");
    setNote("");
    setError("");
    setSuccess("");
  };

  const closeAdjustment = () => {
    if (!adjusting) setTarget(null);
  };

  const submitAdjustment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) return;

    const parsedQuantity = Number(quantity);
    const parsedUnitCost = Number(unitCost);
    const requiresCost = direction === "IN";
    const isWholeQuantity = target.kind === "finished";

    if (
      !Number.isFinite(parsedQuantity) ||
      parsedQuantity <= 0 ||
      (isWholeQuantity && !Number.isInteger(parsedQuantity))
    ) {
      setError(target.kind === "finished" ? "Quantity must be a positive whole number of bottles." : "Quantity in grams must be greater than zero.");
      return;
    }
    if (direction === "OUT" && parsedQuantity > target.currentStock) {
      setError("This adjustment would make stock negative.");
      return;
    }
    if (requiresCost && (!Number.isFinite(parsedUnitCost) || parsedUnitCost <= 0)) {
      setError(target.kind === "finished" ? "Incoming finished-stock adjustments require a positive unit cost." : "Incoming raw-material adjustments require a positive cost per gram.");
      return;
    }
    if (reason === "OPENING_INVENTORY" && (direction !== "IN" || target.currentStock !== 0)) {
      setError("Opening inventory is only valid for a zero-stock item and must increase stock.");
      return;
    }
    if (inventoryLossReasons.includes(reason) && direction !== "OUT") {
      setError("Damage, wastage, theft and other classified losses must decrease stock.");
      return;
    }

    try {
      setAdjusting(true);
      setError("");
      if (target.kind === "finished") {
        await recordFinishedStockAdjustment(target.id, {
          quantity: parsedQuantity,
          direction,
          ...(requiresCost ? { unitCost: parsedUnitCost } : {}),
          reason,
          ...(note.trim() ? { note: note.trim() } : {}),
        });
      } else {
        if (reason === "CUSTOMER_RETURN") {
          setError("Customer-return is not a valid raw-material adjustment reason.");
          return;
        }
        await recordRawMaterialStockAdjustment(target.id, {
          quantityGrams: parsedQuantity,
          direction,
          ...(requiresCost ? { unitCostPerGram: parsedUnitCost } : {}),
          reason,
          ...(note.trim() ? { note: note.trim() } : {}),
        });
      }
      setSuccess(`${target.label} was adjusted and an immutable movement record was created.`);
      setTarget(null);
      await refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setAdjusting(false);
    }
  };

  const lowStockLabel = useMemo(
    () => (lowStockOnly ? "Showing only low/out-of-stock inventory" : "Showing all inventory"),
    [lowStockOnly]
  );

  const tabClass = (value: Tab) =>
    `border-b-2 px-1 pb-3 text-sm font-medium transition ${
      tab === value
        ? "border-[#0F5132] text-[#0F5132]"
        : "border-transparent text-[#77746b] hover:border-[#d7d1c5] hover:text-[#0b3522]"
    }`;

  return (
    <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-[#8b887e]">Inventory &amp; Operations</p>
          <h1 className="font-display font-display text-2xl font-semibold text-[#0b3522]">Inventory</h1>
          <p className="mt-1 text-sm text-[#77746b]">Monitor valuation, stock health, movement history, and cost-aware adjustments.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#0F5132] px-4 py-3 text-sm font-medium text-[#0F5132] transition hover:bg-[#e8efe9] disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {success && <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>}

      <div className="overflow-x-auto border-b border-[#e5e1d7]"><div className="flex min-w-max gap-6"><button type="button" className={tabClass("overview")} onClick={() => setTab("overview")}>Overview</button><button type="button" className={tabClass("finished")} onClick={() => setTab("finished")}>Finished products</button><button type="button" className={tabClass("raw")} onClick={() => setTab("raw")}>Raw materials</button><button type="button" className={tabClass("movements")} onClick={() => setTab("movements")}>Movement history</button></div></div>

      {loading && !overview ? <div className="rounded-xl border border-[#e5e1d7] bg-white p-12 text-center text-sm text-[#77746b]">Loading inventory…</div> : (
        <>
          {tab === "overview" && <OverviewSection overview={overview} onViewFinished={() => setTab("finished")} onViewRaw={() => setTab("raw")} />}
          {tab === "finished" && <section className="space-y-4"><InventoryFilter lowStockOnly={lowStockOnly} setLowStockOnly={(value) => { setLowStockOnly(value); setFinishedPage(1); setRawPage(1); }} label={lowStockLabel} /><FinishedTable items={finished} onAdjust={openAdjustment} /><Pagination page={finishedPage} totalPages={finishedPages} setPage={setFinishedPage} /></section>}
          {tab === "raw" && <section className="space-y-4"><InventoryFilter lowStockOnly={lowStockOnly} setLowStockOnly={(value) => { setLowStockOnly(value); setFinishedPage(1); setRawPage(1); }} label={lowStockLabel} /><RawTable items={rawMaterials} onAdjust={openAdjustment} /><Pagination page={rawPage} totalPages={rawPages} setPage={setRawPage} /></section>}
          {tab === "movements" && <section className="space-y-6"><MovementTable title="Finished product movements" icon={<Package size={19} className="text-[#0F5132]" />} movements={finishedMovements} kind="finished" /><MovementTable title="Raw material movements" icon={<FlaskConical size={19} className="text-[#0F5132]" />} movements={rawMovements} kind="raw" /><Pagination page={movementPage} totalPages={movementPages} setPage={setMovementPage} /></section>}
        </>
      )}

      {target && <AdjustmentDialog target={target} direction={direction} setDirection={setDirection} reason={reason} setReason={setReason} quantity={quantity} setQuantity={setQuantity} unitCost={unitCost} setUnitCost={setUnitCost} note={note} setNote={setNote} adjusting={adjusting} onClose={closeAdjustment} onSubmit={submitAdjustment} />}
    </div>
  );
}

function OverviewSection({ overview, onViewFinished, onViewRaw }: { overview: InventoryOverview | null; onViewFinished: () => void; onViewRaw: () => void }) {
  if (!overview) return <div className="rounded-xl border border-[#e5e1d7] bg-white p-10 text-center text-sm text-[#77746b]">Inventory overview is not available yet.</div>;
  const incomplete = overview.dataQuality.variantsWithMissingCost + overview.dataQuality.rawMaterialsWithMissingCost;
  return <div className="space-y-6"><section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><MetricCard label="Total inventory valuation" value={formatCurrency(overview.valuation.total)} icon={<Boxes size={20} />} /><MetricCard label="Finished goods value" value={formatCurrency(overview.valuation.finishedProducts)} icon={<Package size={20} />} /><MetricCard label="Raw material value" value={formatCurrency(overview.valuation.rawMaterials)} icon={<FlaskConical size={20} />} /><MetricCard label="Low / out of stock" value={String(overview.counts.lowRawMaterials + overview.counts.outOfStockVariants)} icon={<TrendingDown size={20} />} /></section>{!overview.valuation.isComplete && <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle className="mt-0.5 shrink-0" size={18} /><div><p className="font-medium">Inventory valuation needs attention</p><p className="mt-1">{incomplete} stocked item{incomplete === 1 ? " has" : "s have"} a missing or invalid cost. Financial reports keep this data-quality issue visible instead of treating cost as zero.</p></div></div>}<div className="grid gap-6 lg:grid-cols-2"><AlertList title="Raw material low-stock alerts" icon={<FlaskConical size={19} className="text-[#0F5132]" />} empty="No raw materials are at or below their threshold." items={overview.lowStockAlerts.rawMaterials.map((item) => ({ id: item._id, label: item.name, detail: `${item.stockGrams.toFixed(3)} g in stock · threshold ${item.minimumStockGrams.toFixed(3)} g` }))} actionLabel="View raw materials" onAction={onViewRaw} /><AlertList title="Finished product out-of-stock alerts" icon={<Package size={19} className="text-[#0F5132]" />} empty="No available variants are out of stock." items={overview.lowStockAlerts.finishedVariants.map((item) => ({ id: item._id, label: `${typeof item.product === "string" ? "Product unavailable" : item.product?.name || "Product"} · ${item.volume} ml`, detail: "0 bottles in stock" }))} actionLabel="View finished products" onAction={onViewFinished} /></div></div>;
}

function MetricCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="rounded-xl border border-[#e5e1d7] bg-white p-5"><div className="flex items-center justify-between text-[#77746b]"><span className="text-sm">{label}</span><span className="text-[#0F5132]">{icon}</span></div><p className="mt-3 text-2xl font-semibold text-[#0b3522]">{value}</p></div>;
}

function AlertList({ title, icon, empty, items, actionLabel, onAction }: { title: string; icon: React.ReactNode; empty: string; items: Array<{ id: string; label: string; detail: string }>; actionLabel: string; onAction: () => void }) {
  return <section className="rounded-xl border border-[#e5e1d7] bg-white"><div className="flex items-center justify-between border-b border-[#e5e1d7] px-5 py-4"><div className="flex items-center gap-2">{icon}<h2 className="font-medium text-[#0b3522]">{title}</h2></div><button type="button" onClick={onAction} className="text-sm font-medium text-[#0F5132] hover:underline">{actionLabel}</button></div>{items.length === 0 ? <p className="p-5 text-sm text-[#77746b]">{empty}</p> : <ul className="divide-y divide-[#eeeae1]">{items.map((item) => <li key={item.id} className="px-5 py-4"><p className="font-medium text-[#0b3522]">{item.label}</p><p className="mt-1 text-sm text-[#77746b]">{item.detail}</p></li>)}</ul>}</section>;
}

function InventoryFilter({ lowStockOnly, setLowStockOnly, label }: { lowStockOnly: boolean; setLowStockOnly: (value: boolean) => void; label: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e1d7] bg-white p-4"><p className="text-sm text-[#77746b]">{label}</p><label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#0b3522]"><input type="checkbox" checked={lowStockOnly} onChange={(event) => setLowStockOnly(event.target.checked)} className="h-4 w-4 accent-[#0F5132]" /> Low stock only</label></div>;
}

function FinishedTable({ items, onAdjust }: { items: FinishedInventoryItem[]; onAdjust: (target: AdjustmentTarget) => void }) {
  return <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white"><div className="border-b border-[#e5e1d7] px-5 py-4"><h2 className="font-medium text-[#0b3522]">Finished product stock</h2></div>{items.length === 0 ? <EmptyState label="No finished variants match this filter." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]"><tr><th className="px-5 py-4 font-medium">Variant</th><th className="px-5 py-4 font-medium">On hand</th><th className="px-5 py-4 font-medium">Average cost</th><th className="px-5 py-4 font-medium">Stock value</th><th className="px-5 py-4 font-medium">Availability</th><th className="px-5 py-4" /></tr></thead><tbody className="divide-y divide-[#eeeae1]">{items.map((item) => <tr key={item._id}><td className="px-5 py-4 font-medium text-[#0b3522]">{variantLabel(item)}</td><td className="px-5 py-4 text-[#555248]">{item.stock} bottles</td><td className="px-5 py-4 text-[#555248]">{item.valuationComplete ? formatCurrency(item.averageCostPerUnit) : <span className="text-amber-700">Missing valuation</span>}</td><td className="px-5 py-4 font-medium text-[#0b3522]">{item.stockValue === null ? "—" : formatCurrency(item.stockValue)}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.isAvailable ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>{item.isAvailable ? "AVAILABLE" : "UNAVAILABLE"}</span></td><td className="px-5 py-4"><button type="button" onClick={() => onAdjust({ kind: "finished", id: item._id, label: variantLabel(item), currentStock: item.stock, currentCost: item.averageCostPerUnit })} className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F5132] px-3 py-2 text-xs font-medium text-[#0F5132] transition hover:bg-[#e8efe9]"><ArrowDownUp size={14} /> Adjust</button></td></tr>)}</tbody></table></div>}</section>;
}

function RawTable({ items, onAdjust }: { items: RawMaterialInventoryItem[]; onAdjust: (target: AdjustmentTarget) => void }) {
  return <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white"><div className="border-b border-[#e5e1d7] px-5 py-4"><h2 className="font-medium text-[#0b3522]">Raw material stock</h2></div>{items.length === 0 ? <EmptyState label="No raw materials match this filter." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]"><tr><th className="px-5 py-4 font-medium">Material</th><th className="px-5 py-4 font-medium">On hand</th><th className="px-5 py-4 font-medium">Threshold</th><th className="px-5 py-4 font-medium">Average cost</th><th className="px-5 py-4 font-medium">Stock value</th><th className="px-5 py-4" /></tr></thead><tbody className="divide-y divide-[#eeeae1]">{items.map((item) => { const low = item.minimumStockGrams > 0 && item.stockGrams <= item.minimumStockGrams; return <tr key={item._id}><td className="px-5 py-4"><p className="font-medium text-[#0b3522]">{item.name}</p><p className="mt-1 text-xs text-[#77746b]">{item.sku || "No SKU"} · {productName(item.product)}</p></td><td className={`px-5 py-4 ${low ? "font-medium text-amber-700" : "text-[#555248]"}`}>{item.stockGrams.toFixed(3)} g</td><td className="px-5 py-4 text-[#555248]">{item.minimumStockGrams.toFixed(3)} g</td><td className="px-5 py-4 text-[#555248]">{item.valuationComplete ? `${formatCurrency(item.averageCostPerGram)}/g` : <span className="text-amber-700">Missing valuation</span>}</td><td className="px-5 py-4 font-medium text-[#0b3522]">{item.stockValue === null ? "—" : formatCurrency(item.stockValue)}</td><td className="px-5 py-4"><button type="button" onClick={() => onAdjust({ kind: "raw", id: item._id, label: item.name, currentStock: item.stockGrams, currentCost: item.averageCostPerGram })} className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F5132] px-3 py-2 text-xs font-medium text-[#0F5132] transition hover:bg-[#e8efe9]"><ArrowDownUp size={14} /> Adjust</button></td></tr>; })}</tbody></table></div>}</section>;
}

function MovementTable({ title, icon, movements, kind }: { title: string; icon: React.ReactNode; movements: FinishedStockMovement[] | RawMaterialMovement[]; kind: "finished" | "raw" }) {
  const label = (movement: FinishedStockMovement | RawMaterialMovement) => {
    if (kind === "finished") { const item = movement as FinishedStockMovement; const product = typeof item.product === "string" ? "Product unavailable" : item.product.name; const variant = typeof item.variant === "string" ? "" : ` · ${item.variant.volume} ml`; return `${product}${variant}`; }
    const item = movement as RawMaterialMovement;
    return typeof item.rawMaterial === "string" ? "Raw material unavailable" : item.rawMaterial.name;
  };
  const quantity = (movement: FinishedStockMovement | RawMaterialMovement) => kind === "finished" ? `${(movement as FinishedStockMovement).quantity} bottles` : `${(movement as RawMaterialMovement).quantityGrams.toFixed(3)} g`;
  return <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white"><div className="flex items-center gap-2 border-b border-[#e5e1d7] px-5 py-4">{icon}<h2 className="font-medium text-[#0b3522]">{title}</h2></div>{movements.length === 0 ? <EmptyState label="No movement records on this page." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]"><tr><th className="px-5 py-4 font-medium">When</th><th className="px-5 py-4 font-medium">Item</th><th className="px-5 py-4 font-medium">Movement</th><th className="px-5 py-4 font-medium">Quantity</th><th className="px-5 py-4 font-medium">Balance</th><th className="px-5 py-4 font-medium">Reason</th></tr></thead><tbody className="divide-y divide-[#eeeae1]">{movements.map((movement) => { const isIn = movement.direction === "IN"; return <tr key={movement._id}><td className="whitespace-nowrap px-5 py-4 text-[#77746b]">{formatDateTime(movement.createdAt)}</td><td className="px-5 py-4 font-medium text-[#0b3522]">{label(movement)}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${isIn ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{isIn ? "IN" : "OUT"} · {movement.movementType.replaceAll("_", " ")}</span></td><td className="px-5 py-4 text-[#555248]">{quantity(movement)}</td><td className="px-5 py-4 text-[#555248]">{kind === "finished" ? `${(movement as FinishedStockMovement).stockBefore} → ${(movement as FinishedStockMovement).stockAfter}` : `${(movement as RawMaterialMovement).stockBefore.toFixed(3)} → ${(movement as RawMaterialMovement).stockAfter.toFixed(3)} g`}</td><td className="px-5 py-4 text-[#77746b]">{movement.adjustmentReason?.replaceAll("_", " ") || movement.note || "—"}</td></tr>; })}</tbody></table></div>}</section>;
}

function EmptyState({ label }: { label: string }) { return <div className="p-10 text-center text-sm text-[#77746b]">{label}</div>; }

function AdjustmentDialog({ target, direction, setDirection, reason, setReason, quantity, setQuantity, unitCost, setUnitCost, note, setNote, adjusting, onClose, onSubmit }: { target: AdjustmentTarget; direction: "IN" | "OUT"; setDirection: (value: "IN" | "OUT") => void; reason: VariantAdjustmentReason; setReason: (value: VariantAdjustmentReason) => void; quantity: string; setQuantity: (value: string) => void; unitCost: string; setUnitCost: (value: string) => void; note: string; setNote: (value: string) => void; adjusting: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const reasons = target.kind === "raw" ? rawAdjustmentReasons : (Object.keys(adjustmentLabels) as VariantAdjustmentReason[]);
  const requiresCost = direction === "IN";
  const quantityLabel = target.kind === "finished" ? "Quantity (bottles)" : "Quantity (grams)";
  const unitLabel = target.kind === "finished" ? "Unit cost" : "Cost per gram";
  return <div className="fixed inset-0 z-100 flex items-center justify-center bg-[#082f1c]/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div role="dialog" aria-modal="true" aria-labelledby="adjustment-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl"><div className="flex items-start justify-between border-b border-[#e5e1d7] p-5"><div><h2 id="adjustment-title" className="font-display text-xl text-[#0b3522]">Adjust inventory</h2><p className="mt-1 text-sm text-[#77746b]">{target.label} · currently {target.currentStock.toFixed(target.kind === "finished" ? 0 : 3)} {target.kind === "finished" ? "bottles" : "g"}</p></div><button type="button" onClick={onClose} disabled={adjusting} className="rounded-lg p-2 text-[#77746b] hover:bg-[#f7f6f2]" aria-label="Close adjustment dialog"><X size={20} /></button></div><form onSubmit={onSubmit} className="space-y-5 p-5"><div className="grid grid-cols-2 gap-3"><label className="rounded-lg border border-[#e5e1d7] p-3 text-sm"><input type="radio" name="direction" checked={direction === "IN"} onChange={() => setDirection("IN")} className="mr-2 accent-[#0F5132]" />Increase stock</label><label className="rounded-lg border border-[#e5e1d7] p-3 text-sm"><input type="radio" name="direction" checked={direction === "OUT"} onChange={() => { setDirection("OUT"); if (reason === "OPENING_INVENTORY") setReason("STOCKTAKE_CORRECTION"); }} className="mr-2 accent-[#0F5132]" />Decrease stock</label></div><label><span className="mb-2 block text-sm font-medium text-[#555248]">Reason *</span><select value={reason} onChange={(event) => setReason(event.target.value as VariantAdjustmentReason)} className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]">{reasons.map((value) => <option key={value} value={value}>{adjustmentLabels[value]}</option>)}</select></label><label><span className="mb-2 block text-sm font-medium text-[#555248]">{quantityLabel} *</span><input required min={target.kind === "finished" ? "1" : "0.001"} step={target.kind === "finished" ? "1" : "0.001"} type="number" inputMode={target.kind === "finished" ? "numeric" : "decimal"} value={quantity} onChange={(event) => setQuantity(event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" /></label>{requiresCost && <label><span className="mb-2 block text-sm font-medium text-[#555248]">{unitLabel} *</span><input required min="0.0001" step="0.0001" type="number" inputMode="decimal" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" /><p className="mt-1 text-xs text-[#77746b]">Incoming stock must include a real cost valuation. The server recalculates weighted-average cost.</p></label>}<label><span className="mb-2 block text-sm font-medium text-[#555248]">Note</span><textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional audit note" className="w-full resize-none rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" /></label><div className="rounded-lg bg-[#f7f6f2] p-3 text-xs leading-5 text-[#555248]">This creates an immutable movement record. It cannot be used to bypass inventory valuation or allow negative stock.</div><div className="flex flex-col-reverse gap-3 border-t border-[#e5e1d7] pt-5 sm:flex-row sm:justify-end"><button type="button" onClick={onClose} disabled={adjusting} className="rounded-lg border border-[#e5e1d7] px-5 py-3 text-sm font-medium text-[#555248]">Cancel</button><button disabled={adjusting} className="rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522] disabled:cursor-not-allowed disabled:opacity-50">{adjusting ? "Recording…" : "Record adjustment"}</button></div></form></div></div>;
}

export default Inventory;
