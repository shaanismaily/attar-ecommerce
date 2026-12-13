export type PricedCartItem = {
  sellingPrice: number;
  quantity: number;
};

export type PosPaymentMethod = "CASH" | "UPI" | "CARD";

export const toPaise = (amount: number) => Math.round(amount * 100);

export const fromPaise = (amount: number) => amount / 100;

export const calculateLineTotalPaise = ({
  sellingPrice,
  quantity,
}: PricedCartItem) => toPaise(sellingPrice) * quantity;

export const calculateCartTotalPaise = (
  items: readonly PricedCartItem[]
) =>
  items.reduce(
    (totalPaise, item) => totalPaise + calculateLineTotalPaise(item),
    0
  );

export const parseAmount = (value: string) =>
  value.trim() === "" ? 0 : Number(value);

// Keep the same precision rule enforced by the sale API.
export const isValidMoneyAmount = (value: number) =>
  Number.isFinite(value) &&
  value >= 0 &&
  Math.round(value * 100) === value * 100;

export const calculateAmountReceived = (
  paymentMethod: PosPaymentMethod,
  totalPaise: number,
  cashAmountReceived: number
) =>
  paymentMethod === "CASH"
    ? cashAmountReceived
    : fromPaise(totalPaise);

export const calculateCashChange = (
  totalPaise: number,
  amountReceived: number
) => fromPaise(Math.max(0, toPaise(amountReceived) - totalPaise));
