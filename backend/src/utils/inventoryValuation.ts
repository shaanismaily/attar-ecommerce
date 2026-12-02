export const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const roundCost = (value: number) => Number(value.toFixed(4));

export interface WeightedAverageCostInput {
  existingQuantity: number;
  existingUnitCost: number;
  incomingQuantity: number;
  incomingUnitCost: number;
}

/**
 * Calculates a weighted-average unit cost without silently valuing existing
 * stock at zero. Callers should persist the corresponding stock and cost in
 * the same database transaction.
 */
export const calculateWeightedAverageUnitCost = ({
  existingQuantity,
  existingUnitCost,
  incomingQuantity,
  incomingUnitCost,
}: WeightedAverageCostInput) => {
  if (
    !Number.isFinite(existingQuantity) ||
    existingQuantity < 0 ||
    !Number.isFinite(incomingQuantity) ||
    incomingQuantity <= 0 ||
    !Number.isFinite(incomingUnitCost) ||
    incomingUnitCost <= 0
  ) {
    throw new RangeError("Inventory quantities and incoming cost must be valid");
  }

  if (
    existingQuantity > 0 &&
    (!Number.isFinite(existingUnitCost) || existingUnitCost <= 0)
  ) {
    throw new RangeError("Existing inventory has no valid cost valuation");
  }

  const resultingQuantity = existingQuantity + incomingQuantity;
  const existingValue =
    existingQuantity === 0 ? 0 : existingQuantity * existingUnitCost;

  return roundCost(
    (existingValue + incomingQuantity * incomingUnitCost) / resultingQuantity
  );
};

export interface AdditionalCostAllocationItem {
  subtotal: number;
  quantity: number;
}

/**
 * Allocates additional purchase cost proportionally by line value. If every
 * line is zero-value, quantity is the deterministic fallback. The final line
 * receives the rounding remainder so allocations always equal the input cost.
 */
export const allocateAdditionalCosts = (
  items: AdditionalCostAllocationItem[],
  additionalCosts: number
) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new RangeError("At least one purchase item is required");
  }

  if (!Number.isFinite(additionalCosts) || additionalCosts < 0) {
    throw new RangeError("Additional costs must be a non-negative amount");
  }

  const itemsTotal = items.reduce((sum, item) => {
    if (
      !Number.isFinite(item.subtotal) ||
      item.subtotal < 0 ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0
    ) {
      throw new RangeError("Purchase item values are invalid");
    }

    return sum + item.subtotal;
  }, 0);
  const quantityTotal = items.reduce((sum, item) => sum + item.quantity, 0);
  let allocatedSoFar = 0;

  return items.map((item, index) => {
    if (index === items.length - 1) {
      return roundMoney(additionalCosts - allocatedSoFar);
    }

    const weight =
      itemsTotal > 0 ? item.subtotal / itemsTotal : item.quantity / quantityTotal;
    const allocation = roundMoney(additionalCosts * weight);
    allocatedSoFar = roundMoney(allocatedSoFar + allocation);
    return allocation;
  });
};
