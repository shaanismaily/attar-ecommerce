import { useState } from "react";
import axios from "axios";
import { cancelOrder, type OrderStatus, type PaymentStatus } from "../../api/order";
import useOrder from "../../hooks/useOrder";

const statusColors: Record<OrderStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  packed: "bg-blue-50 text-blue-700",
  shipped: "bg-purple-50 text-purple-700",
  delivered: "bg-[#0F5132]/10 text-[#0F5132]",
  cancelled: "bg-red-50 text-red-600",
};

const paymentColors: Record<PaymentStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  paid: "bg-emerald-50 text-[#0F5132]",
  failed: "bg-red-50 text-red-600",
  refunded: "bg-slate-100 text-slate-600",
};

const getErrorMessage = (error: unknown) => {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? error.message;
  }

  return "Could not update the order. Please try again.";
};

function DashboardOrders() {
  const { orders, loading, error: loadError, refetch } = useOrder();
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);

  const cancelPendingOrder = async (orderId: string) => {
    if (!window.confirm("Cancel this order and restore its stock?")) return;

    setCancellingOrderId(orderId);
    setActionError(null);

    try {
      await cancelOrder(orderId);
      await refetch();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setCancellingOrderId(null);
    }
  };

  return (
    <div className="animate-fade-in">
      <h2
        className="mb-3 text-2xl font-bold text-[#222]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        My Orders
      </h2>
      <p className="mb-8 text-sm text-[#777]">
        Payment remains pending until collection or manual verification by SHAAN.
      </p>

      {(loadError || actionError) && (
        <p
          role="alert"
          className="mb-5 border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {actionError ?? loadError}
        </p>
      )}

      {loading ? (
        <div className="border border-[#e8e4d8] bg-white p-8 text-center text-sm text-[#888]">
          Loading orders…
        </div>
      ) : orders.length ? (
        <div className="space-y-4">
          {orders.map((order) => {
            const canCancel =
              (order.orderStatus === "pending" || order.orderStatus === "packed") &&
              order.paymentStatus !== "paid";

            return (
              <article
                key={order._id}
                className="overflow-hidden border border-[#e8e4d8] bg-white"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-[#f0ede4] px-6 py-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#222]">
                        Order #{order._id.slice(-6).toUpperCase()}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[0.62rem] font-medium capitalize ${statusColors[order.orderStatus]}`}
                      >
                        {order.orderStatus}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[0.62rem] font-medium capitalize ${paymentColors[order.paymentStatus]}`}
                      >
                        Payment {order.paymentStatus}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#888]">
                      {order.createdAt
                        ? new Date(order.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "Order date unavailable"}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p
                      className="font-bold text-[#0F5132]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      ₹{order.totalAmount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-[#888]">
                      {order.orderItems.reduce((total, item) => total + item.quantity, 0)} item(s)
                    </p>
                  </div>
                </div>
                <div className="space-y-3 px-6 py-4">
                  {order.orderItems.map((item) => (
                    <div key={`${order._id}-${typeof item.variant === "string" ? item.variant : item.variant._id}`} className="flex justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-[#333]">{item.productName}</p>
                        <p className="text-xs text-[#888]">
                          {item.volume} ml · Qty: {item.quantity}
                        </p>
                      </div>
                      <span className="font-semibold text-[#222]">
                        ₹{item.subtotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-4">
                  <p className="text-xs text-[#777]">
                    {order.paymentMethod === "MANUAL_UPI"
                      ? "Manual UPI verification selected"
                      : "Cash on Delivery selected"}
                  </p>
                  {canCancel && (
                    <button
                      type="button"
                      disabled={cancellingOrderId === order._id}
                      onClick={() => void cancelPendingOrder(order._id)}
                      className="btn-outline px-4 py-2 text-xs text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                      style={{ borderColor: "#fecaca" }}
                    >
                      {cancellingOrderId === order._id ? "Cancelling…" : "Cancel order"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="border border-[#e8e4d8] bg-white p-8 text-center">
          <p className="text-[#888]">You have not placed any orders yet.</p>
        </div>
      )}
    </div>
  );
}

export default DashboardOrders;
