import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Package,
  Tags,
  ShoppingBag,
  Wallet,
  TrendingUp,
  TrendingDown,
  Receipt,
  Warehouse,
  Plus,
  AlertCircle,
  RefreshCw,
  CalendarDays,
} from "lucide-react";

import useCollections from "../../hooks/useCollection";
import useProducts from "../../hooks/useProducts";
import useProfitAndLoss from "../../hooks/useProfitAndLoss";

import type { ReportFilters } from "../../api/reports";

const getLocalDate = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
};

const formatCurrency = (amount: number | null) => {
  if (amount === null) return "Incomplete data";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
};

const formatReportDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function Dashboard() {
  const {
    products,
    totalProducts,
    loading: productsLoading,
  } = useProducts({ limit: 5, sortBy: "newest", includeDrafts: true });

  const { collections, loading: categoriesLoading } = useCollections();

  const [period, setPeriod] = useState<"daily" | "monthly" | "custom">(
    "monthly",
  );

  const [selectedDate, setSelectedDate] = useState(getLocalDate());

  const [selectedMonth, setSelectedMonth] = useState(
    getLocalDate().slice(0, 7),
  );

  const [startDate, setStartDate] = useState(
    `${getLocalDate().slice(0, 7)}-01`,
  );

  const [endDate, setEndDate] = useState(getLocalDate());

  const filters = useMemo<ReportFilters>(() => {
    if (period === "daily") {
      return {
        period,
        date: selectedDate,
        timezone: "Asia/Kolkata",
      };
    }

    if (period === "monthly") {
      return {
        period,
        month: selectedMonth,
        timezone: "Asia/Kolkata",
      };
    }

    return {
      period,
      startDate,
      endDate,
      timezone: "Asia/Kolkata",
    };
  }, [period, selectedDate, selectedMonth, startDate, endDate]);

  const {
    report,
    loading: reportLoading,
    error: reportError,
    refresh,
  } = useProfitAndLoss(filters);

  const activeCategories = collections.filter(
    (category) => category.isActive,
  ).length;

  const stats = [
    {
      label: "Total products",
      value: productsLoading ? "—" : totalProducts,
      description: "Products in your catalogue",
      icon: Package,
      href: "/admin/products",
    },
    {
      label: "Categories",
      value: categoriesLoading ? "—" : collections.length,
      description: `${activeCategories} active categories`,
      icon: Tags,
      href: "/admin/categories",
    },
  ];

  const financialStats = [
    {
      label: "Total revenue",
      value: report ? formatCurrency(report.totals.totalRevenue) : "—",
      description: "POS + delivered online orders",
      icon: TrendingUp,
    },
    {
      label: "Gross profit",
      value: report ? formatCurrency(report.totals.grossProfit) : "—",
      description: "Revenue minus cost of goods sold",
      icon: Wallet,
    },
    {
      label: "Operating expenses",
      value: report ? formatCurrency(report.totals.operatingExpenses) : "—",
      description: "Recorded business expenses",
      icon: Receipt,
    },
    {
      label: "Inventory losses",
      value: report ? formatCurrency(report.totals.inventoryLosses) : "—",
      description: "Damage, wastage, theft and classified losses",
      icon: TrendingDown,
    },
    {
      label: "Net profit",
      value: report ? formatCurrency(report.totals.netProfit) : "—",
      description: "Gross profit minus expenses and inventory losses",
      icon: ShoppingBag,
    },
  ];

  const operations = [
    {
      title: "POS Sales",
      description: "Record and manage in-store sales",
      icon: ShoppingBag,
    },
    {
      title: "Expenses",
      description: "Track business expenses",
      icon: Receipt,
    },
    {
      title: "Inventory",
      description: "Monitor stock and raw materials",
      icon: Warehouse,
    },
  ];

  const incompleteCostCount =
    (report?.dataQuality.incompleteCostSnapshots.posSales.count ?? 0) +
    (report?.dataQuality.incompleteCostSnapshots.onlineOrders.count ?? 0);
  const incompleteInventoryLossCount =
    report?.dataQuality.incompleteInventoryLossSnapshots.count ?? 0;

  return (
    <div className="mx-auto max-w-360 px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-label">Business overview</p>
          <h1
            className="mt-2 text-3xl font-semibold text-[#173a28] sm:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            SHAAN Dashboard
          </h1>
          <p className="mt-2 text-sm text-[#777]">
            An overview of your store, sales and business operations.
          </p>
        </div>

        <Link
          to="/admin/products"
          className="btn-primary flex w-fit items-center gap-2 px-5 py-3"
        >
          <Plus size={16} />
          Add product
        </Link>
      </div>

      {/* Catalogue stats */}
      <div className="grid gap-4 sm:grid-cols-2">
        {stats.map(({ label, value, description, icon: Icon, href }) => (
          <Link
            key={label}
            to={href}
            className="group border border-[#e5e1d7] bg-white p-5 transition-shadow hover:shadow-md"
          >
            <div className="mb-7 flex items-center justify-between">
              <span className="grid h-10 w-10 place-items-center bg-[#0F5132]/8 text-[#0F5132]">
                <Icon size={19} />
              </span>
              <ArrowUpRight
                size={17}
                className="text-[#bbb] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </div>

            <p
              className="text-3xl text-[#173a28]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {value}
            </p>
            <p className="mt-1 text-sm font-medium text-[#444]">{label}</p>
            <p className="mt-1 text-xs text-[#999]">{description}</p>
          </Link>
        ))}
      </div>

      {/* Financial overview */}
      <section className="mt-9">
        <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="section-label">Financial performance</p>
            <h2
              className="mt-2 text-2xl text-[#173a28]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Profit & loss
            </h2>
            <p className="mt-1 text-xs text-[#999]">
              Revenue is recognized according to your accounting rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={period}
              onChange={(event) =>
                setPeriod(event.target.value as typeof period)
              }
              className="border border-[#e5e1d7] bg-white px-3 py-2 text-sm text-[#444] outline-none focus:border-[#0F5132]"
            >
              <option value="daily">Daily</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom range</option>
            </select>

            {period === "daily" && (
              <input
                type="date"
                value={selectedDate}
                max={getLocalDate()}
                onChange={(event) => setSelectedDate(event.target.value)}
                className="border border-[#e5e1d7] bg-white px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            )}

            {period === "monthly" && (
              <input
                type="month"
                value={selectedMonth}
                max={getLocalDate().slice(0, 7)}
                onChange={(event) => setSelectedMonth(event.target.value)}
                className="border border-[#e5e1d7] bg-white px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
              />
            )}

            {period === "custom" && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={startDate}
                  max={endDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="border border-[#e5e1d7] bg-white px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
                <span className="text-xs text-[#999]">to</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  max={getLocalDate()}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="border border-[#e5e1d7] bg-white px-3 py-2 text-sm outline-none focus:border-[#0F5132]"
                />
              </div>
            )}

            <button
              onClick={() => void refresh()}
              disabled={reportLoading}
              title="Refresh report"
              className="grid h-10 w-10 place-items-center border border-[#e5e1d7] bg-white text-[#0F5132] transition-colors hover:bg-[#f5f4ef] disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={reportLoading ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {period === "custom" && startDate > endDate && (
          <p className="mb-4 text-sm text-red-600">
            Start date cannot be after end date.
          </p>
        )}

        {reportError && (
          <div className="mb-5 flex items-start gap-3 border border-red-200 bg-red-50 p-4">
            <AlertCircle size={18} className="mt-0.5 text-red-600" />
            <div className="flex-1">
              <p className="text-sm font-medium text-red-700">
                Could not load financial report
              </p>
              <p className="mt-1 text-xs text-red-600">{reportError}</p>
            </div>
            <button
              onClick={() => void refresh()}
              className="text-xs font-medium text-red-700 underline"
            >
              Retry
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {financialStats.map(({ label, value, description, icon: Icon }) => (
            <div key={label} className="border border-[#e5e1d7] bg-white p-5">
              <div className="mb-6 flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center bg-[#0F5132]/8 text-[#0F5132]">
                  <Icon size={19} />
                </span>
                {reportLoading && (
                  <RefreshCw size={14} className="animate-spin text-[#aaa]" />
                )}
              </div>

              <p
                className={`text-2xl text-[#173a28] ${
                  value === "Incomplete data" ? "text-sm" : ""
                }`}
                style={{ fontFamily: "var(--font-display)" }}
              >
                {value}
              </p>
              <p className="mt-1 text-sm font-medium text-[#444]">{label}</p>
              <p className="mt-1 text-xs text-[#999]">{description}</p>
            </div>
          ))}
        </div>

        {report && (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="border border-[#e5e1d7] bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-[#999]">
                  POS revenue
                </p>
                <p className="mt-2 text-xl text-[#173a28]">
                  {formatCurrency(report.totals.posRevenue)}
                </p>
                <p className="mt-1 text-xs text-[#999]">
                  {`${report.dataQuality.recordCounts.posSales} ${
                    report.dataQuality.recordCounts.posSales === 1
                      ? "sale"
                      : "sales"
                  }`}
                </p>
              </div>

              <div className="border border-[#e5e1d7] bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-[#999]">
                  Online revenue
                </p>
                <p className="mt-2 text-xl text-[#173a28]">
                  {formatCurrency(report.totals.onlineRevenue)}
                </p>
                <p className="mt-1 text-xs text-[#999]">
                  {report.dataQuality.recordCounts.onlineOrders} delivered
                  orders
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#999]">
              <span>
                <CalendarDays size={13} className="mr-1 inline" />
                {formatReportDate(report.period.startDate)} –{" "}
                {formatReportDate(report.period.endDate)}
              </span>
              <span>Timezone: {report.period.timezone}</span>
            </div>

            {(incompleteCostCount > 0 ||
              incompleteInventoryLossCount > 0 ||
              report.dataQuality.unattributableHistoricalOnlineDeliveries
                .count > 0) && (
              <div className="mt-4 flex items-start gap-3 border border-amber-200 bg-amber-50 p-4">
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0 text-amber-700"
                />
                <div>
                  <p className="text-sm font-medium text-amber-800">
                    Financial data requires attention
                  </p>

                  {incompleteCostCount > 0 && (
                    <p className="mt-1 text-xs leading-5 text-amber-700">
                      {incompleteCostCount} sales/orders have incomplete cost
                      snapshots. Gross profit and net profit cannot be
                      calculated reliably.
                    </p>
                  )}

                  {incompleteInventoryLossCount > 0 && (
                    <p className="mt-1 text-xs leading-5 text-amber-700">
                      {incompleteInventoryLossCount} classified inventory loss
                      {incompleteInventoryLossCount === 1 ? " has" : "es have"}{" "}
                      no immutable cost snapshot. Inventory losses and net profit
                      are unavailable rather than valued from current stock costs.
                    </p>
                  )}

                  {report.dataQuality.unattributableHistoricalOnlineDeliveries
                    .count > 0 && (
                    <p className="mt-1 text-xs leading-5 text-amber-700">
                      {
                        report.dataQuality
                          .unattributableHistoricalOnlineDeliveries.count
                      }{" "}
                      historical delivered orders have no delivery date and are
                      excluded from period reporting.
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {!report && !reportLoading && !reportError && (
          <p className="mt-4 text-sm text-[#999]">No report data available.</p>
        )}
      </section>

      {/* Recent products and quick actions */}
      <div className="mt-9 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section className="border border-[#e5e1d7] bg-white">
          <div className="flex items-center justify-between border-b border-[#eeeae1] px-5 py-4">
            <div>
              <h2
                className="text-xl text-[#173a28]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Recently added
              </h2>
              <p className="mt-1 text-xs text-[#999]">
                Your latest catalogue items
              </p>
            </div>

            <Link
              to="/admin/products"
              className="text-xs font-medium uppercase tracking-[0.12em] text-[#0F5132] hover:text-[#c9a227]"
            >
              View all
            </Link>
          </div>

          <div className="divide-y divide-[#f0ede6]">
            {productsLoading ? (
              <p className="px-5 py-10 text-center text-sm text-[#888]">
                Loading products...
              </p>
            ) : products.length > 0 ? (
              products.map((product) => (
                <div
                  key={product._id}
                  className="flex items-center gap-3 px-5 py-3.5"
                >
                  <div className="h-11 w-10 shrink-0 overflow-hidden bg-[#f3f0e8]">
                    {product.images[0] && (
                      <img
                        src={product.images[0].url}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#333]">
                      {product.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#999]">
                      {product.category.name} · {product.gender}
                    </p>
                  </div>

                  <span
                    className={
                      product.isPublished
                        ? "bg-emerald-50 px-2 py-1 text-[0.63rem] font-medium text-[#0F5132]"
                        : "bg-[#f5f2eb] px-2 py-1 text-[0.63rem] font-medium text-[#888]"
                    }
                  >
                    {product.isPublished ? "Published" : "Draft"}
                  </span>
                </div>
              ))
            ) : (
              <p className="px-5 py-10 text-center text-sm text-[#888]">
                No products yet. Add your first fragrance to begin.
              </p>
            )}
          </div>
        </section>

        <section className="border border-[#e5e1d7] bg-[#173a28] p-6 text-white">
          <p className="text-[0.65rem] tracking-[0.18em] text-[#c9a227]">
            QUICK ACTIONS
          </p>

          <h2
            className="mt-3 text-2xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Manage your store
          </h2>

          <p className="mt-3 text-sm leading-6 text-white/65">
            Keep your catalogue organised and your operations moving.
          </p>

          <div className="mt-7 space-y-3">
            <Link
              to="/admin/products"
              className="flex items-center justify-between border border-white/15 px-4 py-3 text-sm hover:border-[#c9a227]"
            >
              <span>Manage products</span>
              <ArrowUpRight size={16} />
            </Link>

            <Link
              to="/admin/categories"
              className="flex items-center justify-between border border-white/15 px-4 py-3 text-sm hover:border-[#c9a227]"
            >
              <span>Manage categories</span>
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </section>
      </div>

      {/* Operations preview */}
      <section className="mt-9">
        <div className="mb-4">
          <p className="section-label">Business operations</p>
          <h2
            className="mt-2 text-2xl text-[#173a28]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Your business at a glance
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {operations.map(({ title, description, icon: Icon }) => (
            <div key={title} className="border border-[#e5e1d7] bg-white p-5">
              <span className="grid h-10 w-10 place-items-center bg-[#0F5132]/8 text-[#0F5132]">
                <Icon size={19} />
              </span>
              <h3 className="mt-5 text-sm font-semibold text-[#333]">
                {title}
              </h3>
              <p className="mt-1 text-xs leading-5 text-[#999]">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
