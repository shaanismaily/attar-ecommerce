import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateAdditionalCosts,
  calculateWeightedAverageUnitCost,
} from "./inventoryValuation.js";

test("weighted-average cost combines existing and received inventory", () => {
  const averageCost = calculateWeightedAverageUnitCost({
    existingQuantity: 10,
    existingUnitCost: 20,
    incomingQuantity: 5,
    incomingUnitCost: 30,
  });

  assert.equal(averageCost, 23.3333);
});

test("weighted-average cost initializes zero-stock inventory", () => {
  const averageCost = calculateWeightedAverageUnitCost({
    existingQuantity: 0,
    existingUnitCost: 0,
    incomingQuantity: 8,
    incomingUnitCost: 17.1256,
  });

  assert.equal(averageCost, 17.1256);
});

test("weighted-average cost refuses to silently value existing stock at zero", () => {
  assert.throws(
    () =>
      calculateWeightedAverageUnitCost({
        existingQuantity: 3,
        existingUnitCost: 0,
        incomingQuantity: 1,
        incomingUnitCost: 20,
      }),
    /no valid cost valuation/
  );
});

test("additional costs allocate proportionally and preserve the exact total", () => {
  const allocations = allocateAdditionalCosts(
    [
      { subtotal: 100, quantity: 2 },
      { subtotal: 50, quantity: 1 },
      { subtotal: 25, quantity: 5 },
    ],
    10
  );

  assert.deepEqual(allocations, [5.71, 2.86, 1.43]);
  assert.equal(allocations.reduce((sum, value) => sum + value, 0), 10);
});

test("zero-value purchase lines fall back to quantity allocation", () => {
  assert.deepEqual(
    allocateAdditionalCosts(
      [
        { subtotal: 0, quantity: 1 },
        { subtotal: 0, quantity: 3 },
      ],
      1
    ),
    [0.25, 0.75]
  );
});
