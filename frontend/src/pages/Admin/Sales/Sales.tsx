
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Eye,
  Plus,
  Receipt,
  Search,
  X,
} from "lucide-react";

import { getSales, type Sale } from "../../../api/sales";
import Pagination from "../../../components/Pagination";

type SalesFilters = {
  customerPhone: string;
  startDate: string;
  endDate: string;
};

const initialFilters: SalesFilters = {
  customerPhone: "",
  startDate: "",
  endDate: "",
};

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrency(amount: number) {
  return `₹${amount.toFixed(2)}`;
}

function Sales() {
  const navigate = useNavigate();

  const [sales, setSales] = useState<Sale[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalSales, setTotalSales] = useState(0);

  const [filters, setFilters] =
    useState<SalesFilters>(initialFilters);
  const [appliedFilters, setAppliedFilters] =
    useState<SalesFilters>(initialFilters);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchSales = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await getSales({
          page,
          limit: 20,
          ...(appliedFilters.customerPhone.trim() && {
            customerPhone: appliedFilters.customerPhone.trim(),
          }),
          ...(appliedFilters.startDate && {
            startDate: `${appliedFilters.startDate}T00:00:00.000`,
          }),
          ...(appliedFilters.endDate && {
            endDate: `${appliedFilters.endDate}T23:59:59.999`,
          }),
        });

        if (cancelled) return;

        const result = response.data.data;

        setSales(result.sales);
        setTotalPages(result.pagination.totalPages);
        setTotalSales(result.pagination.totalSales);
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load sales. Please try again."
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchSales();

    return () => {
      cancelled = true;
    };
  }, [page, appliedFilters]);

  const updateFilter = (
    field: keyof SalesFilters,
    value: string
  ) => {
    setFilters((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const applyFilters = () => {
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      setError("Start date cannot be later than end date.");
      return;
    }

    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const clearFilters = () => {
    setFilters(initialFilters);
    setAppliedFilters(initialFilters);
    setPage(1);
    setError("");
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0b3522]">
            POS Sales
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            View and manage your shop counter transactions.
          </p>
        </div>

        <button
          onClick={() => navigate("/admin/sales/new")}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Plus size={18} />
          New Sale
        </button>
      </div>

      {/* Summary */}
      <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-lg bg-[#f7f6f2] text-[#0F5132]">
            <Receipt size={21} />
          </div>

          <div>
            <p className="text-sm text-gray-500">
              Matching transactions
            </p>
            <p className="text-2xl font-semibold text-[#0b3522]">
              {totalSales}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Search size={18} className="text-[#0F5132]" />
          <h2 className="font-display text-lg font-semibold text-[#0b3522]">
            Filter transactions
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm text-gray-600">
              Customer phone
            </label>
            <input
              type="tel"
              value={filters.customerPhone}
              onChange={(event) =>
                updateFilter("customerPhone", event.target.value)
              }
              placeholder="Enter phone number"
              className="w-full rounded-lg border border-[#e5e1d7] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-600">
              Start date
            </label>
            <div className="relative">
              <CalendarDays
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="date"
                value={filters.startDate}
                max={filters.endDate || undefined}
                onChange={(event) =>
                  updateFilter("startDate", event.target.value)
                }
                className="w-full rounded-lg border border-[#e5e1d7] py-3 pl-10 pr-3 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-600">
              End date
            </label>
            <div className="relative">
              <CalendarDays
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="date"
                value={filters.endDate}
                min={filters.startDate || undefined}
                onChange={(event) =>
                  updateFilter("endDate", event.target.value)
                }
                className="w-full rounded-lg border border-[#e5e1d7] py-3 pl-10 pr-3 text-sm outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={applyFilters}
            className="flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#0b3522]"
          >
            <Search size={16} />
            Apply filters
          </button>

          <button
            onClick={clearFilters}
            className="flex items-center gap-2 rounded-lg border border-[#e5e1d7] px-5 py-2.5 text-sm text-gray-600 transition hover:border-[#0F5132] hover:text-[#0F5132]"
          >
            <X size={16} />
            Clear filters
          </button>
        </div>
      </section>

      {/* Sales table */}
      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="flex items-center justify-between border-b border-[#e5e1d7] px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-[#0b3522]">
            Transactions
          </h2>

          <span className="text-xs text-gray-500">
            {totalSales} total
          </span>
        </div>

        {error && (
          <div className="m-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Loading transactions...
          </div>
        ) : sales.length === 0 ? (
          <div className="p-12 text-center">
            <Receipt
              size={36}
              className="mx-auto mb-3 text-gray-300"
            />
            <p className="font-medium text-[#0b3522]">
              No sales found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Your recorded transactions will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-190 text-left text-sm">
                <thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">
                      Receipt
                    </th>
                    <th className="px-5 py-4 font-medium">
                      Date
                    </th>
                    <th className="px-5 py-4 font-medium">
                      Customer
                    </th>
                    <th className="px-5 py-4 font-medium">
                      Payment
                    </th>
                    <th className="px-5 py-4 text-right font-medium">
                      Total
                    </th>
                    <th className="px-5 py-4 text-right font-medium">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#e5e1d7]">
                  {sales.map((sale: Sale) => (
                    <tr
                      key={sale._id}
                      className="transition hover:bg-[#fdfcf9]"
                    >
                      <td className="px-5 py-4 font-medium text-[#0F5132]">
                        {sale.receiptNumber}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-gray-600">
                        {formatDate(sale.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-700">
                          {sale.customerName || "Walk-in customer"}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {sale.customerPhone || "No phone number"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md bg-[#f7f6f2] px-2.5 py-1 text-xs font-medium text-[#0b3522]">
                          {sale.paymentMethod}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right font-semibold text-[#0b3522]">
                        {formatCurrency(sale.totalAmount)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() =>
                            navigate(`/admin/sales/${sale._id}`)
                          }
                          title="View sale details"
                          aria-label={`View receipt ${sale.receiptNumber}`}
                          className="rounded-lg border border-[#e5e1d7] p-2 text-gray-500 transition hover:border-[#0F5132] hover:text-[#0F5132]"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="border-t border-[#e5e1d7] px-4 py-4">
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  setPage={setPage}
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default Sales;
