import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  FileText,
  Plus,
  ReceiptIndianRupee,
  X,
} from "lucide-react";
import {
  createExpense,
  expenseCategories,
  expensePaymentMethods,
  getExpenseById,
  getExpenses,
  reverseExpense,
  type CreateExpensePayload,
  type Expense,
  type ExpenseCategory,
} from "../../api/expenses";
import Pagination from "../../components/Pagination";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const today = () => new Date().toISOString().slice(0, 10);

const blankExpense = (): CreateExpensePayload => ({
  category: "OTHER",
  description: "",
  amount: 0,
  paymentMethod: "CASH",
  expenseDate: today(),
  vendorName: "",
  referenceNumber: "",
  notes: "",
});

const getErrorMessage = (error: unknown) => {
  const value = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };

  return (
    value.response?.data?.message || value.message || "Something went wrong"
  );
};

const categoryLabel = (category: string) =>
  category
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

function Expenses() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [category, setCategory] = useState<ExpenseCategory | "">("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CreateExpensePayload>(blankExpense);
  const [submitting, setSubmitting] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reversalOpen, setReversalOpen] = useState(false);
  const [reversalReason, setReversalReason] = useState("");
  const [reversalDate, setReversalDate] = useState(today());
  const [reversalNotes, setReversalNotes] = useState("");
  const [reversing, setReversing] = useState(false);

  const fetchExpenses = useCallback(async () => {
    try {
      setLoading(true);
      setListError("");
      const response = await getExpenses({
        page,
        limit: 10,
        ...(category ? { category } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
      const result = response.data.data;
      setExpenses(result.expenses);
      setTotalPages(Math.max(1, result.pagination.totalPages));
      setTotalExpenses(result.pagination.totalExpenses);
      setTotalAmount(result.summary.totalAmount);
    } catch (requestError) {
      setListError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [category, endDate, page, startDate]);

  useEffect(() => {
    void fetchExpenses();
  }, [fetchExpenses]);

  const resetFilters = () => {
    setCategory("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const openCreateForm = () => {
    setForm(blankExpense());
    setActionError("");
    setSuccess("");
    setFormOpen(true);
  };

  const closeCreateForm = () => {
    if (submitting) return;
    setFormOpen(false);
    setActionError("");
  };

  const submitExpense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError("");
    setSuccess("");

    const amount = Number(form.amount);
    if (!form.description.trim()) {
      setActionError("Enter an expense description.");
      return;
    }
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      Math.round(amount * 100) !== amount * 100
    ) {
      setActionError(
        "Enter a positive amount with at most two decimal places.",
      );
      return;
    }

    try {
      setSubmitting(true);
      await createExpense({
        ...form,
        amount,
        description: form.description.trim(),
        ...(form.vendorName?.trim()
          ? { vendorName: form.vendorName.trim() }
          : {}),
        ...(form.referenceNumber?.trim()
          ? { referenceNumber: form.referenceNumber.trim() }
          : {}),
        ...(form.notes?.trim() ? { notes: form.notes.trim() } : {}),
      });
      setFormOpen(false);
      setForm(blankExpense());
      setSuccess("Expense recorded successfully.");
      setPage(1);
      await fetchExpenses();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const loadExpenseDetail = async (expenseId: string) => {
    try {
      setDetailLoading(true);
      setActionError("");
      setReversalOpen(false);
      setSelectedExpense(null);
      const response = await getExpenseById(expenseId);
      setSelectedExpense(response.data.data);
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setDetailLoading(false);
    }
  };

  const openReversalForm = () => {
    setActionError("");
    setReversalReason("");
    setReversalDate(today());
    setReversalNotes("");
    setReversalOpen(true);
  };

  const closeExpenseDetail = () => {
    if (reversing) return;
    setSelectedExpense(null);
    setReversalOpen(false);
    setActionError("");
  };

  const submitReversal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedExpense) return;

    const reason = reversalReason.trim();
    const notes = reversalNotes.trim();
    if (!reason) {
      setActionError("Enter a correction reason before recording a reversal.");
      return;
    }

    try {
      setReversing(true);
      setActionError("");
      await reverseExpense(selectedExpense._id, {
        reason,
        ...(reversalDate ? { reversalDate } : {}),
        ...(notes ? { notes } : {}),
      });
      setReversalOpen(false);
      setSelectedExpense(null);
      setSuccess("Expense reversal recorded successfully.");
      await fetchExpenses();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setReversing(false);
    }
  };

  const hasFilters = Boolean(category || startDate || endDate);

  return (
    <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[#e5e1d7] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-[#8b887e]">Finance</p>
          <h1 className="font-display text-3xl text-[#0b3522]">Expenses</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#77746b]">
            Record operating costs only. Purchase freight and production
            packaging already capitalized into inventory must not be entered
            again here.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#0b3522]"
        >
          <Plus size={17} />
          Record expense
        </button>
      </header>

      {success && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {success}
        </div>
      )}

      {actionError && !formOpen && !reversalOpen && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      )}

      {formOpen && (
        <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl text-[#0b3522]">
                New operating expense
              </h2>
              <p className="mt-1 text-sm text-[#77746b]">
                Financial entries are preserved as historical records after
                submission.
              </p>
            </div>
            <button
              type="button"
              onClick={closeCreateForm}
              aria-label="Close expense form"
              className="rounded p-1 text-[#77746b] hover:bg-[#f7f6f2]"
            >
              <X size={20} />
            </button>
          </div>

          <form
            onSubmit={(event) => void submitExpense(event)}
            className="mt-6 grid gap-5 md:grid-cols-2"
          >
            <label>
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                CATEGORY
              </span>
              <select
                value={form.category}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    category: event.target.value as ExpenseCategory,
                  }))
                }
                className="input-luxury w-full"
              >
                {expenseCategories.map((value) => (
                  <option key={value} value={value}>
                    {categoryLabel(value)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                AMOUNT (₹)
              </span>
              <input
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                type="number"
                value={form.amount || ""}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    amount: Number(event.target.value),
                  }))
                }
                className="input-luxury w-full"
              />
            </label>
            <label className="md:col-span-2">
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                DESCRIPTION
              </span>
              <input
                required
                maxLength={500}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                className="input-luxury w-full"
                placeholder="e.g. November shop electricity bill"
              />
            </label>
            <label>
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                PAYMENT METHOD
              </span>
              <select
                value={form.paymentMethod}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    paymentMethod: event.target
                      .value as CreateExpensePayload["paymentMethod"],
                  }))
                }
                className="input-luxury w-full"
              >
                {expensePaymentMethods.map((value) => (
                  <option key={value} value={value}>
                    {categoryLabel(value)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                EXPENSE DATE
              </span>
              <input
                required
                type="date"
                value={form.expenseDate}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    expenseDate: event.target.value,
                  }))
                }
                className="input-luxury w-full"
              />
            </label>
            <label>
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                VENDOR (OPTIONAL)
              </span>
              <input
                maxLength={200}
                value={form.vendorName || ""}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    vendorName: event.target.value,
                  }))
                }
                className="input-luxury w-full"
              />
            </label>
            <label>
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                REFERENCE (OPTIONAL)
              </span>
              <input
                maxLength={120}
                value={form.referenceNumber || ""}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    referenceNumber: event.target.value,
                  }))
                }
                className="input-luxury w-full"
              />
            </label>
            <label className="md:col-span-2">
              <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                NOTES (OPTIONAL)
              </span>
              <textarea
                maxLength={1000}
                value={form.notes || ""}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    notes: event.target.value,
                  }))
                }
                className="input-luxury min-h-24 w-full"
              />
            </label>
            {actionError && (
              <p role="alert" className="md:col-span-2 text-sm text-red-600">
                {actionError}
              </p>
            )}
            <div className="flex gap-3 md:col-span-2">
              <button
                disabled={submitting}
                className="btn-primary disabled:opacity-50"
              >
                {submitting ? "Recording…" : "Record expense"}
              </button>
              <button
                type="button"
                onClick={closeCreateForm}
                disabled={submitting}
                className="btn-outline disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="flex items-center gap-2 text-sm text-[#77746b]">
            <CircleDollarSign size={17} /> Total expenses
          </p>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {formatCurrency(totalAmount)}
          </p>
        </div>
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="flex items-center gap-2 text-sm text-[#77746b]">
            <ReceiptIndianRupee size={17} /> Records
          </p>
          <p className="mt-3 text-2xl font-semibold text-[#0b3522]">
            {totalExpenses}
          </p>
        </div>
        <div className="rounded-xl border border-[#e5e1d7] bg-white p-5">
          <p className="flex items-center gap-2 text-sm text-[#77746b]">
            <CalendarDays size={17} /> Filtered period
          </p>
          <p className="mt-3 text-sm font-medium text-[#0b3522]">
            {startDate || endDate
              ? `${startDate || "Start"} — ${endDate || "Today"}`
              : "All time"}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e1d7] bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as ExpenseCategory | "");
              setPage(1);
            }}
            className="input-luxury w-full"
          >
            <option value="">All categories</option>
            {expenseCategories.map((value) => (
              <option key={value} value={value}>
                {categoryLabel(value)}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              setPage(1);
            }}
            className="input-luxury w-full"
            aria-label="Start date"
          />
          <input
            type="date"
            min={startDate || undefined}
            value={endDate}
            onChange={(event) => {
              setEndDate(event.target.value);
              setPage(1);
            }}
            className="input-luxury w-full"
            aria-label="End date"
          />
          <button
            type="button"
            disabled={!hasFilters}
            onClick={resetFilters}
            className="btn-outline disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear filters
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="border-b border-[#e5e1d7] px-5 py-4">
          <h2 className="font-display text-xl text-[#0b3522]">
            Expense history
          </h2>
        </div>
        {loading ? (
          <div className="p-12 text-center text-sm text-[#77746b]">
            Loading expenses…
          </div>
        ) : listError ? (
          <div className="p-10 text-center">
            <AlertCircle className="mx-auto text-red-600" />
            <p role="alert" className="mt-3 text-sm text-red-600">
              {listError}
            </p>
            <button
              type="button"
              onClick={() => void fetchExpenses()}
              className="mt-3 text-sm font-medium text-[#0F5132] underline"
            >
              Try again
            </button>
          </div>
        ) : expenses.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="mx-auto text-[#b5b0a4]" />
            <p className="mt-3 font-medium text-[#0b3522]">No expenses found</p>
            <p className="mt-1 text-sm text-[#77746b]">
              Operating expenses matching this period will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-180 text-left text-sm">
                <thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]">
                  <tr>
                    <th className="px-5 py-4">Date</th>
                    <th className="px-5 py-4">Description</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Method</th>
                    <th className="px-5 py-4 text-right">Amount</th>
                    <th className="px-5 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeeae1]">
                  {expenses.map((expense) => (
                    <tr key={expense._id} className="hover:bg-[#fbfaf7]">
                      <td className="whitespace-nowrap px-5 py-4 text-[#77746b]">
                        {formatDate(expense.expenseDate)}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#0b3522]">
                          {expense.description}
                        </p>
                        {expense.isReversal && (
                          <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                            Reversal
                          </span>
                        )}
                        {expense.vendorName && (
                          <p className="mt-1 text-xs text-[#77746b]">
                            {expense.vendorName}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-[#555248]">
                        {categoryLabel(expense.category)}
                      </td>
                      <td className="px-5 py-4 text-[#555248]">
                        {categoryLabel(expense.paymentMethod)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-medium text-[#0b3522]">
                        {formatCurrency(expense.amount)}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => void loadExpenseDetail(expense._id)}
                          className="text-[#0F5132] hover:text-[#0b3522]"
                          aria-label={`View ${expense.description}`}
                        >
                          <ChevronRight size={19} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-[#e5e1d7] px-5 py-4">
              <Pagination
                page={page}
                totalPages={totalPages}
                setPage={setPage}
              />
            </div>
          </>
        )}
      </section>

      {(detailLoading || selectedExpense) && (
        <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-xl text-[#0b3522]">
                Expense details
              </h2>
              {detailLoading ? (
                <p className="mt-2 text-sm text-[#77746b]">Loading details…</p>
              ) : (
                selectedExpense && (
                  <>
                    <p className="mt-2 text-lg font-medium text-[#0b3522]">
                      {selectedExpense.description}
                    </p>
                    <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <dt className="text-[#77746b]">Amount</dt>
                        <dd className="mt-1 font-semibold text-[#0b3522]">
                          {formatCurrency(selectedExpense.amount)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#77746b]">Category</dt>
                        <dd className="mt-1 text-[#0b3522]">
                          {categoryLabel(selectedExpense.category)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#77746b]">Payment method</dt>
                        <dd className="mt-1 text-[#0b3522]">
                          {categoryLabel(selectedExpense.paymentMethod)}
                        </dd>
                      </div>
                      {selectedExpense.vendorName && (
                        <div>
                          <dt className="text-[#77746b]">Vendor</dt>
                          <dd className="mt-1 text-[#0b3522]">
                            {selectedExpense.vendorName}
                          </dd>
                        </div>
                      )}
                      {selectedExpense.referenceNumber && (
                        <div>
                          <dt className="text-[#77746b]">Reference</dt>
                          <dd className="mt-1 text-[#0b3522]">
                            {selectedExpense.referenceNumber}
                          </dd>
                        </div>
                      )}
                      {selectedExpense.notes && (
                        <div className="sm:col-span-2 lg:col-span-3">
                          <dt className="text-[#77746b]">Notes</dt>
                          <dd className="mt-1 whitespace-pre-wrap text-[#0b3522]">
                            {selectedExpense.notes}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {selectedExpense.isReversal ? (
                      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        <p className="font-medium">Compensating reversal</p>
                        <p className="mt-1">
                          This record offsets an earlier expense and cannot be
                          reversed again.
                        </p>
                        {selectedExpense.correctionReason && (
                          <p className="mt-2">
                            <span className="font-medium">Reason: </span>
                            {selectedExpense.correctionReason}
                          </p>
                        )}
                      </div>
                    ) : reversalOpen ? (
                      <form
                        onSubmit={(event) => void submitReversal(event)}
                        className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4"
                      >
                        <h3 className="font-medium text-[#0b3522]">
                          Record expense reversal
                        </h3>
                        <p className="mt-1 text-sm text-[#6b5a1a]">
                          This creates an immutable compensating record for{" "}
                          {formatCurrency(selectedExpense.amount)}. The original
                          expense remains in the audit trail.
                        </p>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <label className="sm:col-span-2">
                            <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                              CORRECTION REASON
                            </span>
                            <input
                              required
                              autoFocus
                              maxLength={1000}
                              value={reversalReason}
                              onChange={(event) =>
                                setReversalReason(event.target.value)
                              }
                              className="input-luxury w-full"
                              placeholder="e.g. Duplicate electricity bill"
                            />
                          </label>
                          <label>
                            <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                              REVERSAL DATE
                            </span>
                            <input
                              required
                              type="date"
                              value={reversalDate}
                              onChange={(event) =>
                                setReversalDate(event.target.value)
                              }
                              className="input-luxury w-full"
                            />
                          </label>
                          <label>
                            <span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">
                              NOTES (OPTIONAL)
                            </span>
                            <input
                              maxLength={1000}
                              value={reversalNotes}
                              onChange={(event) =>
                                setReversalNotes(event.target.value)
                              }
                              className="input-luxury w-full"
                            />
                          </label>
                        </div>
                        {actionError && (
                          <p role="alert" className="mt-3 text-sm text-red-700">
                            {actionError}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            disabled={reversing}
                            className="btn-primary disabled:opacity-50"
                          >
                            {reversing
                              ? "Recording reversal..."
                              : "Record reversal"}
                          </button>
                          <button
                            type="button"
                            disabled={reversing}
                            onClick={() => {
                              setReversalOpen(false);
                              setActionError("");
                            }}
                            className="btn-outline disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={openReversalForm}
                        className="mt-6 rounded-lg border border-amber-400 px-4 py-2 text-sm font-medium text-amber-900 transition hover:bg-amber-50"
                      >
                        Reverse this expense
                      </button>
                    )}
                  </>
                )
              )}
            </div>
            <button
              type="button"
              onClick={closeExpenseDetail}
              disabled={reversing}
              aria-label="Close expense details"
              className="rounded p-1 text-[#77746b] hover:bg-[#f7f6f2] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default Expenses;
