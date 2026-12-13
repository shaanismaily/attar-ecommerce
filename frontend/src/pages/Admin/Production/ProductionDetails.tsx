import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Factory, Package, ReceiptText } from "lucide-react";
import { getProductionBatchById, type ProductionBatch, type ProductionOutput } from "../../../api/production";

const formatCurrency = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(amount);
const formatDate = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const errorMessage = (error: unknown) => axios.isAxiosError(error)
  ? error.response?.data?.message || error.message || "Unable to load this batch."
  : error instanceof Error ? error.message : "Unable to load this batch.";

const getMaterialName = (batch: ProductionBatch) => typeof batch.rawMaterial === "string" ? batch.materialName : batch.rawMaterial.name || batch.materialName;
const getVariantLabel = (output: ProductionOutput) => {
  if (typeof output.variant === "string") return `${output.volumeMl} ml`;
  const product = typeof output.variant.product === "string" ? undefined : output.variant.product?.name;
  return `${product ? `${product} · ` : ""}${output.variant.volume} ml`;
};

function ProductionDetails() {
  const { id } = useParams();
  const [batch, setBatch] = useState<ProductionBatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) {
      setError("A production batch identifier is required.");
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await getProductionBatchById(id);
        setBatch(response.data.data);
      } catch (requestError) {
        setError(errorMessage(requestError));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [id]);

  if (loading) return <div className="rounded-xl border border-[#e5e1d7] bg-white p-12 text-center text-sm text-[#77746b]">Loading production batch…</div>;
  if (error || !batch) return <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center"><p className="text-sm text-red-700">{error || "Production batch not found."}</p><Link to="/admin/production" className="mt-4 inline-block text-sm font-medium text-[#0F5132] underline">Return to production history</Link></div>;

  const producer = typeof batch.producedBy === "string" ? undefined : batch.producedBy?.fullName || batch.producedBy?.name || batch.producedBy?.email;
  const bottleCount = batch.outputs.reduce((sum, output) => sum + output.bottleCount, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex items-start gap-3"><Link to="/admin/production" className="mt-1 rounded-lg p-2 text-[#0F5132] transition hover:bg-[#e8efe9]" aria-label="Back to production history"><ArrowLeft size={20} /></Link><div><p className="text-sm text-[#8b887e]">Production batch</p><h1 className="font-display text-3xl text-[#0b3522]">#{batch._id.slice(-7).toUpperCase()}</h1><p className="mt-1 text-sm text-[#77746b]">Recorded {formatDate(batch.productionDate)}</p></div></div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-xl border border-[#e5e1d7] bg-white p-5"><Factory size={19} className="text-[#0F5132]" /><p className="mt-3 text-xs uppercase tracking-wide text-[#77746b]">Raw material</p><p className="mt-1 font-semibold text-[#0b3522]">{getMaterialName(batch)}</p></div><div className="rounded-xl border border-[#e5e1d7] bg-white p-5"><Package size={19} className="text-[#0F5132]" /><p className="mt-3 text-xs uppercase tracking-wide text-[#77746b]">Finished output</p><p className="mt-1 font-semibold text-[#0b3522]">{bottleCount} bottles · {batch.totalVolumeMl.toLocaleString("en-IN")} ml</p></div><div className="rounded-xl border border-[#e5e1d7] bg-white p-5"><ReceiptText size={19} className="text-[#0F5132]" /><p className="mt-3 text-xs uppercase tracking-wide text-[#77746b]">Bulk consumed</p><p className="mt-1 font-semibold text-[#0b3522]">{batch.consumedGrams.toLocaleString("en-IN")} g</p></div><div className="rounded-xl border border-[#e5e1d7] bg-white p-5"><ReceiptText size={19} className="text-[#c9a227]" /><p className="mt-3 text-xs uppercase tracking-wide text-[#77746b]">Total cost</p><p className="mt-1 font-semibold text-[#0b3522]">{formatCurrency(batch.totalProductionCost)}</p></div></section>

      <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7"><h2 className="font-display text-xl text-[#0b3522]">Cost basis</h2><dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-xs uppercase tracking-wide text-[#77746b]">Density snapshot</dt><dd className="mt-1 font-medium text-[#0b3522]">{batch.densityGramsPerMl.toFixed(4)} g/ml</dd></div><div><dt className="text-xs uppercase tracking-wide text-[#77746b]">Bulk cost snapshot</dt><dd className="mt-1 font-medium text-[#0b3522]">{formatCurrency(batch.averageCostPerGramSnapshot)}/g</dd></div><div><dt className="text-xs uppercase tracking-wide text-[#77746b]">Fragrance cost</dt><dd className="mt-1 font-medium text-[#0b3522]">{formatCurrency(batch.totalFragranceCost)}</dd></div><div><dt className="text-xs uppercase tracking-wide text-[#77746b]">Packaging cost</dt><dd className="mt-1 font-medium text-[#0b3522]">{formatCurrency(batch.totalPackagingCost)}</dd></div></dl>{producer && <p className="mt-5 border-t border-[#e5e1d7] pt-4 text-sm text-[#77746b]">Recorded by <span className="font-medium text-[#0b3522]">{producer}</span></p>}</section>

      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white"><div className="border-b border-[#e5e1d7] px-5 py-4"><h2 className="font-display text-xl text-[#0b3522]">Finished outputs</h2></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]"><tr><th className="px-5 py-4 font-medium">Variant</th><th className="px-5 py-4 font-medium">Bottles</th><th className="px-5 py-4 font-medium">Volume</th><th className="px-5 py-4 font-medium">Fragrance / bottle</th><th className="px-5 py-4 font-medium">Packaging / bottle</th><th className="px-5 py-4 font-medium">Production / bottle</th><th className="px-5 py-4 font-medium">Output cost</th></tr></thead><tbody className="divide-y divide-[#eeeae1]">{batch.outputs.map((output, index) => <tr key={`${typeof output.variant === "string" ? output.variant : output.variant._id}-${index}`}><td className="px-5 py-4 font-medium text-[#0b3522]">{getVariantLabel(output)}</td><td className="px-5 py-4 text-[#555248]">{output.bottleCount}</td><td className="px-5 py-4 text-[#555248]">{output.totalVolumeMl.toLocaleString("en-IN")} ml</td><td className="px-5 py-4 text-[#555248]">{formatCurrency(output.fragranceCostPerBottle)}</td><td className="px-5 py-4 text-[#555248]">{formatCurrency(output.packagingCostPerBottle)}</td><td className="px-5 py-4 font-medium text-[#0b3522]">{formatCurrency(output.totalCostPerBottle)}</td><td className="px-5 py-4 font-medium text-[#0b3522]">{formatCurrency(output.totalOutputCost)}</td></tr>)}</tbody></table></div></section>
      {batch.notes && <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7"><h2 className="font-display text-xl text-[#0b3522]">Notes</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#555248]">{batch.notes}</p></section>}
    </div>
  );
}

export default ProductionDetails;
