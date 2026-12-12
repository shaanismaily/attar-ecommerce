export const inventoryLossReasons = [
  "DAMAGE",
  "WASTAGE",
  "THEFT",
  "OTHER_LOSS",
] as const;

export type InventoryLossReason = (typeof inventoryLossReasons)[number];

export const isInventoryLossReason = (
  reason: unknown
): reason is InventoryLossReason =>
  typeof reason === "string" &&
  inventoryLossReasons.includes(reason as InventoryLossReason);

export const isClassifiedInventoryLoss = (
  reason: unknown,
  direction: unknown
) => direction === "OUT" && isInventoryLossReason(reason);

const roundCost = (value: number) => Number(value.toFixed(4));
const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const calculateInventoryLossSnapshot = (
  weightedAverageUnitCost: number,
  quantity: number
) => {
  if (
    !Number.isFinite(weightedAverageUnitCost) ||
    weightedAverageUnitCost <= 0 ||
    !Number.isFinite(quantity) ||
    quantity <= 0
  ) {
    throw new Error("Inventory loss snapshots require a positive quantity and unit cost");
  }

  const unitCost = roundCost(weightedAverageUnitCost);

  return {
    unitCost,
    lossValue: roundMoney(unitCost * quantity),
  };
};
