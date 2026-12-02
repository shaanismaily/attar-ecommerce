
import mongoose, { Types } from "mongoose";
import { Expense, expenseCategories, expensePaymentMethods } from "../models/expense.model.js";
import { ApiError } from "../utils/ApiError.js";

interface CreateExpenseInput {
    category: string;
    description: string;
    amount: number;
    paymentMethod: string;
    expenseDate?: string;
    vendorName?: string;
    referenceNumber?: string;
    notes?: string;
    recordedBy: string;
    capitalizedInInventory?: unknown;
}

interface ReverseExpenseInput {
    expenseId: string;
    reason: unknown;
    recordedBy: string;
    reversalDate?: unknown;
    notes?: unknown;
}

export const createExpense = async (input: CreateExpenseInput) => {
    if (!Types.ObjectId.isValid(input.recordedBy)) {
        throw new ApiError(400, "Invalid user ID");
    }

    if (
        input.capitalizedInInventory !== undefined &&
        typeof input.capitalizedInInventory !== "boolean"
    ) {
        throw new ApiError(400, "capitalizedInInventory must be a boolean");
    }

    if (input.capitalizedInInventory === true) {
        throw new ApiError(
            400,
            "Costs already capitalized into a purchase or production batch cannot also be recorded as an operating expense"
        );
    }

    if (!expenseCategories.includes(input.category as any)) {
        throw new ApiError(400, "Invalid expense category");
    }

    if (!expensePaymentMethods.includes(input.paymentMethod as any)) {
        throw new ApiError(400, "Invalid payment method");
    }

    if (
        typeof input.amount !== "number" ||
        !Number.isFinite(input.amount) ||
        input.amount <= 0 ||
        Math.round(input.amount * 100) !== input.amount * 100
    ) {
        throw new ApiError(400, "Invalid expense amount");
    }

    if (
        typeof input.description !== "string" ||
        !input.description.trim()
    ) {
        throw new ApiError(400, "Expense description is required");
    }

    const expenseDate = input.expenseDate
        ? new Date(input.expenseDate)
        : new Date();

    if (Number.isNaN(expenseDate.getTime())) {
        throw new ApiError(400, "Invalid expense date");
    }

    return Expense.create({
        category: input.category,
        description: input.description.trim(),
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        expenseDate,
        vendorName: input.vendorName?.trim(),
        referenceNumber: input.referenceNumber?.trim(),
        notes: input.notes?.trim(),
        recordedBy: new Types.ObjectId(input.recordedBy),
    });
};

export const getAllExpenses = async ({
    page = 1,
    limit = 20,
    category,
    startDate,
    endDate,
}: {
    page?: number;
    limit?: number;
    category?: string;
    startDate?: string;
    endDate?: string;
}) => {
    if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw new ApiError(400, "Invalid pagination values");
    }

    const filter: Record<string, any> = {};

    if (category) {
        if (!expenseCategories.includes(category as any)) {
            throw new ApiError(400, "Invalid expense category");
        }
        filter.category = category;
    }

    if (startDate || endDate) {
        filter.expenseDate = {};

        if (startDate) {
            const start = new Date(startDate);
            if (Number.isNaN(start.getTime())) {
                throw new ApiError(400, "Invalid start date");
            }
            filter.expenseDate.$gte = start;
        }

        if (endDate) {
            const end = new Date(endDate);
            if (Number.isNaN(end.getTime())) {
                throw new ApiError(400, "Invalid end date");
            }
            filter.expenseDate.$lte = end;
        }

        if (
            startDate &&
            endDate &&
            new Date(startDate) > new Date(endDate)
        ) {
            throw new ApiError(400, "Start date cannot be after end date");
        }
    }

    const skip = (page - 1) * limit;

    const [expenses, totalExpenses, totals] = await Promise.all([
        Expense.find(filter)
            .sort({ expenseDate: -1 })
            .skip(skip)
            .limit(limit)
            .populate("recordedBy", "name email")
            .lean(),

        Expense.countDocuments(filter),

        Expense.aggregate([
            { $match: filter },
            {
                $group: {
                    _id: null,
                    totalAmount: {
                        $sum: {
                            $cond: [
                                { $eq: ["$isReversal", true] },
                                { $multiply: ["$amount", -1] },
                                "$amount",
                            ],
                        },
                    },
                },
            },
        ]),
    ]);

    return {
        expenses,
        summary: {
            totalAmount: totals[0]?.totalAmount ?? 0,
            totalExpenses,
        },
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalExpenses / limit),
            totalExpenses,
            limit,
        },
    };
};

