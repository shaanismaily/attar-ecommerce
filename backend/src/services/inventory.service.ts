
import mongoose, { Types, type ClientSession } from "mongoose";
import { Variant } from "../models/variant.model.js";
import StockMovement from "../models/stockMovement.model.js";
import { RawMaterial } from "../models/rawMaterial.model.js";
import { RawMaterialMovement } from "../models/rawMaterialMovement.model.js";
import { ApiError } from "../utils/ApiError.js";
import { calculateWeightedAverageUnitCost } from "../utils/inventoryValuation.js";
import {
    calculateInventoryLossSnapshot,
    inventoryLossReasons,
    isClassifiedInventoryLoss,
    isInventoryLossReason,
} from "../utils/inventoryLoss.js";

type StockReferenceType =
    | "PURCHASE"
    | "PRODUCTION_BATCH"
    | "ORDER"
    | "SALE"
    | "MANUAL";

type StockMovementType =
    | "PURCHASE"
    | "PRODUCTION"
    | "POS_SALE"
    | "ONLINE_ORDER"
    | "ORDER_CANCELLATION"
    | "CUSTOMER_RETURN"
    | "DAMAGE"
    | "ADJUSTMENT";

interface MovementOptions {
    variantId: string;
    quantity: number;
    movementType: StockMovementType;
    direction: "IN" | "OUT";
    referenceType?: StockReferenceType;
    referenceId?: string;
    performedBy?: string;
    note?: string;
}

interface StockResult {
    variantId: Types.ObjectId;
    stockBefore: number;
    stockAfter: number;
    lossValue?: number;
}

const variantAdjustmentReasons = [
    "OPENING_INVENTORY",
    "STOCKTAKE_CORRECTION",
    "CUSTOMER_RETURN",
    "OTHER",
    ...inventoryLossReasons,
] as const;

const rawMaterialAdjustmentReasons = [
    "OPENING_INVENTORY",
    "STOCKTAKE_CORRECTION",
    "OTHER",
    ...inventoryLossReasons,
] as const;

type VariantAdjustmentReason = typeof variantAdjustmentReasons[number];
type RawMaterialAdjustmentReason =
    typeof rawMaterialAdjustmentReasons[number];

interface VariantAdjustmentInput {
    variantId: string;
    quantity: number;
    direction: "IN" | "OUT";
    unitCost?: number;
    reason: VariantAdjustmentReason;
    performedBy?: string;
    note?: string;
}

interface RawMaterialAdjustmentInput {
    rawMaterialId: string;
    quantityGrams: number;
    direction: "IN" | "OUT";
    unitCostPerGram?: number;
    reason: RawMaterialAdjustmentReason;
    performedBy?: string;
    note?: string;
}

const roundCost = (value: number) => Number(value.toFixed(4));
const roundStock = (value: number) => Number(value.toFixed(3));

const validateNote = (note: unknown) => {
    if (note === undefined) {
        return undefined;
    }

    if (typeof note !== "string" || note.trim().length > 1_000) {
        throw new ApiError(400, "Adjustment note must be 1,000 characters or fewer");
    }

    return note.trim() || undefined;
};

const validatePerformedBy = (performedBy: unknown) => {
    if (
        performedBy !== undefined &&
        (typeof performedBy !== "string" ||
            !Types.ObjectId.isValid(performedBy))
    ) {
        throw new ApiError(400, "Invalid user ID");
    }
};

const validateQuantity = (quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1) {
        throw new Error("Quantity must be a positive integer");
    }
};

const runInTransaction = async <T>(
    existingSession: ClientSession | undefined,
    operation: (session: ClientSession) => Promise<T>
): Promise<T> => {
    if (existingSession) {
        return operation(existingSession);
    }

    const session = await mongoose.startSession();

    try {
        let result!: T;

        await session.withTransaction(async () => {
            result = await operation(session);
        });

        return result;
    } finally {
        await session.endSession();
    }
};

