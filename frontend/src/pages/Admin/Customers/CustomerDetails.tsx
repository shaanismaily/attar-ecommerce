import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ShoppingBag,
  Wallet,
  Store,
  Globe,
  Phone,
  Mail,
  CalendarDays,
  UserRound,
  Package,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  getCustomerById,
  getCustomerTransactions,
  type CustomerProfile,
  type CustomerTransaction,
} from "../../../api/customers";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount || 0);

const formatDate = (date?: string | null) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getStatusStyle = (status: string) => {
  switch (status.toLowerCase()) {
    case "completed":
    case "delivered":
    case "paid":
      return "bg-green-100 text-green-800";

    case "pending":
    case "packed":
    case "shipped":
      return "bg-amber-100 text-amber-800";

    case "cancelled":
    case "failed":
    case "refunded":
      return "bg-red-100 text-red-700";

    default:
      return "bg-gray-100 text-gray-700";
  }
};

const getRequestErrorMessage = (error: unknown, fallback: string) => {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }

  return fallback;
};

const CustomerDetails = () => {
  const { customerId } = useParams();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [transactions, setTransactions] = useState<CustomerTransaction[]>([]);

  const [loading, setLoading] = useState(true);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [error, setError] = useState("");
  const [transactionError, setTransactionError] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalTransactions, setTotalTransactions] = useState(0);

  useEffect(() => {
    if (!customerId) {
      setError("Customer ID is missing.");
      setLoading(false);
      return;
    }

    let cancelled = false;

    const fetchProfile = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await getCustomerById(customerId);

        if (!cancelled) {
          setProfile(response.data.data);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(getRequestErrorMessage(err, "Unable to load customer profile."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProfile();

    return () => {
      cancelled = true;
    };
  }, [customerId]);

  useEffect(() => {
    if (!customerId) return;

    let cancelled = false;

    const fetchTransactions = async () => {
      try {
        setTransactionsLoading(true);
        setTransactionError("");

        const response = await getCustomerTransactions(customerId, {
          page,
          limit: 10,
        });

        if (!cancelled) {
          const result = response.data.data;

          setTransactions(result.transactions);
          setTotalPages(result.pagination.totalPages);
          setTotalTransactions(result.pagination.totalTransactions);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setTransactionError(
            getRequestErrorMessage(err, "Unable to load transaction history."),
          );
        }
      } finally {
        if (!cancelled) setTransactionsLoading(false);
      }
    };

    fetchTransactions();

    return () => {
      cancelled = true;
    };
  }, [customerId, page]);

  if (loading) {
    return (
      <div className="flex min-h-100 items-center justify-center">
        <RefreshCw className="h-7 w-7 animate-spin text-[#0F5132]" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <div className="flex items-center gap-2 text-red-700">
          <AlertCircle size={20} />
          <p>{error || "Customer not found."}</p>
        </div>

        <button
          onClick={() => navigate("/admin/customers")}
          className="mt-4 text-sm font-semibold text-[#0F5132] hover:underline"
        >
          Back to Customers
        </button>
      </div>
    );
  }

  const { customer, statistics, popularProducts } = profile;

  const onlineUser =
    customer.user && typeof customer.user !== "string" ? customer.user : null;

  const stats = [
    {
      label: "Lifetime Spent",
      value: formatCurrency(statistics.lifetimeSpent),
      icon: Wallet,
      description: "Total recorded spending",
    },
    {
      label: "Total Purchases",
      value: statistics.totalPurchaseCount,
      icon: ShoppingBag,
      description: "POS + online purchases",
    },
    {
      label: "POS Spending",
      value: formatCurrency(statistics.posSpent),
      icon: Store,
      description: `${statistics.posPurchaseCount} purchases`,
    },
    {
      label: "Online Spending",
      value: formatCurrency(statistics.onlineSpent),
      icon: Globe,
      description: `${statistics.onlinePurchaseCount} purchases`,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate("/admin/customers")}
          className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-[#0F5132]"
        >
          <ArrowLeft size={17} />
          Back to Customers
        </button>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-[#0b3522]">
                {customer.fullName}
              </h1>

              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  customer.isActive
                    ? "bg-green-100 text-green-800"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {customer.isActive ? "Active" : "Inactive"}
              </span>
            </div>

            <p className="mt-1 text-sm text-gray-500">
              Customer since {formatDate(customer.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {customer.channels.map((channel) => (
              <span
                key={channel}
                className="rounded-full border border-[#e5e1d7] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F5132]"
              >
                {channel}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.label}
              className="rounded-xl border border-[#e5e1d7] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-500">
                  {stat.label}
                </p>

                <div className="rounded-lg bg-[#edf4ef] p-2">
                  <Icon size={19} className="text-[#0F5132]" />
                </div>
              </div>

              <p className="mt-3 text-2xl font-bold text-[#0b3522]">
                {stat.value}
              </p>

              <p className="mt-1 text-xs text-gray-400">{stat.description}</p>
            </div>
          );
        })}
      </div>

      {/* Customer Information */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-5 text-lg font-bold text-[#0b3522]">
            Customer Information
          </h2>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="flex items-start gap-3">
              <UserRound className="mt-0.5 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-400">Full Name</p>
                <p className="mt-1 font-medium text-gray-800">
                  {customer.fullName}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-400">Phone</p>
                <p className="mt-1 font-medium text-gray-800">
                  {customer.phone || "Not provided"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-400">Email</p>
                <p className="mt-1 break-all font-medium text-gray-800">
                  {customer.email || "Not provided"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-400">Last Purchase</p>
                <p className="mt-1 font-medium text-gray-800">
                  {formatDate(statistics.lastPurchase)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 sm:col-span-2">
              <Globe className="mt-0.5 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-400">Online Account</p>
                <p className="mt-1 font-medium text-gray-800">
                  {onlineUser
                    ? `Registered — ${onlineUser.email}`
                    : "No linked online account"}
                </p>
              </div>
            </div>
          </div>

          {customer.notes && (
            <div className="mt-6 border-t border-[#e5e1d7] pt-5">
              <p className="text-xs text-gray-400">Customer Notes</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
                {customer.notes}
              </p>
            </div>
          )}
        </div>

        {/* Popular Products */}
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-2">
            <Package size={19} className="text-[#0F5132]" />
            <h2 className="text-lg font-bold text-[#0b3522]">
              Popular Products
            </h2>
          </div>

          {popularProducts.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              No product purchases recorded yet.
            </p>
          ) : (
            <div className="space-y-4">
              {popularProducts.map((product, index) => (
                <div
                  key={`${product.productName}-${index}`}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-800">
                      {index + 1}. {product.productName}
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      {product.quantity} units purchased
                    </p>
                  </div>

                  <p className="shrink-0 text-sm font-semibold text-[#0F5132]">
                    {formatCurrency(product.revenue)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transaction History */}
      <div className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-[#e5e1d7] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-[#0b3522]">
              Transaction History
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              {totalTransactions} recorded transactions
            </p>
          </div>
        </div>

        {transactionError && (
          <div className="m-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {transactionError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-212.5 text-left text-sm">
            <thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Reference</th>
                <th className="px-5 py-4 font-semibold">Type</th>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Items</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 font-semibold">Payment</th>
                <th className="px-5 py-4 text-right font-semibold">Amount</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#eeeae2]">
              {transactionsLoading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#0F5132]" />
                    <p className="mt-2 text-sm text-gray-400">
                      Loading transactions...
                    </p>
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-gray-400"
                  >
                    No transactions found for this customer.
                  </td>
                </tr>
              ) : (
                transactions.map((transaction) => (
                  <tr
                    key={transaction._id}
                    className="transition hover:bg-[#fafaf8]"
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-800">
                        {transaction.reference}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          transaction.transactionType === "POS"
                            ? "bg-[#edf4ef] text-[#0F5132]"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {transaction.transactionType}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                      {formatDate(transaction.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="max-w-55 space-y-1">
                        {transaction.items.slice(0, 2).map((item, index) => (
                          <p
                            key={`${item.productName}-${index}`}
                            className="truncate text-gray-700"
                          >
                            {item.productName} ({item.volume}ml) ×{" "}
                            {item.quantity}
                          </p>
                        ))}

                        {transaction.items.length > 2 && (
                          <p className="text-xs text-gray-400">
                            +{transaction.items.length - 2} more items
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(
                          transaction.status,
                        )}`}
                      >
                        {transaction.status}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="space-y-1">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(
                            transaction.paymentStatus,
                          )}`}
                        >
                          {transaction.paymentStatus}
                        </span>

                        {transaction.paymentMethod && (
                          <p className="text-xs text-gray-400">
                            {transaction.paymentMethod}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0b3522]">
                      {formatCurrency(transaction.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col justify-between gap-3 border-t border-[#e5e1d7] px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-sm text-gray-500">
            Page {page} of {Math.max(totalPages, 1)}
          </p>

          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1 || transactionsLoading}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-[#e5e1d7] p-2 text-gray-600 transition hover:bg-[#f7f6f2] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={18} />
            </button>

            <span className="px-2 text-sm font-medium text-gray-700">
              {page} / {Math.max(totalPages, 1)}
            </span>

            <button
              disabled={page >= totalPages || transactionsLoading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-[#e5e1d7] p-2 text-gray-600 transition hover:bg-[#f7f6f2] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerDetails;
