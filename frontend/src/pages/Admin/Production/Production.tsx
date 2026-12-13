import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  CalendarDays,
  ChevronRight,
  Factory,
  Filter,
  PackagePlus,
  Plus,
} from "lucide-react";
import {
  getProductionBatches,
  type ProductionBatch,
  type ProductionListParams,
} from "../../../api/production";
import { getRawMaterials, type RawMaterial } from "../../../api/rawMaterials";
import Pagination from "../../../components/Pagination";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const errorMessage = (error: unknown) =>
  axios.isAxiosError(error)
    ? error.response?.data?.message || error.message || "Unable to load production history."
    : error instanceof Error
      ? error.message
      : "Unable to load production history.";

const materialName = (batch: ProductionBatch) =>
  typeof batch.rawMaterial === "string"
    ? batch.materialName || "Raw material unavailable"
    : batch.rawMaterial.name || batch.materialName;

function Production() {
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBatches, setTotalBatches] = useState(0);
  const [rawMaterialId, setRawMaterialId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const fetchBatches = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params: ProductionListParams = {
        page,
        limit: 10,
        ...(rawMaterialId ? { rawMaterialId } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      };
      const response = await getProductionBatches(params);
      const result = response.data.data;
      setBatches(result.batches);
      setTotalPages(Math.max(1, result.pagination.totalPages));
      setTotalBatches(result.pagination.totalBatches);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [endDate, page, rawMaterialId, startDate]);

  useEffect(() => {
    void fetchBatches();
  }, [fetchBatches]);

  useEffect(() => {
    getRawMaterials()
      .then((response) => setRawMaterials(response.data.data.filter((item) => item.isActive)))
      .catch(() => setRawMaterials([]));
  }, []);

  const clearFilters = () => {
    setRawMaterialId("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const hasFilters = Boolean(rawMaterialId || startDate || endDate);

  return (
    <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-[#8b887e]">Inventory &amp; Operations</p>
          <h1 className="font-display font-display text-2xl font-semibold text-[#0b3522]">Production</h1>
          <p className="mt-1 text-sm text-[#77746b]">
            Convert valued bulk fragrance into finished bottles with an auditable cost record.
          </p>
        </div>
        <Link
          to="/admin/production/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Plus size={17} />
          New production batch
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center justify-between text-[#77746b]">
            <span className="text-sm">Recorded batches</span>
            <Factory size={19} className="text-[#0F5132]" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">{totalBatches}</p>
        </div>
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center justify-between text-[#77746b]">
            <span className="text-sm">Current page volume</span>
            <PackagePlus size={19} className="text-[#0F5132]" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {batches.reduce((sum, batch) => sum + batch.totalVolumeMl, 0).toLocaleString("en-IN")} ml
          </p>
        </div>
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center justify-between text-[#77746b]">
            <span className="text-sm">Current page cost</span>
            <Factory size={19} className="text-[#c9a227]" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {formatCurrency(batches.reduce((sum, batch) => sum + batch.totalProductionCost, 0))}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Filter size={17} className="text-[#0F5132]" />
          <h2 className="font-medium text-[#0b3522]">Filter production history</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={rawMaterialId}
            onChange={(event) => {
              setRawMaterialId(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
            aria-label="Filter by raw material"
          >
            <option value="">All raw materials</option>
            {rawMaterials.map((material) => (
              <option key={material._id} value={material._id}>{material.name}</option>
            ))}
          </select>
          <label className="relative">
            <span className="sr-only">Start date</span>
            <CalendarDays size={16} className="absolute left-3 top-3.5 text-[#99958b]" />
            <input
              type="date"
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] py-3 pl-9 pr-3 text-sm outline-none focus:border-[#0F5132]"
            />
          </label>
          <label className="relative">
            <span className="sr-only">End date</span>
            <CalendarDays size={16} className="absolute left-3 top-3.5 text-[#99958b]" />
            <input
              type="date"
              min={startDate || undefined}
              value={endDate}
              onChange={(event) => {
                setEndDate(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] py-3 pl-9 pr-3 text-sm outline-none focus:border-[#0F5132]"
            />
          </label>
          <button
            type="button"
            disabled={!hasFilters}
            onClick={clearFilters}
            className="rounded-lg border border-[#e5e1d7] px-4 py-3 text-sm font-medium text-[#555248] transition hover:bg-[#f7f6f2] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear filters
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="border-b border-[#e5e1d7] px-5 py-4">
          <h2 className="font-medium text-[#0b3522]">Batch history</h2>
        </div>
        {loading ? (
          <div className="p-12 text-center text-sm text-[#77746b]">Loading production history…</div>
        ) : error ? (
          <div className="p-12 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button type="button" onClick={() => void fetchBatches()} className="mt-3 text-sm font-medium text-[#0F5132] underline">Try again</button>
          </div>
        ) : batches.length === 0 ? (
          <div className="p-12 text-center">
            <Factory size={30} className="mx-auto text-[#b5b0a4]" />
            <p className="mt-3 font-medium text-[#0b3522]">No production batches found</p>
            <p className="mt-1 text-sm text-[#77746b]">Create a batch after purchasing and valuing a raw material.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]">
                  <tr>
                    <th className="px-5 py-4 font-medium">Batch</th>
                    <th className="px-5 py-4 font-medium">Material</th>
                    <th className="px-5 py-4 font-medium">Date</th>
                    <th className="px-5 py-4 font-medium">Output</th>
                    <th className="px-5 py-4 font-medium">Consumed</th>
                    <th className="px-5 py-4 font-medium">Production cost</th>
                    <th className="px-5 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeeae1]">
                  {batches.map((batch) => (
                    <tr key={batch._id} className="transition hover:bg-[#fbfaf7]">
                      <td className="px-5 py-4 font-medium text-[#0b3522]">#{batch._id.slice(-7).toUpperCase()}</td>
                      <td className="px-5 py-4 text-[#555248]">{materialName(batch)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-[#77746b]">{formatDate(batch.productionDate)}</td>
                      <td className="px-5 py-4 text-[#555248]">{batch.outputs.reduce((sum, output) => sum + output.bottleCount, 0)} bottles · {batch.totalVolumeMl.toLocaleString("en-IN")} ml</td>
                      <td className="whitespace-nowrap px-5 py-4 text-[#555248]">{batch.consumedGrams.toLocaleString("en-IN")} g</td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-[#0b3522]">{formatCurrency(batch.totalProductionCost)}</td>
                      <td className="px-5 py-4">
                        <Link to={`/admin/production/${batch._id}`} aria-label="View production batch" className="inline-flex text-[#0F5132] hover:text-[#0b3522]"><ChevronRight size={19} /></Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-[#e5e1d7] px-5 py-4"><Pagination page={page} totalPages={totalPages} setPage={setPage} /></div>
          </>
        )}
      </section>
    </div>
  );
}

export default Production;
