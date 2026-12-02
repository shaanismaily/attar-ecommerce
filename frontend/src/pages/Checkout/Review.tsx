import type { Address } from "../../api/addresses";
import type { PaymentMethod } from "../../api/order";
import type { Cart } from "../../api/cart";

type ReviewItem = Pick<
  Cart["items"][number],
  "product" | "variant" | "quantity"
>;

type ReviewProps = {
  items: ReviewItem[];
  estimatedSubtotal: number;
  handlePlaceOrder: () => Promise<void>;
  paymentMethod: PaymentMethod;
  isSubmitting: boolean;
  error: string | null;
  setStep: React.Dispatch<React.SetStateAction<number>>;
  address: Address;
};

const paymentLabel: Record<PaymentMethod, string> = {
  CASH_ON_DELIVERY: "Cash on Delivery",
  MANUAL_UPI: "Manual UPI verification",
};

function Review({
  items,
  estimatedSubtotal,
  handlePlaceOrder,
  paymentMethod,
  isSubmitting,
  error,
  setStep,
  address,
}: ReviewProps) {
  return (
    <div className="animate-fade-in">
      <h2
        className="mb-3 text-2xl font-bold text-[#222]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Review Your Order
      </h2>
      <p className="mb-8 text-sm leading-relaxed text-[#777]">
        Product prices, availability, shipping, and the final total are checked
        again by SHAAN when you place the order.
      </p>

      {error && (
        <p
          role="alert"
          className="mb-6 border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <div className="mb-8 space-y-4">
        {items.map((item) => (
          <div
            key={`${item.product._id}-${item.variant._id}`}
            className="flex items-center gap-4 border border-[#e8e4d8] bg-white p-4"
          >
            <div className="h-20 w-16 shrink-0 overflow-hidden bg-[#f5f2ec]">
              {item.product.images[0] ? (
                <img
                  src={item.product.images[0].url}
                  alt={item.product.name}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="flex-1">
              <p
                className="text-sm font-semibold text-[#222]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {item.product.name}
              </p>
              <p className="mt-0.5 text-xs text-[#888]">
                Size: {item.variant.volume} ml · Qty: {item.quantity}
              </p>
            </div>
            <div
              className="font-bold text-[#0F5132]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              ₹{(item.variant.price * item.quantity).toLocaleString("en-IN")}
            </div>
          </div>
        ))}
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-2">
        <div className="border border-[#e8e4d8] bg-white p-5">
          <p className="section-label mb-3">Delivery To</p>
          <p className="text-sm font-medium text-[#333]">
            {address.firstName} {address.lastName}
          </p>
          <p className="text-sm text-[#666]">{address.street}</p>
          <p className="text-sm text-[#666]">
            {address.city}, {address.state} {address.zipCode}
          </p>
        </div>
        <div className="border border-[#e8e4d8] bg-white p-5">
          <p className="section-label mb-3">Payment</p>
          <p className="text-sm font-medium text-[#333]">
            {paymentLabel[paymentMethod]}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#777]">
            Payment status will remain pending until collection or staff
            verification.
          </p>
        </div>
      </div>

      <div className="mb-6 flex justify-between border-y border-[#e8e4d8] py-4 text-sm">
        <span className="text-[#666]">Current price estimate</span>
        <span className="font-medium text-[#222]">
          ₹{estimatedSubtotal.toLocaleString("en-IN")}
        </span>
      </div>

      <div className="flex justify-between gap-3">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => setStep(3)}
          className="btn-outline px-8 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ color: "#444", borderColor: "#d0ccc0" }}
        >
          Back
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handlePlaceOrder()}
          className="btn-gold px-8 disabled:cursor-not-allowed disabled:opacity-50 sm:px-12"
        >
          {isSubmitting ? "Placing order…" : "Place pending order"}
        </button>
      </div>
    </div>
  );
}

export default Review;