const applyMovement = async (
    options: MovementOptions,
    existingSession?: ClientSession
): Promise<StockResult> => {
    const {
        variantId,
        quantity,
        movementType,
        direction,
        referenceType,
        referenceId,
        performedBy,
        note,
    } = options;

    validateQuantity(quantity);

    if (!Types.ObjectId.isValid(variantId)) {
        throw new Error("Invalid variant ID");
    }

    if (referenceId && !Types.ObjectId.isValid(referenceId)) {
        throw new Error("Invalid reference ID");
    }

    if (performedBy && !Types.ObjectId.isValid(performedBy)) {
        throw new Error("Invalid user ID");
    }

    return runInTransaction(existingSession, async (session) => {
        const variant = await Variant.findById(variantId).session(session);

        if (!variant) {
            throw new Error("Variant not found");
        }

        const isSale =
            movementType === "POS_SALE" ||
            movementType === "ONLINE_ORDER";

        if (isSale && !variant.isAvailable) {
            throw new Error("This variant is not available for sale");
        }

        const stockBefore = variant.stock;

        const stockAfter =
            direction === "IN"
                ? stockBefore + quantity
                : stockBefore - quantity;

        if (stockAfter < 0) {
            throw new Error("Insufficient stock");
        }

        const updateResult = await Variant.updateOne(
            {
                _id: variant._id,
                stock: stockBefore,
                ...(isSale ? { isAvailable: true } : {}),
            },
            {
                $inc: {
                    stock: direction === "IN" ? quantity : -quantity,
                },
            },
            { session }
        );

        if (updateResult.modifiedCount !== 1) {
            throw new Error("Stock changed concurrently. Please retry.");
        }

        await StockMovement.create(
            [
                {
                    product: variant.product,
                    variant: variant._id,
                    movementType,
                    direction,
                    quantity,
                    stockBefore,
                    stockAfter,
                    referenceType,
                    referenceId: referenceId
                        ? new Types.ObjectId(referenceId)
                        : undefined,
                    performedBy: performedBy
                        ? new Types.ObjectId(performedBy)
                        : undefined,
                    note,
                },
            ],
            { session }
        );

        return {
            variantId: variant._id,
            stockBefore,
            stockAfter,
        };
    });
};

const addStock = async (
    options: Omit<MovementOptions, "direction">,
    session?: ClientSession
) => {
    const allowedTypes: StockMovementType[] = [
        "PURCHASE",
        "PRODUCTION",
        "ORDER_CANCELLATION",
        "CUSTOMER_RETURN",
        "ADJUSTMENT",
    ];

    if (!allowedTypes.includes(options.movementType)) {
        throw new Error("Invalid stock-in movement type");
    }

    return applyMovement(
        { ...options, direction: "IN" },
        session
    );
};

const removeStock = async (
    options: Omit<MovementOptions, "direction">,
    session?: ClientSession
) => {
    const allowedTypes: StockMovementType[] = [
        "POS_SALE",
        "ONLINE_ORDER",
        "DAMAGE",
        "ADJUSTMENT",
    ];

    if (!allowedTypes.includes(options.movementType)) {
        throw new Error("Invalid stock-out movement type");
    }

    return applyMovement(
        { ...options, direction: "OUT" },
        session
    );
};

