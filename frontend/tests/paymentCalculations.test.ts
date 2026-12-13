import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateAmountReceived,
  calculateCartTotalPaise,
  calculateCashChange,
  fromPaise,
  isValidMoneyAmount,
} from "../src/pages/Admin/Sales/paymentCalculations.ts";

test("calculates negotiated cart totals in paise", () => {
  const totalPaise = calculateCartTotalPaise([
    { sellingPrice: 0.1, quantity: 1 },
    { sellingPrice: 0.2, quantity: 1 },
    { sellingPrice: 99.99, quantity: 2 },
  ]);

  assert.equal(totalPaise, 20_028);
  assert.equal(fromPaise(totalPaise), 200.28);
});

test("uses the current negotiated total for UPI and card payments", () => {
  const initialTotalPaise = calculateCartTotalPaise([
    { sellingPrice: 125, quantity: 1 },
  ]);
  const updatedTotalPaise = calculateCartTotalPaise([
    { sellingPrice: 99.5, quantity: 2 },
    { sellingPrice: 10.25, quantity: 1 },
  ]);

  assert.equal(
    calculateAmountReceived("UPI", initialTotalPaise, 999),
    125
  );
  assert.equal(
    calculateAmountReceived("CARD", updatedTotalPaise, 999),
    209.25
  );
  assert.notEqual(updatedTotalPaise, initialTotalPaise);
});

test("keeps cash received manual and calculates rounded non-negative change", () => {
  const totalPaise = calculateCartTotalPaise([
    { sellingPrice: 29.99, quantity: 1 },
  ]);

  assert.equal(calculateAmountReceived("CASH", totalPaise, 50), 50);
  assert.equal(calculateCashChange(totalPaise, 50), 20.01);
  assert.equal(calculateCashChange(totalPaise, 20), 0);
});

test("matches the API money precision validation", () => {
  assert.equal(isValidMoneyAmount(10.01), true);
  assert.equal(isValidMoneyAmount(10.001), false);
  assert.equal(isValidMoneyAmount(Number.NaN), false);
});
