import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import {
  getAllOrders,
  updateOrderPaymentStatus,
  updateOrderStatus,
  type Order,
  type OrderPagination,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "../../api/order";

const nextStatus: Record<OrderStatus, OrderStatus | null> = {
  pending: "packed",
  packed: "shipped",
  shipped: "delivered",
  delivered: null,
  cancelled: null,
};

const statusStyle: Record<OrderStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  packed: "bg-blue-50 text-blue-700",
  shipped: "bg-purple-50 text-purple-700",
  delivered: "bg-emerald-50 text-[#0F5132]",
  cancelled: "bg-red-50 text-red-600",
};

const paymentStyle: Record<PaymentStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  paid: "bg-emerald-50 text-[#0F5132]",
  failed: "bg-red-50 text-red-600",
  refunded: "bg-slate-100 text-slate-600",
};

const paymentActions: Record<PaymentStatus, PaymentStatus[]> = {
  pending: ["paid", "failed"],
  paid: ["refunded"],
  failed: ["pending"],
  refunded: [],
};

const paymentMethodLabel: Record<PaymentMethod, string> = {
  CASH_ON_DELIVERY: "Cash on Delivery",
  MANUAL_UPI: "Manual UPI",
};

const initialPagination: OrderPagination = {
  currentPage: 1,
  totalPages: 1,
  totalOrders: 0,
  limit: 20,
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? error.message;
  }

  return fallback;
};

function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(initialPagination);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workingKey, setWorkingKey] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (requestedPage: number, requestedQuery: string, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);

      try {
        const response = await getAllOrders(
          {
            page: requestedPage,
            limit: 20,
            query: requestedQuery.trim(),
            sortType: "desc",
          },
          signal,
        );

        if (signal?.aborted) return;

        setOrders(response.data.data.orders);
        setPagination(response.data.data.pagination);
      } catch (loadError) {
        if (axios.isCancel(loadError) || signal?.aborted) return;
        setError(getErrorMessage(loadError, "Could not load orders."));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrders(page, query, controller.signal);
    return () => controller.abort();
  }, [loadOrders, page, query]);

  const advance = async (order: Order) => {
    const status = nextStatus[order.orderStatus];
    if (!status) return;

    setWorkingKey(`${order._id}:status`);
    setError(null);

    try {
      await updateOrderStatus(order._id, status);
      await loadOrders(page, query);
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Could not update order status."));
    } finally {
      setWorkingKey(null);
    }
  };

  const changePaymentStatus = async (order: Order, paymentStatus: PaymentStatus) => {
    setWorkingKey(`${order._id}:payment:${paymentStatus}`);
    setError(null);

    try {
      await updateOrderPaymentStatus(order._id, paymentStatus);
      await loadOrders(page, query);
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Could not update payment status."));
    } finally {
      setWorkingKey(null);
    }
  };

  return (
    <div className="mx-auto max-w-360 px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-label">Fulfilment</p>
          <h1
            className="mt-2 text-3xl text-[#173a28] sm:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Orders
          </h1>
          <p className="mt-2 text-sm text-[#777]">
            Fulfil orders and record payment state only after collection or verification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders(page, query)}
          className="btn-outline flex w-fit items-center gap-2 px-4 py-3"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-5 border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
        >
          {error}
        </p>
      )}

      <div className="border border-[#e5e1d7] bg-white">
        <div className="border-b border-[#eeeae1] p-4">
          <label className="relative block max-w-sm">
            <span className="sr-only">Search orders</span>
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#aaa]"
              size={17}
            />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search products, customer, status, or payment"
              className="input-luxury py-2.5 pl-10"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-250">
            <thead>
              <tr className="border-b border-[#f0ede6] text-left text-[0.62rem] font-medium uppercase tracking-[0.14em] text-[#999]">
                <th className="px-5 py-4">Order</th>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Items</th>
                <th className="px-5 py-4">Total</th>
                <th className="px-5 py-4">Payment</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-[#888]">
                    Loading orders…
                  </td>
                </tr>
              ) : orders.length ? (
                orders.map((order) => {
                  const next = nextStatus[order.orderStatus];
                  const availablePaymentActions = paymentActions[order.paymentStatus];
                  return (
                    <tr
                      key={order._id}
                      className="border-b border-[#f4f1eb] text-sm last:border-0 hover:bg-[#fcfbf8]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium">#{order._id.slice(-6).toUpperCase()}</p>
                        <p className="mt-1 text-xs text-[#999]">
                          {order.createdAt
                            ? new Date(order.createdAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-[#666]">
                        {order.shippingAddressSnapshot
                          ? `${order.shippingAddressSnapshot.firstName} ${order.shippingAddressSnapshot.lastName}`
                          : "Customer"}
                        <p className="mt-1 text-xs text-[#999]">
                          {order.shippingAddressSnapshot
                            ? `${order.shippingAddressSnapshot.city}, ${order.shippingAddressSnapshot.state}`
                            : ""}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-[#666]">
                        {order.orderItems.reduce((sum, item) => sum + item.quantity, 0)} item(s)
                        <p className="mt-1 max-w-40 truncate text-xs text-[#999]">
                          {order.orderItems.map((item) => item.productName).join(", ")}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#0F5132]">
                        ₹{order.totalAmount.toLocaleString("en-IN")}
                        <p className="mt-1 text-xs font-normal text-[#999]">
                          Shipping ₹{order.shippingCharge.toLocaleString("en-IN")}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-block px-2 py-1 text-xs capitalize ${paymentStyle[order.paymentStatus]}`}
                        >
                          {order.paymentStatus}
                        </span>
                        <p className="mt-1 text-xs text-[#777]">
                          {paymentMethodLabel[order.paymentMethod] ?? "Legacy method"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`px-2 py-1 text-xs capitalize ${statusStyle[order.orderStatus]}`}
                        >
                          {order.orderStatus}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          {next && (
                            <button
                              type="button"
                              disabled={workingKey !== null}
                              onClick={() => void advance(order)}
                              className="text-xs font-medium uppercase tracking-[0.09em] text-[#0F5132] hover:text-[#c9a227] disabled:opacity-40"
                            >
                              {workingKey === `${order._id}:status` ? "Saving…" : `Mark ${next}`}
                            </button>
                          )}
                          {availablePaymentActions.map((nextPaymentStatus) => (
                            <button
                              key={nextPaymentStatus}
                              type="button"
                              disabled={workingKey !== null}
                              onClick={() =>
                                void changePaymentStatus(order, nextPaymentStatus)
                              }
                              className="text-xs font-medium uppercase tracking-[0.09em] text-[#7a6010] hover:text-[#0F5132] disabled:opacity-40"
                            >
                              {workingKey === `${order._id}:payment:${nextPaymentStatus}`
                                ? "Saving…"
                                : `Mark ${nextPaymentStatus}`}
                            </button>
                          ))}
                          {!next && availablePaymentActions.length === 0 && (
                            <span className="text-xs text-[#999]">No actions</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-[#888]">
                    No orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#eeeae1] px-4 py-3 text-sm text-[#777]">
          <span>
            {pagination.totalOrders} {pagination.totalOrders === 1 ? "order" : "orders"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous page"
              disabled={loading || pagination.currentPage <= 1}
              onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}
              className="rounded border border-[#e5e1d7] p-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              Page {pagination.currentPage} of {pagination.totalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={loading || pagination.currentPage >= pagination.totalPages}
              onClick={() =>
                setPage((currentPage) => Math.min(pagination.totalPages, currentPage + 1))
              }
              className="rounded border border-[#e5e1d7] p-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Orders;
