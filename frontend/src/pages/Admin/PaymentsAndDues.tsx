import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BadgeIndianRupee,
  CreditCard,
  FileClock,
  Landmark,
  ReceiptText,
  WalletCards,
} from "lucide-react";
import { getPurchases, type Purchase } from "../../api/purchases";
import {
  getPurchasePayments,
  getSupplierBalance,
  getSupplierDues,
  getSupplierPayments,
  recordSupplierPayment,
  supplierPaymentMethods,
  type PurchasePaymentHistory,
  type SupplierBalance,
  type SupplierDue,
  type SupplierPaymentHistory,
  type SupplierPaymentMethod,
} from "../../api/supplierPayments";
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

const getErrorMessage = (error: unknown) => {
  const value = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return value.response?.data?.message || value.message || "Something went wrong";
};

const paymentMethodLabel = (method: string) =>
  method
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

type PaymentForm = {
  purchaseId: string;
  amount: string;
  paymentMethod: SupplierPaymentMethod;
  paymentDate: string;
  referenceNumber: string;
  notes: string;
};

const blankForm = (): PaymentForm => ({
  purchaseId: "",
  amount: "",
  paymentMethod: "CASH",
  paymentDate: today(),
  referenceNumber: "",
  notes: "",
});

const outstandingForPurchase = (purchase: Purchase) =>
  Math.max(0, purchase.totalAmount - purchase.paidAmount);

