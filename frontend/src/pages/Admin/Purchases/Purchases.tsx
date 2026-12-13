
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import {
  getPurchases,
  type Purchase,
  type PurchasesQueryParams,
} from "../../../api/purchases";
import { getSuppliers, type Supplier } from "../../../api/suppliers";
import Pagination from "../../../components/Pagination";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const getErrorMessage = (error: unknown) => {
  const err = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };

  return err.response?.data?.message || err.message || "Something went wrong";
};

function Purchases() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPurchases, setTotalPurchases] = useState(0);
  const [totalValue, setTotalValue] = useState(0);
  const [supplierId, setSupplierId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const fetchPurchases = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params: PurchasesQueryParams = {
        page,
        limit: 10,
        ...(supplierId && { supplierId }),
        ...(startDate && { startDate }),
        ...(endDate && { endDate }),
      };

      const response = await getPurchases(params);
      const result = response.data.data;

      setPurchases(result.purchases);
      setTotalPages(Math.max(1, result.pagination.totalPages));
      setTotalPurchases(result.pagination.totalPurchases);

      // Current-page total. The backend does not return an all-pages aggregate.
      setTotalValue(
        result.purchases.reduce(
          (sum, purchase) => sum + purchase.totalAmount,
          0
        )
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, supplierId, startDate, endDate]);

  useEffect(() => {
    fetchPurchases();
  }, [fetchPurchases]);

  useEffect(() => {
    getSuppliers()
      .then((response) => setSuppliers(response.data.data))
      .catch(() => setSuppliers([]));
  }, []);

  const resetFilters = () => {
    setSupplierId("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const hasFilters = supplierId || startDate || endDate;

  const getSupplierName = (purchase: Purchase) =>
    typeof purchase.supplier === "string"
      ? "Supplier unavailable"
      : purchase.supplier?.name || "Unknown supplier";

  const statusStyles: Record<string, string> = {
    PAID: "bg-green-50 text-green-700",
    PARTIAL: "bg-amber-50 text-amber-700",
    UNPAID: "bg-red-50 text-red-700",
  };

  return (
    <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-[#8b887e]">Inventory & Operations</p>
          <h1 className="font-display font-display text-2xl font-semibold text-[#0b3522]">
            Purchases
          </h1>
          <p className="mt-1 text-sm text-[#77746b]">
            Track bulk fragrance purchases and supplier payments.
          </p>
        </div>

        <Link
          to="/admin/purchases/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Plus size={17} />
          New Purchase
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#77746b]">Total Purchases</p>
            <ShoppingBag size={19} className="text-[#0F5132]" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {totalPurchases}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#77746b]">Purchase Value</p>
            <Package size={19} className="text-[#0F5132]" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {formatCurrency(totalValue)}
          </p>
          <p className="mt-1 text-xs text-[#99958b]">
            Current page total
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#77746b]">Showing</p>
            <Wallet size={19} className="text-[#0F5132]" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {purchases.length}
          </p>
          <p className="mt-1 text-xs text-[#99958b]">
            Purchases on this page
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Search size={17} className="text-[#8b887e]" />
          <h2 className="font-medium text-[#0b3522]">Filter purchases</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={supplierId}
            onChange={(e) => {
              setSupplierId(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] px-3 py-3 text-sm outline-none focus:border-[#0F5132]"
          >
            <option value="">All suppliers</option>
            {suppliers.map((supplier) => (
              <option key={supplier._id} value={supplier._id}>
                {supplier.name}
              </option>
            ))}
          </select>

          <label className="relative">
            <CalendarDays
              size={16}
              className="absolute left-3 top-3.5 text-[#99958b]"
            />
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] py-3 pl-9 pr-3 text-sm outline-none focus:border-[#0F5132]"
            />
          </label>

          <label className="relative">
            <CalendarDays
              size={16}
              className="absolute left-3 top-3.5 text-[#99958b]"
            />
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#e5e1d7] bg-[#f7f6f2] py-3 pl-9 pr-3 text-sm outline-none focus:border-[#0F5132]"
            />
          </label>

          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasFilters}
            className="rounded-lg border border-[#e5e1d7] px-4 py-3 text-sm font-medium text-[#555248] transition hover:bg-[#f7f6f2] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear filters
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="border-b border-[#e5e1d7] px-5 py-4">
          <h2 className="font-medium text-[#0b3522]">Purchase history</h2>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-[#77746b]">
            Loading purchases...
          </div>
        ) : error ? (
          <div className="p-12 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button
              onClick={fetchPurchases}
              className="mt-3 text-sm font-medium text-[#0F5132] underline"
            >
              Try again
            </button>
          </div>
        ) : purchases.length === 0 ? (
          <div className="p-12 text-center">
            <Package size={30} className="mx-auto text-[#b5b0a4]" />
            <p className="mt-3 font-medium text-[#0b3522]">
              No purchases found
            </p>
            <p className="mt-1 text-sm text-[#77746b]">
              Your recorded bulk purchases will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]">
                  <tr>
                    <th className="px-5 py-4 font-medium">Purchase</th>
                    <th className="px-5 py-4 font-medium">Supplier</th>
                    <th className="px-5 py-4 font-medium">Date</th>
                    <th className="px-5 py-4 font-medium">Items</th>
                    <th className="px-5 py-4 font-medium">Total</th>
                    <th className="px-5 py-4 font-medium">Paid</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#eeeae1]">
                  {purchases.map((purchase) => (
                    <tr
                      key={purchase._id}
                      className="transition hover:bg-[#fbfaf7]"
                    >
                      <td className="px-5 py-4 font-medium text-[#0b3522]">
                        #{purchase._id.slice(-7).toUpperCase()}
                      </td>
                      <td className="px-5 py-4 text-[#555248]">
                        {getSupplierName(purchase)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-[#77746b]">
                        {formatDate(purchase.purchaseDate)}
                      </td>
                      <td className="px-5 py-4 text-[#555248]">
                        {purchase.items.length}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-[#0b3522]">
                        {formatCurrency(purchase.totalAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-[#555248]">
                        {formatCurrency(purchase.paidAmount)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            statusStyles[purchase.paymentStatus] ||
                            "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {purchase.paymentStatus}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <Link
                          to={`/admin/purchases/${purchase._id}`}
                          aria-label="View purchase"
                          className="inline-flex text-[#0F5132] hover:text-[#0b3522]"
                        >
                          <ChevronRight size={19} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-[#e5e1d7] px-5 py-4">
              <Pagination
                page={page}
                totalPages={totalPages}
                setPage={setPage}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default Purchases;
