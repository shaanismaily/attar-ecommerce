import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Factory, Plus, Trash2, TriangleAlert } from "lucide-react";
import { createProductionBatch } from "../../../api/production";
import { getRawMaterials, type RawMaterial } from "../../../api/rawMaterials";
import { getVariants, type Variant } from "../../../api/variants";

type OutputForm = {
  variantId: string;
  bottleCount: string;
  packagingCostPerBottle: string;
};

const emptyOutput = (): OutputForm => ({
  variantId: "",
  bottleCount: "",
  packagingCostPerBottle: "0",
});

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(amount);

const getErrorMessage = (error: unknown) =>
  axios.isAxiosError(error)
    ? error.response?.data?.message || error.message || "Unable to save production batch."
    : error instanceof Error
      ? error.message
      : "Unable to save production batch.";

const productIdOf = (material: RawMaterial | undefined) =>
  !material ? "" : typeof material.product === "string" ? material.product : material.product._id;

function NewProduction() {
  const navigate = useNavigate();
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [rawMaterialId, setRawMaterialId] = useState("");
  const [outputs, setOutputs] = useState<OutputForm[]>([emptyOutput()]);
  const [productionDate, setProductionDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedMaterial = rawMaterials.find((material) => material._id === rawMaterialId);

  useEffect(() => {
    const loadMaterials = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await getRawMaterials();
        setRawMaterials(response.data.data.filter((material) => material.isActive));
      } catch (requestError) {
        setError(getErrorMessage(requestError));
      } finally {
        setLoading(false);
      }
    };
    void loadMaterials();
  }, []);

  useEffect(() => {
    const productId = productIdOf(selectedMaterial);
    if (!productId) {
      setVariants([]);
      return;
    }

    const loadVariants = async () => {
      try {
        setVariantsLoading(true);
        setError("");
        const response = await getVariants(productId);
        setVariants(response.data.data);
      } catch (requestError) {
        setVariants([]);
        setError(getErrorMessage(requestError));
      } finally {
        setVariantsLoading(false);
      }
    };
    void loadVariants();
  }, [selectedMaterial]);

  const preview = useMemo(() => {
    if (!selectedMaterial) {
      return { totalVolumeMl: 0, consumedGrams: 0, fragranceCost: 0, packagingCost: 0, productionCost: 0 };
    }

    return outputs.reduce(
      (totals, output) => {
        const variant = variants.find((item) => item._id === output.variantId);
        const bottleCount = Number(output.bottleCount);
        const packagingCostPerBottle = Number(output.packagingCostPerBottle);
        if (!variant || !Number.isInteger(bottleCount) || bottleCount < 1 || !Number.isFinite(packagingCostPerBottle) || packagingCostPerBottle < 0) return totals;

        const totalVolumeMl = variant.volume * bottleCount;
        const fragranceCost = totalVolumeMl * selectedMaterial.densityGramsPerMl * selectedMaterial.averageCostPerGram;
        const packagingCost = packagingCostPerBottle * bottleCount;
        return {
          totalVolumeMl: totals.totalVolumeMl + totalVolumeMl,
          consumedGrams: totals.consumedGrams + totalVolumeMl * selectedMaterial.densityGramsPerMl,
          fragranceCost: totals.fragranceCost + fragranceCost,
          packagingCost: totals.packagingCost + packagingCost,
          productionCost: totals.productionCost + fragranceCost + packagingCost,
        };
      },
      { totalVolumeMl: 0, consumedGrams: 0, fragranceCost: 0, packagingCost: 0, productionCost: 0 }
    );
  }, [outputs, selectedMaterial, variants]);

  const updateOutput = (index: number, field: keyof OutputForm, value: string) => {
    setOutputs((current) => current.map((output, outputIndex) => outputIndex === index ? { ...output, [field]: value } : output));
  };

  const handleMaterialChange = (value: string) => {
    setRawMaterialId(value);
    setOutputs([emptyOutput()]);
    setSuccess("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedMaterial) {
      setError("Select a raw material before recording production.");
      return;
    }
    if (!Number.isFinite(selectedMaterial.averageCostPerGram) || selectedMaterial.averageCostPerGram <= 0) {
      setError("This raw material has no valid cost valuation. Record valued opening inventory or a purchase first.");
      return;
    }
    if (outputs.length === 0) {
      setError("Add at least one finished-bottle output.");
      return;
    }

    const parsedOutputs = outputs.map((output) => ({
      variantId: output.variantId,
      bottleCount: Number(output.bottleCount),
      packagingCostPerBottle: Number(output.packagingCostPerBottle),
    }));
    const usedVariants = new Set<string>();
    for (const output of parsedOutputs) {
      if (!output.variantId || !Number.isInteger(output.bottleCount) || output.bottleCount < 1 || !Number.isFinite(output.packagingCostPerBottle) || output.packagingCostPerBottle < 0) {
        setError("Each output needs a variant, a whole bottle count, and a non-negative packaging cost.");
        return;
      }
      if (usedVariants.has(output.variantId)) {
        setError("Each bottle variant may appear only once in a production batch.");
        return;
      }
      usedVariants.add(output.variantId);
    }
    if (preview.consumedGrams > selectedMaterial.stockGrams) {
      setError(`Insufficient bulk stock. ${preview.consumedGrams.toFixed(3)} g is required; ${selectedMaterial.stockGrams.toFixed(3)} g is available.`);
      return;
    }

    try {
      setSubmitting(true);
      const response = await createProductionBatch({
        rawMaterialId: selectedMaterial._id,
        outputs: parsedOutputs,
        productionDate: productionDate || undefined,
        notes: notes.trim() || undefined,
      });
      const batch = response.data.data;
      setSuccess("Production batch saved. Finished-stock valuation has been updated.");
      navigate(`/admin/production/${batch._id}`, { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedVariantIds = new Set(outputs.map((output) => output.variantId).filter(Boolean));

  return (
    <div className="mx-auto max-w-5xl space-y-7 p-4 sm:p-6 lg:p-8">
      <div className="flex items-start gap-3">
        <Link to="/admin/production" className="mt-1 rounded-lg p-2 text-[#0F5132] transition hover:bg-[#e8efe9]" aria-label="Back to production history"><ArrowLeft size={20} /></Link>
        <div>
          <p className="text-sm text-[#8b887e]">Inventory &amp; Operations</p>
          <h1 className="font-display text-3xl text-[#0b3522]">New production batch</h1>
          <p className="mt-1 text-sm text-[#77746b]">Bottle a valued raw material into finished stock. Quantities and costs are calculated server-side.</p>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {success && <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>}

      {loading ? <div className="rounded-xl border border-[#e5e1d7] bg-white p-10 text-center text-sm text-[#77746b]">Loading raw materials…</div> : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2"><Factory size={20} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Material and date</h2></div>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <label>
                <span className="mb-2 block text-sm font-medium text-[#555248]">Raw material *</span>
                <select required value={rawMaterialId} onChange={(event) => handleMaterialChange(event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]">
                  <option value="">Select a valued raw material</option>
                  {rawMaterials.map((material) => <option key={material._id} value={material._id}>{material.name} · {material.stockGrams.toFixed(3)} g available</option>)}
                </select>
              </label>
              <label>
                <span className="mb-2 block text-sm font-medium text-[#555248]">Production date *</span>
                <input required type="date" value={productionDate} onChange={(event) => setProductionDate(event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" />
              </label>
            </div>
            {selectedMaterial && <div className="mt-5 grid gap-3 rounded-lg bg-[#f7f6f2] p-4 text-sm sm:grid-cols-3"><p><span className="text-[#77746b]">Density</span><br /><strong className="text-[#0b3522]">{selectedMaterial.densityGramsPerMl.toFixed(4)} g/ml</strong></p><p><span className="text-[#77746b]">Bulk average cost</span><br /><strong className="text-[#0b3522]">{formatCurrency(selectedMaterial.averageCostPerGram)}/g</strong></p><p><span className="text-[#77746b]">Available bulk stock</span><br /><strong className="text-[#0b3522]">{selectedMaterial.stockGrams.toFixed(3)} g</strong></p></div>}
          </section>

          <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-xl text-[#0b3522]">Finished bottle outputs</h2><p className="mt-1 text-sm text-[#77746b]">Each variant must belong to the selected raw material&apos;s linked product.</p></div><button type="button" disabled={!selectedMaterial || variantsLoading} onClick={() => setOutputs((current) => [...current, emptyOutput()])} className="inline-flex items-center gap-2 rounded-lg border border-[#0F5132] px-3 py-2 text-sm font-medium text-[#0F5132] disabled:cursor-not-allowed disabled:opacity-40"><Plus size={16} /> Add output</button></div>
            {variantsLoading ? <p className="mt-5 text-sm text-[#77746b]">Loading compatible bottle variants…</p> : variants.length === 0 && selectedMaterial ? <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">This product has no bottle variants yet. Add 3 ml, 6 ml, or 12 ml variants before production.</div> : <div className="mt-5 space-y-4">{outputs.map((output, index) => <div key={index} className="grid gap-3 rounded-xl border border-[#e5e1d7] p-4 md:grid-cols-[1.7fr_1fr_1fr_auto]"><label><span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#77746b]">Variant</span><select required disabled={!selectedMaterial} value={output.variantId} onChange={(event) => updateOutput(index, "variantId", event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#0F5132]"><option value="">Select volume</option>{variants.map((variant) => <option key={variant._id} value={variant._id} disabled={selectedVariantIds.has(variant._id) && output.variantId !== variant._id}>{variant.volume} ml · list price {formatCurrency(variant.price)}</option>)}</select></label><label><span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#77746b]">Bottle count</span><input required min="1" step="1" inputMode="numeric" type="number" value={output.bottleCount} onChange={(event) => updateOutput(index, "bottleCount", event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" /></label><label><span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#77746b]">Packaging / bottle</span><input required min="0" step="0.01" inputMode="decimal" type="number" value={output.packagingCostPerBottle} onChange={(event) => updateOutput(index, "packagingCostPerBottle", event.target.value)} className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" /></label><button type="button" disabled={outputs.length === 1} onClick={() => setOutputs((current) => current.filter((_, outputIndex) => outputIndex !== index))} className="self-end rounded-lg p-3 text-red-500 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Remove output"><Trash2 size={18} /></button></div>)}</div>}
          </section>

          <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <h2 className="font-display text-xl text-[#0b3522]">Cost preview</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Finished volume</p><p className="mt-1 font-semibold text-[#0b3522]">{preview.totalVolumeMl.toFixed(2)} ml</p></div><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Bulk consumed</p><p className={`mt-1 font-semibold ${selectedMaterial && preview.consumedGrams > selectedMaterial.stockGrams ? "text-red-600" : "text-[#0b3522]"}`}>{preview.consumedGrams.toFixed(3)} g</p></div><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Fragrance cost</p><p className="mt-1 font-semibold text-[#0b3522]">{formatCurrency(preview.fragranceCost)}</p></div><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Packaging cost</p><p className="mt-1 font-semibold text-[#0b3522]">{formatCurrency(preview.packagingCost)}</p></div><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Total production cost</p><p className="mt-1 font-semibold text-[#0b3522]">{formatCurrency(preview.productionCost)}</p></div></div>
            {selectedMaterial && preview.consumedGrams > selectedMaterial.stockGrams && <p className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><TriangleAlert size={17} /> The selected outputs require more bulk stock than is available.</p>}
          </section>

          <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7"><label><span className="mb-2 block text-sm font-medium text-[#555248]">Batch notes</span><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional bottling notes" className="w-full resize-none rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]" /></label></section>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Link to="/admin/production" className="rounded-lg border border-[#e5e1d7] px-5 py-3 text-center text-sm font-medium text-[#555248] transition hover:bg-[#f7f6f2]">Cancel</Link><button disabled={submitting || !selectedMaterial || variants.length === 0} className="rounded-lg bg-[#0F5132] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522] disabled:cursor-not-allowed disabled:opacity-50">{submitting ? "Recording batch…" : "Complete production batch"}</button></div>
        </form>
      )}
    </div>
  );
}

export default NewProduction;
