import { Link } from "react-router-dom";
import { useState } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import AddressStep from "./AddressStep";
import ShippingMethod from "./ShippingMethod";
import PaymentMethod from "./PaymentMethod";
import Review from "./Review";
import type { Address } from "../../api/addresses";
import { createOrder, type Order, type PaymentMethod as PaymentMethodValue } from "../../api/order";
import type { Cart } from "../../api/cart";
import useCart from "../../hooks/useCart";
import type { RootState } from "../../store/store";
import { clearCheckoutIntent } from "../../store/checkoutSlice";

const STEPS = [
  { id: 1, label: "Address" },
  { id: 2, label: "Delivery" },
  { id: 3, label: "Payment" },
  { id: 4, label: "Review" },
];

type CheckoutItem = Pick<
  Cart["items"][number],
  "product" | "variant" | "quantity"
>;

const paymentLabels: Record<PaymentMethodValue, string> = {
  CASH_ON_DELIVERY: "Cash on Delivery",
  MANUAL_UPI: "Manual UPI verification",
};

const getErrorMessage = (error: unknown) => {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? error.message;
  }

  return "We could not place your order. Please try again.";
};

function Checkout() {
  const { cart, clearCart } = useCart();
  const dispatch = useDispatch();
  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodValue>("CASH_ON_DELIVERY");
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [selectedAddress, setSelectedAddress] = useState<Address | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  const intent = useSelector((state: RootState) => state.checkout.intent);

  const checkoutItems: CheckoutItem[] =
    intent?.type === "cart"
      ? cart.items
      : intent?.type === "buyNow"
        ? [
            {
              product: intent.product,
              variant: intent.variant,
              quantity: intent.quantity,
            },
          ]
        : [];

  const currentPriceEstimate = checkoutItems.reduce(
    (total, item) => total + item.variant.price * item.quantity,
    0,
  );

  const handlePlaceOrder = async () => {
    if (isSubmitting) return;

    if (!intent || !selectedAddressId || !selectedAddress) {
      setOrderError("Please choose a delivery address before placing your order.");
      setStep(1);
      return;
    }

    if (checkoutItems.length === 0) {
      setOrderError("Your checkout has no items. Please return to the shop.");
      return;
    }

    setIsSubmitting(true);
    setOrderError(null);

    try {
      const response = await createOrder({
        addressId: selectedAddressId,
        paymentMethod,
        items: checkoutItems.map((item) => ({
          productId: item.product._id,
          variantId: item.variant._id,
          quantity: item.quantity,
        })),
      });

      if (intent.type === "cart") {
        await clearCart();
      }

      setPlacedOrder(response.data.data);
      dispatch(clearCheckoutIntent());
    } catch (error) {
      setOrderError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (placedOrder) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F3] px-6 pt-32">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 grid h-20 w-20 place-items-center bg-[#0F5132] text-3xl text-white">
            ✓
          </div>
          <p className="section-label mb-4">Order placed</p>
          <h2
            className="mb-4 text-4xl font-bold text-[#222]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Thank you, {placedOrder.shippingAddressSnapshot?.firstName ?? "Customer"}
          </h2>
          <p className="mb-6 leading-relaxed text-[#666]">
            Your order is pending. Payment is not marked as received until it is
            collected or verified by SHAAN.
          </p>
          <div className="mb-8 border border-[#e5e1d7] bg-white p-5 text-left text-sm">
            <div className="flex justify-between py-1">
              <span className="text-[#777]">Order subtotal</span>
              <span>₹{placedOrder.subtotal.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#777]">Shipping</span>
              <span>₹{placedOrder.shippingCharge.toLocaleString("en-IN")}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-[#e5e1d7] pt-3 font-semibold text-[#0F5132]">
              <span>Server-confirmed total</span>
              <span>₹{placedOrder.totalAmount.toLocaleString("en-IN")}</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#777]">
              Payment method: {paymentLabels[placedOrder.paymentMethod]} · Status: {placedOrder.paymentStatus}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/" className="btn-primary inline-block">
              Continue Shopping
            </Link>
            <Link
              to="/dashboard/orders"
              className="btn-outline inline-block"
              style={{ color: "#0F5132", borderColor: "#0F5132" }}
            >
              View My Orders
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (checkoutItems.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F3] pt-32">
        <div className="text-center">
          <h2
            className="mb-4 text-3xl font-bold text-[#222]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Nothing to checkout
          </h2>
          <Link to="/shop" className="btn-primary inline-block">
            Browse Fragrances
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] pt-20">
      <div className="relative overflow-hidden bg-[#0a2e1c] py-12">
        <div className="arabic-pattern absolute inset-0 opacity-20" />
        <div className="relative mx-auto max-w-350 px-6 lg:px-10">
          <h1
            className="mb-6 text-4xl font-bold text-white"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Checkout
          </h1>
          <div className="flex items-center gap-0">
            {STEPS.map((currentStep, index) => (
              <div key={currentStep.id} className="flex items-center">
                <div
                  className={`flex items-center gap-2 ${
                    step >= currentStep.id ? "text-white" : "text-white/40"
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 items-center justify-center text-xs font-bold transition-colors ${
                      step > currentStep.id
                        ? "bg-[#C9A227] text-white"
                        : step === currentStep.id
                          ? "bg-white text-[#0F5132]"
                          : "border border-white/30 text-white/40"
                    }`}
                  >
                    {step > currentStep.id ? "✓" : currentStep.id}
                  </div>
                  <span className="hidden text-[0.7rem] uppercase tracking-[0.12em] sm:block">
                    {currentStep.label}
                  </span>
                </div>
                {index < STEPS.length - 1 && (
                  <div
                    className={`mx-3 h-px w-8 sm:w-16 ${
                      step > currentStep.id ? "bg-[#C9A227]" : "bg-white/20"
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-350 px-6 py-12 lg:px-10">
        <div className="flex flex-col gap-10 xl:gap-16 lg:flex-row">
          <div className="flex-1">
            {step === 1 && (
              <AddressStep
                setSelectedAddressId={setSelectedAddressId}
                selectedAddressId={selectedAddressId}
                setStep={setStep}
                setSelectedAddress={setSelectedAddress}
              />
            )}
            {step === 2 && <ShippingMethod setStep={setStep} />}
            {step === 3 && (
              <PaymentMethod
                setStep={setStep}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
              />
            )}
            {step === 4 && selectedAddress && (
              <Review
                setStep={setStep}
                paymentMethod={paymentMethod}
                handlePlaceOrder={handlePlaceOrder}
                estimatedSubtotal={currentPriceEstimate}
                items={checkoutItems}
                address={selectedAddress}
                isSubmitting={isSubmitting}
                error={orderError}
              />
            )}
          </div>

          <aside className="lg:w-80">
            <div className="sticky top-28 border border-[#e8e4d8] bg-white p-6">
              <h3
                className="mb-5 border-b border-[#e8e4d8] pb-4 font-bold text-[#222]"
                style={{ fontFamily: "var(--font-display)", fontSize: "1.1rem" }}
              >
                Your Order ({checkoutItems.length} {checkoutItems.length === 1 ? "item" : "items"})
              </h3>
              <div className="mb-5 space-y-3">
                {checkoutItems.map((item) => (
                  <div
                    key={`${item.product._id}-${item.variant._id}`}
                    className="flex items-center gap-3"
                  >
                    <div className="h-13 w-10 shrink-0 overflow-hidden bg-[#f5f2ec]">
                      {item.product.images[0] ? (
                        <img
                          src={item.product.images[0].url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#333]">
                        {item.product.name}
                      </p>
                      <p className="text-[0.65rem] text-[#888]">
                        {item.variant.volume} ml × {item.quantity}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#0F5132]">
                      ₹{(item.variant.price * item.quantity).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
              <div className="divider-gold mb-4" />
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#666]">Current price estimate</span>
                  <span>₹{currentPriceEstimate.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#666]">Shipping</span>
                  <span className="text-right text-xs text-[#777]">Set by SHAAN when placed</span>
                </div>
                <p className="text-xs leading-relaxed text-[#777]">
                  The server recalculates prices, stock, shipping, and the final
                  total before creating your order.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default Checkout;
