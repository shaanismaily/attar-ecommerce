
import mongoose, { Schema, Types } from "mongoose";
import { inventoryLossReasons } from "../utils/inventoryLoss.js";

const movementTypes = [
    "PURCHASE",
    "PRODUCTION",
    "POS_SALE",
    "ONLINE_ORDER",
    "ORDER_CANCELLATION",
    "CUSTOMER_RETURN",
    "DAMAGE",
    "ADJUSTMENT",
] as const;

const directions = ["IN", "OUT"] as const;

const referenceTypes = [
    "PURCHASE",
    "PRODUCTION_BATCH",
    "ORDER",
    "SALE",
    "MANUAL",
] as const;

const adjustmentReasons = [
    "OPENING_INVENTORY",
    "STOCKTAKE_CORRECTION",
    "CUSTOMER_RETURN",
    "OTHER",
    ...inventoryLossReasons,
] as const;

interface IStockMovement {
    product: Types.ObjectId;
    variant: Types.ObjectId;
    movementType: typeof movementTypes[number];
    direction: typeof directions[number];
    quantity: number;
    stockBefore: number;
    stockAfter: number;
    referenceType?: typeof referenceTypes[number];
    referenceId?: Types.ObjectId;
    performedBy?: Types.ObjectId;
    note?: string;
    unitCost?: number;
    totalCost?: number;
    lossUnitCost?: number;
    lossValue?: number;
    adjustmentReason?: typeof adjustmentReasons[number];
}

const stockMovementSchema = new Schema<IStockMovement>(
    {
        product: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        variant: {
            type: Schema.Types.ObjectId,
            ref: "Variant",
            required: true,
        },
        movementType: {
            type: String,
            enum: movementTypes,
            required: true,
        },
        direction: {
            type: String,
            enum: directions,
            required: true,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "Quantity must be an integer",
            },
        },
        stockBefore: {
            type: Number,
            required: true,
            min: 0,
        },
        stockAfter: {
            type: Number,
            required: true,
            min: 0,
        },
        referenceType: {
            type: String,
            enum: referenceTypes,
        },
        referenceId: {
            type: Schema.Types.ObjectId,
        },
        performedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        note: {
            type: String,
            trim: true,
        },
        unitCost: {
            type: Number,
            min: 0,
        },
        totalCost: {
            type: Number,
            min: 0,
        },
        lossUnitCost: {
            type: Number,
            min: 0,
            immutable: true,
        },
        lossValue: {
            type: Number,
            min: 0,
            immutable: true,
        },
        adjustmentReason: {
            type: String,
            enum: adjustmentReasons,
        },
    },
    { timestamps: true }
);

// Ensure the recorded stock balance is mathematically consistent.
stockMovementSchema.pre("validate", function () {
    const expectedStock =
        this.direction === "IN"
            ? this.stockBefore + this.quantity
            : this.stockBefore - this.quantity;

    if (expectedStock < 0 || this.stockAfter !== expectedStock) {
        this.invalidate(
            "stockAfter",
            "Stock balance does not match the movement"
        );
    }
});

// Useful for inventory history and reporting.
stockMovementSchema.index({ variant: 1, createdAt: -1 });
stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ referenceType: 1, referenceId: 1 });
stockMovementSchema.index({ adjustmentReason: 1, direction: 1, createdAt: -1 });

const StockMovement =
    mongoose.models.StockMovement ||
    mongoose.model<IStockMovement>("StockMovement", stockMovementSchema);

export default StockMovement;