const recordVariantAdjustment = async (
    input: VariantAdjustmentInput,
    existingSession?: ClientSession
): Promise<StockResult> => {
    const {
        variantId,
        quantity,
        direction,
        unitCost,
        reason,
        performedBy,
    } = input;

    if (!Types.ObjectId.isValid(variantId)) {
        throw new ApiError(400, "Invalid variant ID");
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
        throw new ApiError(400, "Adjustment quantity must be a positive integer");
    }

    if (direction !== "IN" && direction !== "OUT") {
        throw new ApiError(400, "Adjustment direction must be IN or OUT");
    }

    if (!variantAdjustmentReasons.includes(reason)) {
        throw new ApiError(400, "Invalid adjustment reason");
    }

    validatePerformedBy(performedBy);
    const note = validateNote(input.note);

    if (
        direction === "IN" &&
        (!Number.isFinite(unitCost) || (unitCost as number) <= 0)
    ) {
        throw new ApiError(
            400,
            "Incoming stock adjustments require a positive unit cost"
        );
    }

    if (reason === "OPENING_INVENTORY" && direction !== "IN") {
        throw new ApiError(400, "Opening inventory must increase stock");
    }

    if (isInventoryLossReason(reason) && direction !== "OUT") {
        throw new ApiError(400, "Inventory loss adjustments must decrease stock");
    }

    return runInTransaction(existingSession, async (session) => {
        const variant = await Variant.findById(variantId).session(session);

        if (!variant) {
            throw new ApiError(404, "Variant not found");
        }

        const stockBefore = variant.stock;

        if (reason === "OPENING_INVENTORY" && stockBefore !== 0) {
            throw new ApiError(
                409,
                "Opening inventory can only be recorded for a zero-stock variant"
            );
        }

        const stockAfter =
            direction === "IN" ? stockBefore + quantity : stockBefore - quantity;

        if (stockAfter < 0) {
            throw new ApiError(400, "Insufficient stock for this adjustment");
        }

        const currentAverageCost = variant.averageCostPerUnit ?? 0;
        const isInventoryLoss = isClassifiedInventoryLoss(reason, direction);

        if (
            isInventoryLoss &&
            (!Number.isFinite(currentAverageCost) || currentAverageCost <= 0)
        ) {
            throw new ApiError(
                409,
                "A valid weighted-average cost is required before recording an inventory loss"
            );
        }

        if (
            direction === "IN" &&
            stockBefore > 0 &&
            (!Number.isFinite(currentAverageCost) || currentAverageCost <= 0)
        ) {
            throw new ApiError(
                400,
                "Existing stock has no valid cost valuation. Correct it before adding inventory."
            );
        }

        const lossSnapshot = isInventoryLoss
            ? calculateInventoryLossSnapshot(currentAverageCost, quantity)
            : undefined;

        const appliedUnitCost =
            direction === "IN" ? roundCost(unitCost as number) : undefined;
        const newAverageCost =
            direction === "IN"
                ? calculateWeightedAverageUnitCost({
                    existingQuantity: stockBefore,
                    existingUnitCost: currentAverageCost,
                    incomingQuantity: quantity,
                    incomingUnitCost: appliedUnitCost as number,
                })
                : currentAverageCost;

        const updateResult = await Variant.updateOne(
            { _id: variant._id, stock: stockBefore },
            {
                $set: {
                    stock: stockAfter,
                    averageCostPerUnit: newAverageCost,
                },
            },
            { session }
        );

        if (updateResult.modifiedCount !== 1) {
            throw new ApiError(409, "Stock changed concurrently. Please retry.");
        }

        const movementType =
            reason === "DAMAGE"
                ? "DAMAGE"
                : reason === "CUSTOMER_RETURN"
                    ? "CUSTOMER_RETURN"
                    : "ADJUSTMENT";
        const valuationForMovement =
            direction === "IN"
                ? appliedUnitCost
                : Number.isFinite(currentAverageCost) && currentAverageCost > 0
                    ? roundCost(currentAverageCost)
                    : undefined;
        await StockMovement.create(
            [
                {
                    product: variant.product,
                    variant: variant._id,
                    movementType,
                    direction,
                    quantity,
                    stockBefore,
                    stockAfter,
                    referenceType: "MANUAL",
                    performedBy: performedBy
                        ? new Types.ObjectId(performedBy)
                        : undefined,
                    note,
                    unitCost: valuationForMovement,
                    totalCost:
                        valuationForMovement === undefined
                            ? undefined
                            : roundCost(valuationForMovement * quantity),
                    lossUnitCost: lossSnapshot?.unitCost,
                    lossValue: lossSnapshot?.lossValue,
                    adjustmentReason: reason,
                },
            ],
            { session }
        );

        return {
            variantId: variant._id,
            stockBefore,
            stockAfter,
            lossValue: lossSnapshot?.lossValue,
        };
    });
};

