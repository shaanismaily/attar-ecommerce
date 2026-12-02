import mongoose, { Schema } from "mongoose";

export const supplierPaymentMethods = [
  "CASH",
  "UPI",
  "CARD",
  "BANK_TRANSFER",
] as const;

export interface ISupplierPayment {
  supplier: mongoose.Types.ObjectId;
  purchase: mongoose.Types.ObjectId;
  amount: number;
  paymentMethod: (typeof supplierPaymentMethods)[number];
  paymentDate: Date;
  balanceBefore: number;
  balanceAfter: number;
  referenceNumber?: string;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const supplierPaymentSchema = new Schema<ISupplierPayment>(
  {
    supplier: {
      type: Schema.Types.ObjectId,
      ref: "Supplier",
      required: true,
      immutable: true,
    },
    purchase: {
      type: Schema.Types.ObjectId,
      ref: "Purchase",
      required: true,
      immutable: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
      immutable: true,
    },
    paymentMethod: {
      type: String,
      enum: supplierPaymentMethods,
      required: true,
      immutable: true,
    },
    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    balanceBefore: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },
    referenceNumber: {
      type: String,
      trim: true,
      maxlength: 120,
      immutable: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1_000,
      immutable: true,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
  },
  { timestamps: true }
);

// A payment record is an accounting event, not an editable balance row. A
// correction should be represented by a separately recorded reversing entry.
supplierPaymentSchema.pre("save", function () {
  if (!this.isNew) {
    throw new Error("Supplier payments are immutable");
  }
});

supplierPaymentSchema.pre("findOneAndUpdate", function () {
  throw new Error("Supplier payments are immutable");
});

supplierPaymentSchema.pre("updateOne", function () {
  throw new Error("Supplier payments are immutable");
});

supplierPaymentSchema.pre("updateMany", function () {
  throw new Error("Supplier payments are immutable");
});

supplierPaymentSchema.pre("findOneAndDelete", function () {
  throw new Error("Supplier payments are immutable");
});

supplierPaymentSchema.pre("deleteOne", function () {
  throw new Error("Supplier payments are immutable");
});

supplierPaymentSchema.pre("deleteMany", function () {
  throw new Error("Supplier payments are immutable");
});

supplierPaymentSchema.index({ purchase: 1, paymentDate: -1, createdAt: -1 });
supplierPaymentSchema.index({ supplier: 1, paymentDate: -1, createdAt: -1 });
supplierPaymentSchema.index(
  { purchase: 1, referenceNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { referenceNumber: { $type: "string" } },
  }
);

export const SupplierPayment =
  mongoose.models.SupplierPayment ||
  mongoose.model<ISupplierPayment>("SupplierPayment", supplierPaymentSchema);
