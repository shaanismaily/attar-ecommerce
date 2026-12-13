import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  FileText,
  Package,
  ReceiptIndianRupee,
  Truck,
  UserRound,
} from "lucide-react";
import { getPurchaseById, type Purchase } from "../../../api/purchases";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const formatNumber = (value: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(value);

const getErrorMessage = (error: unknown) => {
  const value = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };

  return (
    value.response?.data?.message || value.message || "Something went wrong"
  );
};

const paymentStyles: Record<Purchase["paymentStatus"], string> = {
  PAID: "bg-green-50 text-green-700 ring-green-100",
  PARTIAL: "bg-amber-50 text-amber-700 ring-amber-100",
  UNPAID: "bg-red-50 text-red-700 ring-red-100",
};

type PurchaseLocationState = {
  success?: string;
};

function PurchaseDetails() {
  const { id } = useParams();
  const location = useLocation();
  const state = location.state as PurchaseLocationState | null;
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPurchase = useCallback(async () => {
    if (!id) {
      setError("Purchase ID is missing.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const response = await getPurchaseById(id);
      setPurchase(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchPurchase();
  }, [fetchPurchase]);

  const supplier =
    purchase && typeof purchase.supplier !== "string"
      ? purchase.supplier
      : null;
  const recordedBy =
    purchase && typeof purchase.purchasedBy !== "string"
      ? purchase.purchasedBy
      : null;
  const outstanding = purchase
    ? Math.max(0, purchase.totalAmount - purchase.paidAmount)
    : 0;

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
          <p className="mt-4 text-sm text-[#8b887e]">Purchase record</p>
          <h1 className="font-display text-3xl text-[#0b3522]">
            {purchase
              ? `#${purchase._id.slice(-7).toUpperCase()}`
              : "Purchase details"}
          </h1>
        </div>
        {purchase && (
          <span
            className={`inline-flex h-fit w-fit rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${paymentStyles[purchase.paymentStatus]}`}
          >
            {purchase.paymentStatus}
          </span>
        )}
      </div>

      {state?.success && !error && (
        <div
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
          role="status"
        >
          {state.success}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-12 text-center text-sm text-[#77746b]">
          Loading purchase details…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle size={26} className="mx-auto text-red-600" />
          <p className="mt-3 text-sm font-medium text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => void fetchPurchase()}
            className="mt-3 text-sm font-medium text-[#0F5132] underline"
          >
            Try again
          </button>
        </div>
      ) : purchase ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
              <div className="flex items-center gap-2 text-[#77746b]">
                <ReceiptIndianRupee size={17} /> Total amount
              </div>
              <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
                {formatCurrency(purchase.totalAmount)}
              </p>
            </div>
            <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
              <div className="flex items-center gap-2 text-[#77746b]">
                <ReceiptIndianRupee size={17} /> Paid at purchase
              </div>
              <p className="mt-3 text-2xl font-semibold text-[#0F5132]">
                {formatCurrency(purchase.paidAmount)}
              </p>
            </div>
            <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
              <div className="flex items-center gap-2 text-[#77746b]">
                <FileText size={17} /> Outstanding
              </div>
              <p className="mt-3 text-2xl font-semibold text-amber-700">
                {formatCurrency(outstanding)}
              </p>
            </div>
            <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
              <div className="flex items-center gap-2 text-[#77746b]">
                <Package size={17} /> Raw materials
              </div>
              <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
                {purchase.items.length}
              </p>
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
              <div className="border-b border-[#e5e1d7] p-5 sm:px-7">
                <h2 className="font-display text-xl text-[#0b3522]">
                  Purchase items
                </h2>
                <p className="mt-1 text-sm text-[#77746b]">
                  Landed cost includes this purchase’s allocated additional
                  costs.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-185 text-left text-sm">
                  <thead className="bg-[#f7f6f2] text-xs uppercase tracking-widest text-[#77746b]">
                    <tr>
                      <th className="px-5 py-4 font-medium sm:px-7">
                        Raw material
                      </th>
                      <th className="px-5 py-4 font-medium">Quantity</th>
                      <th className="px-5 py-4 font-medium">Cost / g</th>
                      <th className="px-5 py-4 font-medium">Additional cost</th>
                      <th className="px-5 py-4 font-medium">Landed cost / g</th>
                      <th className="px-5 py-4 text-right font-medium sm:px-7">
                        Value
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeeae1]">
                    {purchase.items.map((item, index) => {
                      const material =
                        typeof item.rawMaterial === "string"
                          ? null
                          : item.rawMaterial;
                      return (
                        <tr
                          key={`${typeof item.rawMaterial === "string" ? item.rawMaterial : item.rawMaterial._id}-${index}`}
                        >
                          <td className="px-5 py-4 sm:px-7">
                            <p className="font-medium text-[#0b3522]">
                              {item.materialName ||
                                material?.name ||
                                "Raw material"}
                            </p>
                            {material?.sku && (
                              <p className="mt-1 text-xs text-[#77746b]">
                                {material.sku}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-[#555248]">
                            {formatNumber(item.quantityGrams)} g
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-[#555248]">
                            {formatCurrency(item.costPerGram)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-[#555248]">
                            {formatCurrency(item.allocatedAdditionalCosts)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 font-medium text-[#0F5132]">
                            {formatCurrency(item.landedCostPerGram)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-right font-medium text-[#0b3522] sm:px-7">
                            {formatCurrency(item.subtotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end border-t border-[#e5e1d7] bg-[#fbfaf7] px-5 py-4 sm:px-7">
                <dl className="w-full max-w-xs space-y-2 text-sm">
                  <div className="flex justify-between text-[#77746b]">
                    <dt>Items</dt>
                    <dd>
                      {formatCurrency(
                        purchase.totalAmount - purchase.additionalCosts,
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#77746b]">
                    <dt>Additional costs</dt>
                    <dd>{formatCurrency(purchase.additionalCosts)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[#e5e1d7] pt-2 font-semibold text-[#0b3522]">
                    <dt>Total</dt>
                    <dd>{formatCurrency(purchase.totalAmount)}</dd>
                  </div>
                </dl>
              </div>
            </section>

            <aside className="space-y-5">
              <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
                <div className="flex items-center gap-2 text-[#0F5132]">
                  <Truck size={18} />
                  <h2 className="font-display text-lg text-[#0b3522]">
                    Supplier
                  </h2>
                </div>
                <p className="mt-4 font-medium text-[#0b3522]">
                  {supplier?.name || "Supplier unavailable"}
                </p>
                {supplier && (
                  <>
                    <p className="mt-1 text-sm text-[#77746b]">
                      {supplier.phone}
                    </p>
                    {supplier.email && (
                      <p className="mt-1 text-sm text-[#77746b]">
                        {supplier.email}
                      </p>
                    )}
                  </>
                )}
              </section>

              <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
                <div className="flex items-center gap-2 text-[#0F5132]">
                  <CalendarDays size={18} />
                  <h2 className="font-display text-lg text-[#0b3522]">
                    Record details
                  </h2>
                </div>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-[#77746b]">Purchase date</dt>
                    <dd className="mt-1 font-medium text-[#0b3522]">
                      {formatDate(purchase.purchaseDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#77746b]">Recorded</dt>
                    <dd className="mt-1 font-medium text-[#0b3522]">
                      {formatDate(purchase.createdAt)}
                    </dd>
                  </div>
                  {recordedBy && (
                    <div className="flex items-center gap-2 pt-1 text-[#555248]">
                      <UserRound size={15} />
                      {recordedBy.name || recordedBy.email}
                    </div>
                  )}
                </dl>
              </section>

              {purchase.notes && (
                <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
                  <h2 className="font-display text-lg text-[#0b3522]">Notes</h2>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#555248]">
                    {purchase.notes}
                  </p>
                </section>
              )}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}

export default PurchaseDetails;