const recordRawMaterialAdjustment = async (
    input: RawMaterialAdjustmentInput,
    existingSession?: ClientSession
) => {
    const {
        rawMaterialId,
        quantityGrams,
        direction,
        unitCostPerGram,
        reason,
        performedBy,
    } = input;

    if (!Types.ObjectId.isValid(rawMaterialId)) {
        throw new ApiError(400, "Invalid raw material ID");
    }

    if (!Number.isFinite(quantityGrams) || quantityGrams <= 0) {
        throw new ApiError(400, "Adjustment quantity must be greater than zero");
    }

    if (direction !== "IN" && direction !== "OUT") {
        throw new ApiError(400, "Adjustment direction must be IN or OUT");
    }

    if (!rawMaterialAdjustmentReasons.includes(reason)) {
        throw new ApiError(400, "Invalid adjustment reason");
    }

    validatePerformedBy(performedBy);
    const note = validateNote(input.note);

    if (
        direction === "IN" &&
        (!Number.isFinite(unitCostPerGram) || (unitCostPerGram as number) <= 0)
    ) {
        throw new ApiError(
            400,
            "Incoming raw-material adjustments require a positive cost per gram"
        );
    }

    if (reason === "OPENING_INVENTORY" && direction !== "IN") {
        throw new ApiError(400, "Opening inventory must increase stock");
    }

    if (isInventoryLossReason(reason) && direction !== "OUT") {
        throw new ApiError(400, "Inventory loss adjustments must decrease stock");
    }

    return runInTransaction(existingSession, async (session) => {
        const rawMaterial = await RawMaterial.findById(rawMaterialId).session(
            session
        );

        if (!rawMaterial) {
            throw new ApiError(404, "Raw material not found");
        }

        const stockBefore = rawMaterial.stockGrams;

        if (reason === "OPENING_INVENTORY" && stockBefore !== 0) {
            throw new ApiError(
                409,
                "Opening inventory can only be recorded for a zero-stock raw material"
            );
        }

        const stockAfter = roundStock(
            direction === "IN"
                ? stockBefore + quantityGrams
                : stockBefore - quantityGrams
        );

        if (stockAfter < 0) {
            throw new ApiError(400, "Insufficient raw-material stock for this adjustment");
        }

        const currentAverageCost = rawMaterial.averageCostPerGram ?? 0;
        const isInventoryLoss = isClassifiedInventoryLoss(reason, direction);

        if (
            isInventoryLoss &&
            (!Number.isFinite(currentAverageCost) || currentAverageCost <= 0)
        ) {
            throw new ApiError(
                409,
                "A valid weighted-average cost is required before recording an inventory loss"
            );
        }

        if (
            direction === "IN" &&
            stockBefore > 0 &&
            (!Number.isFinite(currentAverageCost) || currentAverageCost <= 0)
        ) {
            throw new ApiError(
                400,
                "Existing raw-material stock has no valid cost valuation. Correct it before adding inventory."
            );
        }

        const lossSnapshot = isInventoryLoss
            ? calculateInventoryLossSnapshot(currentAverageCost, roundStock(quantityGrams))
            : undefined;

        const appliedUnitCost =
            direction === "IN" ? roundCost(unitCostPerGram as number) : undefined;
        const newAverageCost =
            direction === "IN"
                ? calculateWeightedAverageUnitCost({
                    existingQuantity: stockBefore,
                    existingUnitCost: currentAverageCost,
                    incomingQuantity: quantityGrams,
                    incomingUnitCost: appliedUnitCost as number,
                })
                : currentAverageCost;

        const updateResult = await RawMaterial.updateOne(
            { _id: rawMaterial._id, stockGrams: stockBefore },
            {
                $set: {
                    stockGrams: stockAfter,
                    averageCostPerGram: newAverageCost,
                },
            },
            { session }
        );

        if (updateResult.modifiedCount !== 1) {
            throw new ApiError(409, "Raw-material stock changed concurrently. Please retry.");
        }

        const valuationForMovement =
            direction === "IN"
                ? appliedUnitCost
                : Number.isFinite(currentAverageCost) && currentAverageCost > 0
                    ? roundCost(currentAverageCost)
                    : undefined;
        await RawMaterialMovement.create(
            [
                {
                    rawMaterial: rawMaterial._id,
                    movementType: "ADJUSTMENT",
                    direction,
                    quantityGrams: roundStock(quantityGrams),
                    stockBefore,
                    stockAfter,
                    referenceType: "MANUAL",
                    performedBy: performedBy
                        ? new Types.ObjectId(performedBy)
                        : undefined,
                    note,
                    unitCostPerGram: valuationForMovement,
                    totalCost:
                        valuationForMovement === undefined
                            ? undefined
                            : roundCost(valuationForMovement * quantityGrams),
                    lossUnitCostPerGram: lossSnapshot?.unitCost,
                    lossValue: lossSnapshot?.lossValue,
                    adjustmentReason: reason,
                },
            ],
            { session }
        );

        return {
            rawMaterialId: rawMaterial._id,
            stockBefore,
            stockAfter,
            lossValue: lossSnapshot?.lossValue,
        };
    });
};

// Compatibility helper for internal callers that previously adjusted to an
// absolute balance. Increasing stock now requires cost valuation and records
// the same auditable movement as the API-facing operation.
const adjustStock = async (
    {
        variantId,
        newStock,
        unitCost,
        reason = "STOCKTAKE_CORRECTION",
        performedBy,
        note,
    }: {
        variantId: string;
        newStock: number;
        unitCost?: number;
        reason?: VariantAdjustmentReason;
        performedBy?: string;
        note?: string;
    },
    existingSession?: ClientSession
): Promise<StockResult> => {
    if (!Number.isInteger(newStock) || newStock < 0) {
        throw new ApiError(400, "New stock must be a non-negative integer");
    }

    return runInTransaction(existingSession, async (session) => {
        const variant = await Variant.findById(variantId).session(session);

        if (!variant) {
            throw new ApiError(404, "Variant not found");
        }

        const difference = newStock - variant.stock;

        if (difference === 0) {
            return {
                variantId: variant._id,
                stockBefore: variant.stock,
                stockAfter: variant.stock,
            };
        }

        return recordVariantAdjustment(
            {
                variantId,
                quantity: Math.abs(difference),
                direction: difference > 0 ? "IN" : "OUT",
                unitCost,
                reason,
                performedBy,
                note,
            },
            session
        );
    });
};

const inventoryService = {
    addStock,
    removeStock,
    adjustStock,
    recordVariantAdjustment,
    recordRawMaterialAdjustment,
};

export default inventoryService;