function PaymentsAndDues() {
  const [dues, setDues] = useState<SupplierDue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierDue | null>(null);
  const [supplierBalance, setSupplierBalance] = useState<SupplierBalance | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<SupplierPaymentHistory | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [purchaseHistory, setPurchaseHistory] = useState<PurchasePaymentHistory | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [paymentForm, setPaymentForm] = useState<PaymentForm>(blankForm);
  const [submitting, setSubmitting] = useState(false);

  const fetchDues = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getSupplierDues({ page, limit: 10 });
      setDues(response.data.data.dues);
      setTotalPages(Math.max(1, response.data.data.pagination.totalPages));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void fetchDues();
  }, [fetchDues]);

  const loadPurchaseHistory = async (purchaseId: string) => {
    if (!purchaseId) {
      setPurchaseHistory(null);
      return;
    }
    try {
      const response = await getPurchasePayments(purchaseId, { limit: 10 });
      setPurchaseHistory(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setPurchaseHistory(null);
    }
  };

  const selectSupplier = async (due: SupplierDue) => {
    try {
      setSelectedSupplier(due);
      setSupplierBalance(null);
      setPaymentHistory(null);
      setPurchases([]);
      setPurchaseHistory(null);
      setPaymentForm(blankForm());
      setDetailLoading(true);
      setError("");
      const [balanceResponse, historyResponse, purchaseResponse] = await Promise.all([
        getSupplierBalance(due.supplier._id),
        getSupplierPayments(due.supplier._id, { limit: 20 }),
        getPurchases({ supplierId: due.supplier._id, page: 1, limit: 100 }),
      ]);
      const openPurchases = purchaseResponse.data.data.purchases.filter(
        (purchase) => outstandingForPurchase(purchase) > 0,
      );
      setSupplierBalance(balanceResponse.data.data);
      setPaymentHistory(historyResponse.data.data);
      setPurchases(openPurchases);
      const firstPurchase = openPurchases[0];
      if (firstPurchase) {
        setPaymentForm((current) => ({ ...current, purchaseId: firstPurchase._id }));
        await loadPurchaseHistory(firstPurchase._id);
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setDetailLoading(false);
    }
  };

  const choosePurchase = async (purchaseId: string) => {
    setPaymentForm((current) => ({ ...current, purchaseId }));
    await loadPurchaseHistory(purchaseId);
  };

  const selectedPurchase = purchases.find(
    (purchase) => purchase._id === paymentForm.purchaseId,
  );
  const selectedOutstanding = selectedPurchase ? outstandingForPurchase(selectedPurchase) : 0;

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSupplier || !selectedPurchase) {
      setError("Select an outstanding purchase before recording a payment.");
      return;
    }
    const amount = Number(paymentForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
      setError("Enter a positive amount with at most two decimal places.");
      return;
    }
    if (amount > selectedOutstanding) {
      setError("A payment cannot exceed this purchase's outstanding balance.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await recordSupplierPayment(selectedPurchase._id, {
        amount,
        paymentMethod: paymentForm.paymentMethod,
        paymentDate: paymentForm.paymentDate,
        ...(paymentForm.referenceNumber.trim()
          ? { referenceNumber: paymentForm.referenceNumber.trim() }
          : {}),
        ...(paymentForm.notes.trim() ? { notes: paymentForm.notes.trim() } : {}),
      });
      setSuccess("Supplier payment recorded as an immutable accounting entry.");
      setPaymentForm((current) => ({ ...blankForm(), purchaseId: current.purchaseId }));
      await Promise.all([fetchDues(), selectSupplier(selectedSupplier)]);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
      <header className="border-b border-[#e5e1d7] pb-6">
        <p className="text-sm text-[#8b887e]">Finance</p>
        <h1 className="font-display text-3xl text-[#0b3522]">Payments &amp; dues</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#77746b]">
          Record settlement against a specific purchase. Payment records are immutable; corrections require a separate accounting entry.
        </p>
      </header>

      {success && <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</div>}
      {error && !loading && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <section className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
        <div className="flex items-center justify-between border-b border-[#e5e1d7] px-5 py-4"><div><h2 className="font-display text-xl text-[#0b3522]">Supplier outstanding balances</h2><p className="mt-1 text-sm text-[#77746b]">Suppliers with an amount still payable.</p></div><WalletCards className="text-[#0F5132]" size={22} /></div>
        {loading ? <div className="p-12 text-center text-sm text-[#77746b]">Loading outstanding balances…</div> : dues.length === 0 ? <div className="p-12 text-center"><BadgeIndianRupee className="mx-auto text-[#b5b0a4]" /><p className="mt-3 font-medium text-[#0b3522]">No outstanding supplier balances</p><p className="mt-1 text-sm text-[#77746b]">Open purchase dues will appear here.</p></div> : <>
          <div className="overflow-x-auto"><table className="w-full min-w-185 text-left text-sm"><thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]"><tr><th className="px-5 py-4">Supplier</th><th className="px-5 py-4">Purchases</th><th className="px-5 py-4 text-right">Purchased</th><th className="px-5 py-4 text-right">Paid</th><th className="px-5 py-4 text-right">Outstanding</th><th className="px-5 py-4" /></tr></thead><tbody className="divide-y divide-[#eeeae1]">{dues.map((due) => <tr key={due.supplier._id} className={`transition hover:bg-[#fbfaf7] ${selectedSupplier?.supplier._id === due.supplier._id ? "bg-[#f7f6f2]" : ""}`}><td className="px-5 py-4"><p className="font-medium text-[#0b3522]">{due.supplier.name}</p><p className="mt-1 text-xs text-[#77746b]">{due.supplier.phone}</p></td><td className="px-5 py-4 text-[#555248]">{due.purchaseCount}</td><td className="whitespace-nowrap px-5 py-4 text-right text-[#555248]">{formatCurrency(due.totalPurchased)}</td><td className="whitespace-nowrap px-5 py-4 text-right text-[#555248]">{formatCurrency(due.totalPaid)}</td><td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-amber-700">{formatCurrency(due.outstandingAmount)}</td><td className="px-5 py-4"><button type="button" onClick={() => void selectSupplier(due)} className="inline-flex items-center gap-1 text-sm font-medium text-[#0F5132] hover:text-[#0b3522]">Manage <ArrowRight size={16} /></button></td></tr>)}</tbody></table></div>
          <div className="border-t border-[#e5e1d7] px-5 py-4"><Pagination page={page} totalPages={totalPages} setPage={setPage} /></div>
        </>}
      </section>

      {selectedSupplier && <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(20rem,.85fr)]">
        <div className="space-y-6">
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-sm text-[#8b887e]">Supplier account</p><h2 className="font-display text-2xl text-[#0b3522]">{selectedSupplier.supplier.name}</h2><p className="mt-1 text-sm text-[#77746b]">{selectedSupplier.supplier.phone}</p></div><Landmark className="text-[#0F5132]" size={25} /></div>
            {detailLoading ? <p className="mt-6 text-sm text-[#77746b]">Loading account details…</p> : supplierBalance && <div className="mt-6 grid gap-4 sm:grid-cols-3"><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Purchased</p><p className="mt-1 font-semibold text-[#0b3522]">{formatCurrency(supplierBalance.totals.totalPurchased)}</p></div><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Paid</p><p className="mt-1 font-semibold text-[#0F5132]">{formatCurrency(supplierBalance.totals.totalPaid)}</p></div><div><p className="text-xs uppercase tracking-wide text-[#77746b]">Outstanding</p><p className="mt-1 font-semibold text-amber-700">{formatCurrency(supplierBalance.totals.outstandingAmount)}</p></div></div>}
          </article>

          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2"><CreditCard size={20} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Record payment</h2></div>
            <form className="mt-5 grid gap-4" onSubmit={(event) => void submitPayment(event)}>
              <label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">OUTSTANDING PURCHASE</span><select required value={paymentForm.purchaseId} onChange={(event) => void choosePurchase(event.target.value)} className="input-luxury w-full"><option value="">Select a purchase</option>{purchases.map((purchase) => <option key={purchase._id} value={purchase._id}>#{purchase._id.slice(-7).toUpperCase()} · {formatDate(purchase.purchaseDate)} · {formatCurrency(outstandingForPurchase(purchase))} due</option>)}</select></label>
              {selectedPurchase && <p className="rounded-lg bg-[#f7f6f2] px-3 py-2 text-sm text-[#555248]">Selected purchase outstanding: <strong className="text-[#0b3522]">{formatCurrency(selectedOutstanding)}</strong></p>}
              <div className="grid gap-4 sm:grid-cols-2"><label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">AMOUNT (₹)</span><input required min="0.01" max={selectedOutstanding || undefined} step="0.01" inputMode="decimal" type="number" value={paymentForm.amount} onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))} className="input-luxury w-full" /></label><label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">METHOD</span><select value={paymentForm.paymentMethod} onChange={(event) => setPaymentForm((current) => ({ ...current, paymentMethod: event.target.value as SupplierPaymentMethod }))} className="input-luxury w-full">{supplierPaymentMethods.map((method) => <option key={method} value={method}>{paymentMethodLabel(method)}</option>)}</select></label></div>
              <div className="grid gap-4 sm:grid-cols-2"><label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">PAYMENT DATE</span><input required type="date" value={paymentForm.paymentDate} onChange={(event) => setPaymentForm((current) => ({ ...current, paymentDate: event.target.value }))} className="input-luxury w-full" /></label><label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">REFERENCE (OPTIONAL)</span><input maxLength={120} value={paymentForm.referenceNumber} onChange={(event) => setPaymentForm((current) => ({ ...current, referenceNumber: event.target.value }))} className="input-luxury w-full" /></label></div>
              <label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">NOTES (OPTIONAL)</span><textarea maxLength={1000} value={paymentForm.notes} onChange={(event) => setPaymentForm((current) => ({ ...current, notes: event.target.value }))} className="input-luxury min-h-20 w-full" /></label>
              <button disabled={submitting || !selectedPurchase} className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50">{submitting ? "Recording…" : "Record immutable payment"}</button>
            </form>
          </article>
        </div>

        <div className="space-y-6">
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5"><div className="flex items-center gap-2"><FileClock size={19} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Supplier payment history</h2></div>{detailLoading ? <p className="mt-5 text-sm text-[#77746b]">Loading payment history…</p> : !paymentHistory || paymentHistory.payments.length === 0 ? <p className="mt-5 text-sm text-[#77746b]">No subsequent payments have been recorded yet.</p> : <ul className="mt-5 divide-y divide-[#eeeae1]">{paymentHistory.payments.map((payment) => <li key={payment._id} className="py-3"><div className="flex justify-between gap-3"><div><p className="font-medium text-[#0b3522]">{formatCurrency(payment.amount)}</p><p className="mt-1 text-xs text-[#77746b]">{paymentMethodLabel(payment.paymentMethod)} · {formatDate(payment.paymentDate)}</p></div><p className="text-right text-xs text-[#77746b]">Balance after<br /><span className="font-medium text-[#0b3522]">{formatCurrency(payment.balanceAfter)}</span></p></div>{payment.referenceNumber && <p className="mt-1 text-xs text-[#77746b]">Ref: {payment.referenceNumber}</p>}</li>)}</ul>}</article>

          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5"><div className="flex items-center gap-2"><ReceiptText size={19} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Selected purchase history</h2></div>{!paymentForm.purchaseId ? <p className="mt-5 text-sm text-[#77746b]">Select a purchase to inspect its settlement history.</p> : !purchaseHistory ? <p className="mt-5 text-sm text-[#77746b]">Loading purchase history…</p> : <><p className="mt-4 text-sm text-[#555248]">Outstanding: <strong className="text-[#0b3522]">{formatCurrency(purchaseHistory.purchase.outstandingAmount)}</strong></p>{purchaseHistory.dataQuality.unrecordedInitialPayment > 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{formatCurrency(purchaseHistory.dataQuality.unrecordedInitialPayment)} was paid on a legacy purchase without a payment record. Its method/date were not inferred.</p>}{purchaseHistory.payments.length === 0 ? <p className="mt-4 text-sm text-[#77746b]">No subsequent payment records.</p> : <ul className="mt-4 space-y-2">{purchaseHistory.payments.map((payment) => <li key={payment._id} className="flex justify-between gap-3 text-sm"><span className="text-[#555248]">{formatDate(payment.paymentDate)} · {paymentMethodLabel(payment.paymentMethod)}</span><strong className="text-[#0b3522]">{formatCurrency(payment.amount)}</strong></li>)}</ul>}</>}</article>
        </div>
      </section>}
    </div>
  );
}

export default PaymentsAndDues;
