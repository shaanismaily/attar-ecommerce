type ShippingMethodProps = {
  setStep: React.Dispatch<React.SetStateAction<number>>;
};

function ShippingMethod({ setStep }: ShippingMethodProps) {
  return (
    <div className="animate-fade-in">
      <h2
        className="mb-3 text-2xl font-bold text-[#222]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Delivery
      </h2>
      <p className="mb-8 text-sm leading-relaxed text-[#777]">
        SHAAN confirms delivery availability for your selected address and
        calculates the final shipping charge on the server when your order is
        placed.
      </p>

      <div className="border-2 border-[#0F5132] bg-white p-5">
        <div className="flex items-start gap-4">
          <span
            className="mt-1 grid h-5 w-5 place-items-center rounded-full border-2 border-[#0F5132]"
            aria-hidden="true"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[#0F5132]" />
          </span>
          <div>
            <p className="text-sm font-medium text-[#222]">Delivery confirmation</p>
            <p className="mt-1 text-xs text-[#777]">Timing and availability are confirmed for your address.</p>
            <p className="mt-3 text-xs leading-relaxed text-[#777]">
              Delivery pricing is not entered or trusted in the browser.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 flex justify-between">
        <button
          type="button"
          onClick={() => setStep(1)}
          className="btn-outline px-8"
          style={{ color: "#444", borderColor: "#d0ccc0" }}
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => setStep(3)}
          className="btn-primary px-12"
        >
          Continue to Payment
        </button>
      </div>
    </div>
  );
}

export default ShippingMethod;
