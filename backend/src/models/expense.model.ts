
import mongoose, { Schema } from "mongoose";

export const expenseCategories = [
    "RENT",
    "ELECTRICITY",
    "PACKAGING",
    "TRANSPORT",
    "COURIER",
    "MARKETING",
    "MAINTENANCE",
    "OFFICE",
    "OTHER",
] as const;

export const expensePaymentMethods = [
    "CASH",
    "UPI",
    "CARD",
    "BANK_TRANSFER",
] as const;

export interface IExpense {
    category: typeof expenseCategories[number];
    description: string;
    amount: number;
    paymentMethod: typeof expensePaymentMethods[number];
    expenseDate: Date;
    vendorName?: string;
    referenceNumber?: string;
    notes?: string;
    recordedBy: mongoose.Types.ObjectId;
    isReversal: boolean;
    reversalOf?: mongoose.Types.ObjectId;
    correctionReason?: string;
    createdAt: Date;
    updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
    {
        category: {
            type: String,
            enum: expenseCategories,
            required: true,
        },
        description: {
            type: String,
            required: true,
            trim: true,
        },
        amount: {
            type: Number,
            required: true,
            min: 0.01,
        },
        paymentMethod: {
            type: String,
            enum: expensePaymentMethods,
            required: true,
        },
        expenseDate: {
            type: Date,
            required: true,
            default: Date.now,
        },
        vendorName: {
            type: String,
            trim: true,
        },
        referenceNumber: {
            type: String,
            trim: true,
        },
        notes: {
            type: String,
            trim: true,
        },
        recordedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        isReversal: {
            type: Boolean,
            default: false,
            immutable: true,
        },
        reversalOf: {
            type: Schema.Types.ObjectId,
            ref: "Expense",
            immutable: true,
        },
        correctionReason: {
            type: String,
            trim: true,
            maxlength: 1_000,
            immutable: true,
        },
    },
    { timestamps: true }
);

expenseSchema.index({ expenseDate: -1 });
expenseSchema.index({ category: 1, expenseDate: -1 });
expenseSchema.index({ reversalOf: 1 }, { unique: true, sparse: true });

export const Expense =
    mongoose.models.Expense ||
    mongoose.model<IExpense>("Expense", expenseSchema);
