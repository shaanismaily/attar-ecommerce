import mongoose, { Schema, Types, Model } from "mongoose";

type OrderStatus = "pending" | "packed" | "shipped" | "delivered" | "cancelled";

type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

type PaymentMethod = "CASH_ON_DELIVERY" | "MANUAL_UPI";

interface IShippingAddressSnapshot {
  firstName: string;
  lastName: string;
  phone: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  country: string;
  zipCode: string;
  addressType: "home" | "work" | "other";
}

interface IOrderItem {
  product: Types.ObjectId;
  variant: Types.ObjectId;

  productName: string;
  volume: number;
  price: number;
  quantity: number;
  subtotal: number;

  unitCost?: number;
  totalCost?: number;
  grossProfit?: number;
}

interface IOrder {
  _id: Types.ObjectId;

  orderedBy: Types.ObjectId;

  subtotal: number;
  shippingCharge: number;
  totalAmount: number;

  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveredAt?: Date;

  totalCost?: number;
  grossProfit?: number;

  shippingAddressSnapshot: IShippingAddressSnapshot;

  orderItems: IOrderItem[];

  createdAt?: Date;
  updatedAt?: Date;
}

const shippingAddressSnapshotSchema = new Schema<IShippingAddressSnapshot>(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    lastName: {
      type: String,
      default: "",
      trim: true,
    },

    phone: {
      type: String,
      required: true,
    },

    street: {
      type: String,
      required: true,
      trim: true,
    },

    landmark: {
      type: String,
      default: "",
      trim: true,
    },

    city: {
      type: String,
      required: true,
      trim: true,
    },

    state: {
      type: String,
      required: true,
      trim: true,
    },

    country: {
      type: String,
      required: true,
      default: "India",
      trim: true,
    },

    zipCode: {
      type: String,
      required: true,
    },

    addressType: {
      type: String,
      enum: ["home", "work", "other"],
      required: true,
    },
  },
  { _id: false }
);

const orderItemSchema = new Schema<IOrderItem>(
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

    productName: {
      type: String,
      required: true,
      trim: true,
    },

    volume: {
      type: Number,
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    unitCost: {
      type: Number,
      min: 0,
    },

    totalCost: {
      type: Number,
      min: 0,
    },

    grossProfit: {
      type: Number,
    },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder, Model<IOrder>>(
  {
    orderedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    // V1 has no owner-configured delivery pricing yet. The controller owns the
    // policy and persists its result instead of accepting a client total.
    shippingCharge: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalCost: {
      type: Number,
      min: 0,
    },

    grossProfit: {
      type: Number,
    },

    orderStatus: {
      type: String,
      enum: ["pending", "packed", "shipped", "delivered", "cancelled"],
      default: "pending",
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      required: true,
    },

    // Neither of these methods means payment has succeeded. A staff member
    // must set paymentStatus through the admin lifecycle endpoint after
    // collecting/verifying the payment.
    paymentMethod: {
      type: String,
      enum: ["CASH_ON_DELIVERY", "MANUAL_UPI"],
      default: "CASH_ON_DELIVERY",
      required: true,
    },

    // Revenue reporting recognizes online sales when the order is delivered.
    // This is intentionally separate from paymentStatus because delivery and
    // payment are different business events.
    deliveredAt: {
      type: Date,
    },

    shippingAddressSnapshot: {
      type: shippingAddressSnapshotSchema,
      required: true,
    },

    orderItems: {
      type: [orderItemSchema],
      required: true,

      validate: {
        validator: (items: IOrderItem[]) =>
          Array.isArray(items) && items.length > 0,

        message: "Order must contain at least one item.",
      },
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ orderedBy: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ orderStatus: 1 });
orderSchema.index({ orderStatus: 1, deliveredAt: -1, paymentStatus: 1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });

export const Order = mongoose.model<IOrder>("Order", orderSchema);
