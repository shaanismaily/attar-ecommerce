
import mongoose, { Schema } from "mongoose";

export type CustomerChannel = "ONLINE" | "OFFLINE";

export interface ICustomer {
    fullName: string;
    phone?: string;
    email?: string;
    user?: mongoose.Types.ObjectId;
    channels: CustomerChannel[];
    notes?: string;
    isActive: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}

const customerSchema = new Schema<ICustomer>(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
        },
        phone: {
            type: String,
            trim: true,
        },
        email: {
            type: String,
            trim: true,
            lowercase: true,
        },
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        channels: {
            type: [{
                type: String,
                enum: ["ONLINE", "OFFLINE"],
            }],
            default: [],
        },
        notes: {
            type: String,
            trim: true,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    { timestamps: true }
);

// One account can belong to only one customer record.
// Sparse allows customers without an online account.
customerSchema.index(
    { user: 1 },
    { unique: true, sparse: true }
);

// Deliberately non-unique: multiple records may have the same phone
// until existing customer data has been reviewed and deduplicated.
customerSchema.index({ phone: 1 });
customerSchema.index({ fullName: 1 });

const Customer = mongoose.model<ICustomer>("Customer", customerSchema);

export default Customer;
