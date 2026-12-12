import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Coins,
  HandCoins,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  getExpenseBreakdownReport,
  getInventoryValuationReport,
  getProductPerformanceReport,
  getProfitAndLossReport,
  getSalesBreakdownReport,
  type ExpenseBreakdownReport,
  type InventoryValuationReport,
  type ProductPerformanceReport,
  type ProfitAndLossReport,
  type ReportFilters,
  type ReportPeriod,
  type SalesBreakdownReport,
} from "../../api/reports";

const formatCurrency = (amount: number | null) =>
  amount === null
    ? "Unavailable"
    : new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);

const today = () => new Date().toISOString().slice(0, 10);
const currentMonth = () => new Date().toISOString().slice(0, 7);

const getErrorMessage = (error: unknown) => {
  const value = error as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return value.response?.data?.message || value.message || "Unable to load the report";
};

function Reports() {
  const [period, setPeriod] = useState<ReportPeriod>("monthly");
  const [date, setDate] = useState(today());
  const [month, setMonth] = useState(currentMonth());
  const [startDate, setStartDate] = useState(today());
  const [endDate, setEndDate] = useState(today());
  const [report, setReport] = useState<ProfitAndLossReport | null>(null);
  const [salesBreakdown, setSalesBreakdown] = useState<SalesBreakdownReport | null>(null);
  const [expenseBreakdown, setExpenseBreakdown] = useState<ExpenseBreakdownReport | null>(null);
  const [productPerformance, setProductPerformance] = useState<ProductPerformanceReport | null>(null);
  const [inventoryValuation, setInventoryValuation] = useState<InventoryValuationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const filters: ReportFilters = {
        period,
        ...(period === "daily" ? { date } : {}),
        ...(period === "monthly" ? { month } : {}),
        ...(period === "custom" ? { startDate, endDate } : {}),
        timezone: "Asia/Kolkata",
      };
      const [profitAndLoss, sales, expenses, products, inventory] = await Promise.all([
        getProfitAndLossReport(filters),
        getSalesBreakdownReport(filters),
        getExpenseBreakdownReport(filters),
        getProductPerformanceReport(filters),
        getInventoryValuationReport(),
      ]);
      setReport(profitAndLoss);
      setSalesBreakdown(sales);
      setExpenseBreakdown(expenses);
      setProductPerformance(products);
      setInventoryValuation(inventory);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [date, endDate, month, period, startDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const submitFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (period === "custom" && startDate > endDate) {
      setError("The custom start date cannot be after the end date.");
      return;
    }
    void loadReport();
  };

  const grossMargin = useMemo(() => {
    if (!report || report.totals.grossProfit === null || report.totals.totalRevenue <= 0) {
      return null;
    }
    return (report.totals.grossProfit / report.totals.totalRevenue) * 100;
  }, [report]);

  const hasDataQualityIssue = Boolean(
    report?.dataQuality.incompleteCostSnapshots.impact ||
    report?.dataQuality.unattributableHistoricalOnlineDeliveries.count ||
    report?.dataQuality.excludedDeliveredButUnpaidOnlineOrders ||
    report?.dataQuality.excludedRefundedOnlineOrders,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[#e5e1d7] pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm text-[#8b887e]">Finance</p>
          <h1 className="font-display text-3xl text-[#0b3522]">Reports &amp; analytics</h1>
          <p className="mt-1 max-w-3xl text-sm text-[#77746b]">
            Profit and loss uses immutable sales-cost snapshots and clearly flags records where historical valuation is incomplete.
          </p>
        </div>
        <button type="button" onClick={() => void loadReport()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#e5e1d7] bg-white px-4 py-2.5 text-sm font-medium text-[#0F5132] transition hover:bg-[#f7f6f2] disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </header>

      <form onSubmit={submitFilters} className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(12rem,.8fr)_minmax(12rem,1fr)_auto] lg:items-end">
          <label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">REPORTING PERIOD</span><select value={period} onChange={(event) => setPeriod(event.target.value as ReportPeriod)} className="input-luxury w-full"><option value="daily">Daily</option><option value="monthly">Monthly</option><option value="custom">Custom range</option></select></label>
          {period === "daily" && <label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">DATE</span><input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="input-luxury w-full" /></label>}
          {period === "monthly" && <label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">MONTH</span><input required type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="input-luxury w-full" /></label>}
          {period === "custom" && <div className="grid gap-4 sm:grid-cols-2"><label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">START DATE</span><input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="input-luxury w-full" /></label><label><span className="mb-2 block text-xs font-medium tracking-[0.12em] text-[#77746b]">END DATE</span><input required type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} className="input-luxury w-full" /></label></div>}
          <button className="btn-primary h-11 disabled:opacity-50" disabled={loading}>{loading ? "Loading…" : "Apply period"}</button>
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-[#77746b]"><CalendarDays size={14} /> Accounting timezone: Asia/Kolkata</p>
      </form>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading && !report ? <div className="rounded-xl border border-[#e5e1d7] bg-white p-12 text-center text-sm text-[#77746b]">Loading profit and loss report…</div> : report && <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5"><p className="flex items-center gap-2 text-sm text-[#77746b]"><CircleDollarSign size={17} /> Total revenue</p><p className="mt-3 text-2xl font-semibold text-[#0b3522]">{formatCurrency(report.totals.totalRevenue)}</p><p className="mt-1 text-xs text-[#77746b]">POS {formatCurrency(report.totals.posRevenue)} · Online {formatCurrency(report.totals.onlineRevenue)}</p></article>
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5"><p className="flex items-center gap-2 text-sm text-[#77746b]"><Coins size={17} /> Cost of goods sold</p><p className={`mt-3 text-2xl font-semibold ${report.totals.totalCogs === null ? "text-amber-700" : "text-[#0b3522]"}`}>{formatCurrency(report.totals.totalCogs)}</p><p className="mt-1 text-xs text-[#77746b]">Historical snapshot basis</p></article>
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5"><p className="flex items-center gap-2 text-sm text-[#77746b]"><TrendingUp size={17} /> Gross profit</p><p className={`mt-3 text-2xl font-semibold ${report.totals.grossProfit === null ? "text-amber-700" : "text-[#0F5132]"}`}>{formatCurrency(report.totals.grossProfit)}</p><p className="mt-1 text-xs text-[#77746b]">Margin {grossMargin === null ? "unavailable" : `${grossMargin.toFixed(1)}%`}</p></article>
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5"><p className="flex items-center gap-2 text-sm text-[#77746b]"><HandCoins size={17} /> Net profit</p><p className={`mt-3 text-2xl font-semibold ${report.totals.netProfit === null ? "text-amber-700" : "text-[#0F5132]"}`}>{formatCurrency(report.totals.netProfit)}</p><p className="mt-1 text-xs text-[#77746b]">After {formatCurrency(report.totals.operatingExpenses)} expenses</p></article>
        </section>

        <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="flex items-center gap-2 text-sm text-[#77746b]">
                <TrendingDown size={17} /> Inventory losses
              </p>
              <p className={`mt-2 text-2xl font-semibold ${report.totals.inventoryLosses === null ? "text-amber-700" : "text-[#b45309]"}`}>
                {formatCurrency(report.totals.inventoryLosses)}
              </p>
              <p className="mt-1 text-xs text-[#77746b]">
                Damage, wastage, theft and other explicitly classified outgoing losses.
              </p>
            </div>
            <p className="text-sm text-[#77746b]">
              {report.dataQuality.recordCounts.inventoryLosses} adjustment{report.dataQuality.recordCounts.inventoryLosses === 1 ? "" : "s"} in this period
            </p>
          </div>
        </section>

        {report.dataQuality.incompleteInventoryLossSnapshots.impact && <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6"><div className="flex gap-3"><AlertTriangle className="mt-0.5 shrink-0 text-amber-700" size={21} /><div><h2 className="font-display text-xl text-amber-900">Inventory-loss data requires attention</h2><p className="mt-2 text-sm text-amber-900">{report.dataQuality.incompleteInventoryLossSnapshots.impact}</p></div></div></section>}

        {hasDataQualityIssue && <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6"><div className="flex gap-3"><AlertTriangle className="mt-0.5 shrink-0 text-amber-700" size={21} /><div><h2 className="font-display text-xl text-amber-900">Data-quality warnings</h2>{report.dataQuality.incompleteCostSnapshots.impact && <p className="mt-2 text-sm text-amber-900">{report.dataQuality.incompleteCostSnapshots.impact}</p>}{report.dataQuality.excludedDeliveredButUnpaidOnlineOrders > 0 && <p className="mt-2 text-sm text-amber-900">{report.dataQuality.excludedDeliveredButUnpaidOnlineOrders} delivered online order(s) without a confirmed payment were excluded from revenue.</p>}{report.dataQuality.excludedRefundedOnlineOrders > 0 && <p className="mt-2 text-sm text-amber-900">{report.dataQuality.excludedRefundedOnlineOrders} delivered refunded online order(s) were excluded from revenue.</p>}{report.dataQuality.unattributableHistoricalOnlineDeliveries.count > 0 && <p className="mt-2 text-sm text-amber-900">{report.dataQuality.unattributableHistoricalOnlineDeliveries.count} delivered online order(s) have no delivered-at timestamp and cannot be assigned to this period.</p>}</div></div></section>}

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7"><div className="flex items-center gap-2"><BarChart3 size={21} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Revenue &amp; expense breakdown</h2></div><dl className="mt-6 divide-y divide-[#eeeae1]"><div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#555248]">POS revenue</dt><dd className="font-medium text-[#0b3522]">{formatCurrency(report.totals.posRevenue)}</dd></div><div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#555248]">Online revenue</dt><dd className="font-medium text-[#0b3522]">{formatCurrency(report.totals.onlineRevenue)}</dd></div><div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#555248]">Operating expenses</dt><dd className="font-medium text-[#0b3522]">{formatCurrency(report.totals.operatingExpenses)}</dd></div><div className="flex justify-between gap-4 py-3 text-sm"><dt className="font-semibold text-[#0b3522]">Gross profit</dt><dd className="font-semibold text-[#0F5132]">{formatCurrency(report.totals.grossProfit)}</dd></div><div className="flex justify-between gap-4 py-3 text-sm"><dt className="font-semibold text-[#0b3522]">Net profit</dt><dd className="font-semibold text-[#0F5132]">{formatCurrency(report.totals.netProfit)}</dd></div></dl></article>
          <aside className="rounded-xl border border-[#e5e1d7] bg-white p-5"><h2 className="font-display text-xl text-[#0b3522]">Period activity</h2><dl className="mt-5 space-y-4 text-sm"><div><dt className="text-[#77746b]">Period</dt><dd className="mt-1 font-medium text-[#0b3522]">{report.period.startDate} — {report.period.endDate}</dd></div><div><dt className="text-[#77746b]">POS sales</dt><dd className="mt-1 font-medium text-[#0b3522]">{report.dataQuality.recordCounts.posSales}</dd></div><div><dt className="text-[#77746b]">Online orders</dt><dd className="mt-1 font-medium text-[#0b3522]">{report.dataQuality.recordCounts.onlineOrders}</dd></div><div><dt className="text-[#77746b]">Expense records</dt><dd className="mt-1 font-medium text-[#0b3522]">{report.dataQuality.recordCounts.expenses}</dd></div></dl></aside>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2"><BarChart3 size={21} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Sales channels</h2></div>
            {salesBreakdown ? <div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-lg bg-[#f7f6f2] p-4"><p className="text-sm text-[#77746b]">POS</p><p className="mt-2 text-xl font-semibold text-[#0b3522]">{formatCurrency(salesBreakdown.channels.pos.revenue)}</p><p className="mt-1 text-xs text-[#77746b]">{salesBreakdown.channels.pos.transactions} sale(s) · {salesBreakdown.channels.pos.units} unit(s)</p></div><div className="rounded-lg bg-[#f7f6f2] p-4"><p className="text-sm text-[#77746b]">Online</p><p className="mt-2 text-xl font-semibold text-[#0b3522]">{formatCurrency(salesBreakdown.channels.online.revenue)}</p><p className="mt-1 text-xs text-[#77746b]">{salesBreakdown.channels.online.transactions} order(s) · {salesBreakdown.channels.online.units} unit(s)</p></div></div> : <p className="mt-5 text-sm text-[#77746b]">Sales breakdown is unavailable for this period.</p>}
          </article>
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2"><HandCoins size={21} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Expense categories</h2></div>
            {!expenseBreakdown || expenseBreakdown.categories.length === 0 ? <p className="mt-5 text-sm text-[#77746b]">No operating expenses are recorded for this period.</p> : <ul className="mt-5 divide-y divide-[#eeeae1]">{expenseBreakdown.categories.map((item) => <li key={item.category} className="flex items-center justify-between gap-4 py-3 text-sm"><span className="text-[#555248]">{item.category.toLowerCase().split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ")} <span className="text-xs text-[#99958b]">({item.count})</span></span><strong className="text-[#0b3522]">{formatCurrency(item.amount)}</strong></li>)}</ul>}
          </article>
          <article className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2"><TrendingDown size={21} className="text-[#b45309]" /><h2 className="font-display text-xl text-[#0b3522]">Inventory loss breakdown</h2></div>
            {!expenseBreakdown || expenseBreakdown.inventoryLosses.count === 0 ? <p className="mt-5 text-sm text-[#77746b]">No classified inventory losses are recorded for this period.</p> : <><p className="mt-5 text-sm text-[#77746b]">Shown separately from operating expenses to avoid double-counting.</p><ul className="mt-3 divide-y divide-[#eeeae1]">{expenseBreakdown.inventoryLosses.categories.map((item) => <li key={item.reason} className="flex items-center justify-between gap-4 py-3 text-sm"><span className="text-[#555248]">{item.reason.toLowerCase().split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ")} <span className="text-xs text-[#99958b]">({item.count})</span></span><strong className="text-[#b45309]">{formatCurrency(item.amount)}</strong></li>)}</ul><div className="mt-4 flex items-center justify-between border-t border-[#eeeae1] pt-4 text-sm"><span className="font-medium text-[#0b3522]">Total inventory losses</span><strong className="text-[#b45309]">{formatCurrency(expenseBreakdown.inventoryLosses.totalAmount)}</strong></div>{expenseBreakdown.inventoryLosses.dataQuality.impact && <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{expenseBreakdown.inventoryLosses.dataQuality.impact}</p>}</>}
          </article>
        </section>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,.7fr)]">
          <article className="overflow-hidden rounded-xl border border-[#e5e1d7] bg-white">
            <div className="border-b border-[#e5e1d7] p-5 sm:px-7"><h2 className="font-display text-xl text-[#0b3522]">Product performance</h2><p className="mt-1 text-sm text-[#77746b]">Top variants by recognized revenue in this period.</p></div>
            {!productPerformance || productPerformance.products.length === 0 ? <p className="p-7 text-sm text-[#77746b]">No recognized product performance records for this period.</p> : <div className="overflow-x-auto"><table className="w-full min-w-150 text-left text-sm"><thead className="bg-[#f7f6f2] text-xs uppercase tracking-wide text-[#77746b]"><tr><th className="px-5 py-4 sm:px-7">Product</th><th className="px-5 py-4">Units</th><th className="px-5 py-4 text-right">Revenue</th><th className="px-5 py-4 text-right sm:px-7">Gross profit</th></tr></thead><tbody className="divide-y divide-[#eeeae1]">{productPerformance.products.map((item) => <tr key={`${item.productId}-${item.volume}`}><td className="px-5 py-4 sm:px-7"><p className="font-medium text-[#0b3522]">{item.productName}</p><p className="mt-1 text-xs text-[#77746b]">{item.volume} ml{item.incompleteCostUnits > 0 ? " · incomplete cost data" : ""}</p></td><td className="px-5 py-4 text-[#555248]">{item.units}</td><td className="whitespace-nowrap px-5 py-4 text-right font-medium text-[#0b3522]">{formatCurrency(item.revenue)}</td><td className={`whitespace-nowrap px-5 py-4 text-right font-medium sm:px-7 ${item.grossProfit === null ? "text-amber-700" : "text-[#0F5132]"}`}>{formatCurrency(item.grossProfit)}</td></tr>)}</tbody></table></div>}
            {productPerformance?.dataQuality.impact && <p className="border-t border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-800 sm:px-7">{productPerformance.dataQuality.impact}</p>}
          </article>
          <aside className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7"><div className="flex items-center gap-2"><Coins size={21} className="text-[#0F5132]" /><h2 className="font-display text-xl text-[#0b3522]">Inventory valuation</h2></div>{inventoryValuation ? <><p className="mt-5 text-3xl font-semibold text-[#0b3522]">{formatCurrency(inventoryValuation.totals.total)}</p><p className="mt-1 text-sm text-[#77746b]">Current inventory cost basis</p><dl className="mt-6 space-y-3 text-sm"><div className="flex justify-between gap-3"><dt className="text-[#555248]">Finished goods</dt><dd className="font-medium text-[#0b3522]">{formatCurrency(inventoryValuation.totals.finishedProducts)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#555248]">Raw materials</dt><dd className="font-medium text-[#0b3522]">{formatCurrency(inventoryValuation.totals.rawMaterials)}</dd></div></dl>{!inventoryValuation.totals.isComplete && <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{inventoryValuation.dataQuality.impact || "Some in-stock items have missing valuation."}</p>}</> : <p className="mt-5 text-sm text-[#77746b]">Inventory valuation is unavailable.</p>}</aside>
        </section>

        <section className="rounded-xl border border-[#e5e1d7] bg-white p-5 sm:p-7"><h2 className="font-display text-xl text-[#0b3522]">Accounting basis</h2><ul className="mt-4 space-y-3 text-sm leading-relaxed text-[#555248]"><li>{report.accountingBasis.revenueRecognition}</li><li>{report.accountingBasis.onlineOrderCriteria}</li><li>{report.accountingBasis.cogsBasis}</li><li>{report.accountingBasis.expenseBasis}</li></ul></section>
      </>}
    </div>
  );
}

export default Reports;
