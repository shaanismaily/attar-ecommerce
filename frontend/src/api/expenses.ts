import client from "./client";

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

export type ExpenseCategory = (typeof expenseCategories)[number];
export type ExpensePaymentMethod = (typeof expensePaymentMethods)[number];

export type Expense = {
  _id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  expenseDate: string;
  vendorName?: string;
  referenceNumber?: string;
  notes?: string;
  isReversal: boolean;
  reversalOf?:
    | string
    | {
        _id: string;
        description: string;
        amount: number;
        expenseDate: string;
      };
  correctionReason?: string;
  recordedBy:
    string | { _id: string; name?: string; fullName?: string; email: string };
  createdAt: string;
  updatedAt: string;
};

export type CreateExpensePayload = {
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  expenseDate?: string;
  vendorName?: string;
  referenceNumber?: string;
  notes?: string;
};

export type ReverseExpensePayload = {
  reason: string;
  reversalDate?: string;
  notes?: string;
};

export type ExpenseQueryParams = {
  page?: number;
  limit?: number;
  category?: ExpenseCategory;
  startDate?: string;
  endDate?: string;
};

export type ExpensesList = {
  expenses: Expense[];
  summary: {
    totalAmount: number;
    totalExpenses: number;
  };
  pagination: {
    currentPage: number;
    totalPages: number;
    totalExpenses: number;
    limit: number;
  };
};

export type ApiResponse<T> = {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
};

export const createExpense = (payload: CreateExpensePayload) =>
  client.post<ApiResponse<Expense>>("/expenses", payload);

export const getExpenses = (params?: ExpenseQueryParams) =>
  client.get<ApiResponse<ExpensesList>>("/expenses", { params });

export const getExpenseById = (expenseId: string) =>
  client.get<ApiResponse<Expense>>(`/expenses/${expenseId}`);

export const reverseExpense = (
  expenseId: string,
  payload: ReverseExpensePayload,
) =>
  client.post<ApiResponse<Expense>>(`/expenses/${expenseId}/reversal`, payload);
