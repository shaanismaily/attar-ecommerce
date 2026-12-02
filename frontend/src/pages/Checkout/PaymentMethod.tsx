import type { PaymentMethod as PaymentMethodValue } from "../../api/order";

type PaymentMethodProps = {
  setStep: React.Dispatch<React.SetStateAction<number>>;
  paymentMethod: PaymentMethodValue;
  setPaymentMethod: React.Dispatch<React.SetStateAction<PaymentMethodValue>>;
};

const paymentOptions: Array<{
  value: PaymentMethodValue;
  label: string;
  description: string;
  icon: string;
}> = [
  {
    value: "CASH_ON_DELIVERY",
    label: "Cash on Delivery",
    description: "Pay the delivery staff when your order arrives.",
    icon: "💵",
  },
  {
    value: "MANUAL_UPI",
    label: "Manual UPI verification",
    description:
      "Your order remains pending until SHAAN verifies the payment manually.",
    icon: "📱",
  },
];

function PaymentMethod({
  setStep,
  paymentMethod,
  setPaymentMethod,
}: PaymentMethodProps) {
  return (
    <div className="animate-fade-in">
      <h2
        className="mb-3 text-2xl font-bold text-[#222]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Payment Method
      </h2>
      <p className="mb-8 text-sm leading-relaxed text-[#777]">
        SHAAN does not collect card details here. Choosing a method places a
        pending order; staff confirm payment separately.
      </p>

      <div className="mb-8 space-y-4">
        {paymentOptions.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-start gap-4 border-2 bg-white p-5 transition-colors ${
              paymentMethod === option.value
                ? "border-[#0F5132]"
                : "border-[#e8e4d8] hover:border-[#C9A227]/50"
            }`}
          >
            <input
              type="radio"
              name="paymentMethod"
              value={option.value}
              checked={paymentMethod === option.value}
              onChange={() => setPaymentMethod(option.value)}
              className="mt-1 h-4 w-4 accent-[#0F5132]"
            />
            <span className="text-lg" aria-hidden="true">
              {option.icon}
            </span>
            <span>
              <span
                className="block text-sm font-medium text-[#222]"
                style={{ fontFamily: "var(--font-sans)" }}
              >
                {option.label}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-[#777]">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex justify-between">
        <button
          type="button"
          onClick={() => setStep(2)}
          className="btn-outline px-8"
          style={{ color: "#444", borderColor: "#d0ccc0" }}
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => setStep(4)}
          className="btn-primary px-12"
        >
          Review Order
        </button>
      </div>
    </div>
  );
}

export default PaymentMethod;
