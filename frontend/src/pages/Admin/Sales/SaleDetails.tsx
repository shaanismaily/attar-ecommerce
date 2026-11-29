
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Printer,
  Receipt,
} from "lucide-react";

import {
  getSaleById,
  type Sale,
} from "../../../api/sales";

function formatCurrency(amount: number | null | undefined) {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return "—";
  }

  return `₹${amount.toFixed(2)}`;
}

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SaleDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchSale = async () => {
      if (!id) {
        setError("Invalid sale ID.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const response = await getSaleById(id);

        if (!cancelled) {
          setSale(response.data.data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to retrieve sale details."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchSale();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-gray-500">
        Loading sale details...
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="space-y-4 p-6">
        <button
          onClick={() => navigate("/admin/sales")}
          className="flex items-center gap-2 text-sm text-[#0F5132] hover:underline"
        >
          <ArrowLeft size={16} />
          Back to sales
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error || "Sale not found."}
        </div>
      </div>
    );
  }

  const soldBy =
    typeof sale.soldBy === "string"
      ? "Administrator"
      : sale.soldBy?.name || "Administrator";

  return (
    <div className="sale-details-page space-y-6 p-4 sm:p-6 lg:p-8">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }

          .print-area,
          .print-area * {
            visibility: visible;
          }

          .print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 20px;
          }

          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Page actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => navigate("/admin/sales")}
          className="flex items-center gap-2 text-sm text-gray-500 transition hover:text-[#0F5132]"
        >
          <ArrowLeft size={17} />
          Back to sales
        </button>

        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Printer size={17} />
          Print receipt
        </button>
      </div>

      {/* Receipt and sale details */}
      <div className="print-area mx-auto max-w-4xl space-y-6">
        {/* Receipt header */}
        <section className="rounded-xl border border-[#e5e1d7] bg-white p-6 sm:p-8">
          <div className="flex flex-col gap-5 border-b border-[#e5e1d7] pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center border border-[#c9a227] bg-[#0b3522] text-[#c9a227]">
                  <Receipt size={22} />
                </div>

                <div>
                  <h1 className="font-display text-2xl tracking-[0.15em] text-[#0b3522]">
                    SHAAN
                  </h1>
                  <p className="text-xs tracking-wide text-gray-500">
                    PERFUMES & ATTARS
                  </p>
                </div>
              </div>

              <p className="mt-5 text-sm text-gray-500">
                Sale receipt
              </p>
              <p className="mt-1 text-lg font-semibold text-[#0b3522]">
                {sale.receiptNumber}
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-xs uppercase tracking-wider text-gray-400">
                Transaction date
              </p>
              <p className="mt-1 text-sm font-medium text-gray-700">
                {formatDate(sale.createdAt)}
              </p>

              <p className="mt-4 text-xs uppercase tracking-wider text-gray-400">
                Payment method
              </p>
              <span className="mt-1 inline-block rounded-md bg-[#f7f6f2] px-3 py-1 text-sm font-medium text-[#0b3522]">
                {sale.paymentMethod}
              </span>
            </div>
          </div>

          {/* Customer details */}
          <div className="grid grid-cols-1 gap-5 border-b border-[#e5e1d7] py-6 sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-wider text-gray-400">
                Customer
              </p>
              <p className="mt-1 font-medium text-[#0b3522]">
                {sale.customerName || "Walk-in Customer"}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                {sale.customerPhone || "No phone number"}
              </p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wider text-gray-400">
                Sale recorded by
              </p>
              <p className="mt-1 font-medium text-[#0b3522]">
                {soldBy}
              </p>
            </div>
          </div>

          {/* Items */}
          <div className="py-6">
            <h2 className="mb-4 font-display text-lg font-semibold text-[#0b3522]">
              Purchased items
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full min-w-130 text-left text-sm">
                <thead className="border-b border-[#e5e1d7] bg-[#f7f6f2] text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-3 font-medium">
                      Product
                    </th>
                    <th className="px-3 py-3 text-center font-medium">
                      Qty
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      Unit price
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      Amount
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#e5e1d7]">
                  {sale.items.map((item, index) => (
                    <tr key={`${item.variant}-${index}`}>
                      <td className="px-3 py-4">
                        <p className="font-medium text-[#0b3522]">
                          {item.productName}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {item.volume} ml
                        </p>
                      </td>

                      <td className="px-3 py-4 text-center text-gray-600">
                        {item.quantity}
                      </td>

                      <td className="px-3 py-4 text-right text-gray-600">
                        {formatCurrency(item.sellingPrice)}
                      </td>

                      <td className="px-3 py-4 text-right font-medium text-[#0b3522]">
                        {formatCurrency(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Customer-facing totals */}
          <div className="ml-auto max-w-sm space-y-3 border-t border-[#e5e1d7] pt-5">
            <div className="flex justify-between text-sm text-gray-500">
              <span>Subtotal</span>
              <span>{formatCurrency(sale.subtotal)}</span>
            </div>

            <div className="flex justify-between border-t border-[#e5e1d7] pt-3">
              <span className="font-semibold text-[#0b3522]">
                Total amount
              </span>
              <span className="text-xl font-semibold text-[#0b3522]">
                {formatCurrency(sale.totalAmount)}
              </span>
            </div>

            <div className="flex justify-between text-sm text-gray-500">
              <span>Amount received</span>
              <span>{formatCurrency(sale.amountReceived)}</span>
            </div>

            {sale.changeReturned > 0 && (
              <div className="flex justify-between text-sm font-medium text-[#0F5132]">
                <span>Change returned</span>
                <span>
                  {formatCurrency(sale.changeReturned)}
                </span>
              </div>
            )}
          </div>

          {sale.notes && (
            <div className="mt-6 border-t border-[#e5e1d7] pt-5">
              <p className="text-xs uppercase tracking-wider text-gray-400">
                Notes
              </p>
              <p className="mt-2 text-sm text-gray-600">
                {sale.notes}
              </p>
            </div>
          )}

          <div className="mt-8 border-t border-[#e5e1d7] pt-5 text-center">
            <p className="font-display text-lg text-[#0b3522]">
              Thank you for choosing SHAAN.
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Experience the fragrance. Remember the impression.
            </p>
          </div>
        </section>

        {/* Internal financial breakdown */}
        <section className="no-print rounded-xl border border-[#e5e1d7] bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-[#0b3522]">
            Internal financial breakdown
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Cost and profit information is for administration only.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg bg-[#f7f6f2] p-4">
              <p className="text-xs text-gray-500">
                Revenue
              </p>
              <p className="mt-2 text-xl font-semibold text-[#0b3522]">
                {formatCurrency(sale.totalAmount)}
              </p>
            </div>

            <div className="rounded-lg bg-[#f7f6f2] p-4">
              <p className="text-xs text-gray-500">
                Cost of goods sold
              </p>
              <p className="mt-2 text-xl font-semibold text-gray-700">
                {formatCurrency(sale.totalCost)}
              </p>
            </div>

            <div className="rounded-lg bg-[#f7f6f2] p-4">
              <p className="text-xs text-gray-500">
                Gross profit
              </p>
              <p className="mt-2 text-xl font-semibold text-[#0F5132]">
                {formatCurrency(sale.grossProfit)}
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-120 text-left text-sm">
              <thead className="border-b border-[#e5e1d7] text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-3 font-medium">Product</th>
                  <th className="py-3 text-right font-medium">Unit cost</th>
                  <th className="py-3 text-right font-medium">Total cost</th>
                  <th className="py-3 text-right font-medium">Profit</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#e5e1d7]">
                {sale.items.map((item, index) => (
                  <tr key={`${item.variant}-${index}`}>
                    <td className="py-3 text-[#0b3522]">
                      {item.productName}
                      <span className="ml-1 text-xs text-gray-400">
                        ({item.volume} ml × {item.quantity})
                      </span>
                    </td>
                    <td className="py-3 text-right text-gray-600">
                      {formatCurrency(item.unitCost)}
                    </td>
                    <td className="py-3 text-right text-gray-600">
                      {formatCurrency(item.totalCost)}
                    </td>
                    <td className="py-3 text-right font-medium text-[#0F5132]">
                      {formatCurrency(item.grossProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export default SaleDetails;
