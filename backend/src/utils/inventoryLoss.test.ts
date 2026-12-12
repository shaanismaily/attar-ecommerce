import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateInventoryLossSnapshot,
  isClassifiedInventoryLoss,
  isInventoryLossReason,
} from "./inventoryLoss.js";

test("classifies only explicit outgoing inventory-loss reasons", () => {
  assert.equal(isClassifiedInventoryLoss("DAMAGE", "OUT"), true);
  assert.equal(isClassifiedInventoryLoss("WASTAGE", "OUT"), true);
  assert.equal(isClassifiedInventoryLoss("THEFT", "OUT"), true);
  assert.equal(isClassifiedInventoryLoss("OTHER_LOSS", "OUT"), true);

  assert.equal(isClassifiedInventoryLoss("OTHER", "OUT"), false);
  assert.equal(isClassifiedInventoryLoss("STOCKTAKE_CORRECTION", "OUT"), false);
  assert.equal(isClassifiedInventoryLoss("DAMAGE", "IN"), false);
  assert.equal(isInventoryLossReason("CUSTOMER_RETURN"), false);
});

test("captures a rounded immutable weighted-average cost loss snapshot", () => {
  assert.deepEqual(calculateInventoryLossSnapshot(15, 1), {
    unitCost: 15,
    lossValue: 15,
  });
  assert.deepEqual(calculateInventoryLossSnapshot(5, 2.8), {
    unitCost: 5,
    lossValue: 14,
  });
  assert.deepEqual(calculateInventoryLossSnapshot(4.56789, 2.8), {
    unitCost: 4.5679,
    lossValue: 12.79,
  });
});