export const getExpenseById = async (expenseId: string) => {
    if (!Types.ObjectId.isValid(expenseId)) {
        throw new ApiError(400, "Invalid expense ID");
    }

    const expense = await Expense.findById(expenseId)
        .populate("recordedBy", "name email")
        .populate("reversalOf", "description amount expenseDate");

    if (!expense) {
        throw new ApiError(404, "Expense not found");
    }

    return expense;
};

const parseCorrectionText = (value: unknown, field: string, maximum: number) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new ApiError(400, `${field} is required`);
    }

    const text = value.trim();

    if (text.length > maximum) {
        throw new ApiError(400, `${field} is too long`);
    }

    return text;
};

const parseOptionalDate = (value: unknown) => {
    if (value === undefined || value === null || value === "") {
        return new Date();
    }

    if (typeof value !== "string") {
        throw new ApiError(400, "Invalid reversal date");
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new ApiError(400, "Invalid reversal date");
    }

    return date;
};

/**
 * Creates a compensating expense record. The original is retained intact so
 * financial history remains auditable and reports can show the correction.
 */
export const reverseExpense = async (input: ReverseExpenseInput) => {
    const { expenseId, reason, recordedBy, reversalDate, notes } = input;

    if (!Types.ObjectId.isValid(expenseId)) {
        throw new ApiError(400, "Invalid expense ID");
    }

    if (!Types.ObjectId.isValid(recordedBy)) {
        throw new ApiError(401, "Unauthorized request");
    }

    const correctionReason = parseCorrectionText(reason, "Correction reason", 1_000);
    const correctionNotes =
        notes === undefined || notes === null || notes === ""
            ? undefined
            : parseCorrectionText(notes, "Notes", 1_000);
    const expenseDate = parseOptionalDate(reversalDate);
    const session = await mongoose.startSession();
    let reversalId: Types.ObjectId | undefined;

    try {
        await session.withTransaction(async () => {
            const original = await Expense.findById(expenseId).session(session);

            if (!original) {
                throw new ApiError(404, "Expense not found");
            }

            if (original.isReversal) {
                throw new ApiError(400, "A reversal cannot itself be reversed");
            }

            const existingReversal = await Expense.exists({
                reversalOf: original._id,
            }).session(session);

            if (existingReversal) {
                throw new ApiError(409, "This expense already has a reversal");
            }

            const [reversal] = await Expense.create(
                [
                    {
                        category: original.category,
                        description: `Reversal of expense ${original._id.toString()}: ${correctionReason}`,
                        amount: original.amount,
                        paymentMethod: original.paymentMethod,
                        expenseDate,
                        vendorName: original.vendorName,
                        referenceNumber: original.referenceNumber,
                        notes: correctionNotes,
                        recordedBy: new Types.ObjectId(recordedBy),
                        isReversal: true,
                        reversalOf: original._id,
                        correctionReason,
                    },
                ],
                { session }
            );

            reversalId = reversal._id;
        });

        if (!reversalId) {
            throw new ApiError(500, "Expense reversal could not be recorded");
        }

        return Expense.findById(reversalId)
            .populate("recordedBy", "name email")
            .populate("reversalOf", "description amount expenseDate")
            .lean();
    } finally {
        await session.endSession();
    }
};
