import { Types } from "mongoose";

import { Expense } from "../models/expense.model.js";
import { Order } from "../models/order.model.js";
import { Sale } from "../models/sale.model.js";
import { ApiError } from "../utils/ApiError.js";

type ReportPeriod = "daily" | "monthly" | "custom";

interface ProfitAndLossReportInput {
  period?: string;
  date?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  timezone?: string;
}

interface ReportRange {
  period: ReportPeriod;
  timezone: string;
  startDate: string;
  endDate: string;
  startAt: Date;
  endAtExclusive: Date;
}

interface MonetarySummary {
  documentCount: number;
  revenuePaise: number;
  knownCogsPaise: number;
  costedDocumentCount: number;
  incompleteCostDocumentCount: number;
}

interface SummaryFacet {
  summary: MonetarySummary[];
  incompleteCostSamples: Array<{ _id: Types.ObjectId }>;
}

interface ExpenseSummary {
  totalPaise: number;
  documentCount: number;
}

const MONGO_NUMERIC_TYPES = ["double", "int", "long", "decimal"];
const DEFAULT_TIMEZONE = "Asia/Kolkata";
const SAMPLE_LIMIT = 25;

const toPaise = (amount: number) => Math.round(amount * 100);
const fromPaise = (paise: number) => paise / 100;

const requireValidDate = (value: string, fieldName: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new ApiError(400, `${fieldName} must use YYYY-MM-DD format`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new ApiError(400, `${fieldName} is not a valid calendar date`);
  }

  return { year, month, day };
};

const validateTimeZone = (timeZone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
  } catch {
    throw new ApiError(400, "Invalid IANA timezone");
  }
};

const getTimeZoneOffsetMs = (instant: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);

  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  ) as Record<string, number>;

  const formattedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return formattedAsUtc - instant.getTime();
};

const zonedMidnightToUtc = (
  year: number,
  month: number,
  day: number,
  timeZone: string
) => {
  const utcMidnight = Date.UTC(year, month - 1, day);
  const firstOffset = getTimeZoneOffsetMs(new Date(utcMidnight), timeZone);
  const firstCandidate = utcMidnight - firstOffset;
  const correctedOffset = getTimeZoneOffsetMs(
    new Date(firstCandidate),
    timeZone
  );

  return new Date(utcMidnight - correctedOffset);
};

const nextCalendarDate = (year: number, month: number, day: number) => {
  const next = new Date(Date.UTC(year, month - 1, day + 1));

  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };
};

const formatDate = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const buildReportRange = (input: ProfitAndLossReportInput): ReportRange => {
  const timezone = input.timezone ?? DEFAULT_TIMEZONE;
  validateTimeZone(timezone);

  if (
    input.period !== "daily" &&
    input.period !== "monthly" &&
    input.period !== "custom"
  ) {
    throw new ApiError(400, "period must be daily, monthly, or custom");
  }

  if (input.period === "daily") {
    if (!input.date) {
      throw new ApiError(400, "date is required for a daily report");
    }

    const start = requireValidDate(input.date, "date");
    const end = nextCalendarDate(start.year, start.month, start.day);

    return {
      period: "daily",
      timezone,
      startDate: formatDate(start.year, start.month, start.day),
      endDate: formatDate(start.year, start.month, start.day),
      startAt: zonedMidnightToUtc(start.year, start.month, start.day, timezone),
      endAtExclusive: zonedMidnightToUtc(end.year, end.month, end.day, timezone),
    };
  }

  if (input.period === "monthly") {
    const monthMatch = input.month && /^(\d{4})-(\d{2})$/.exec(input.month);

    if (!monthMatch) {
      throw new ApiError(400, "month is required in YYYY-MM format for a monthly report");
    }

    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);

    if (month < 1 || month > 12) {
      throw new ApiError(400, "month must be a valid calendar month");
    }

    const nextMonth = new Date(Date.UTC(year, month, 1));
    const lastDayOfMonth = new Date(Date.UTC(year, month, 0));

    return {
      period: "monthly",
      timezone,
      startDate: formatDate(year, month, 1),
      endDate: formatDate(
        lastDayOfMonth.getUTCFullYear(),
        lastDayOfMonth.getUTCMonth() + 1,
        lastDayOfMonth.getUTCDate()
      ),
      startAt: zonedMidnightToUtc(year, month, 1, timezone),
      endAtExclusive: zonedMidnightToUtc(
        nextMonth.getUTCFullYear(),
        nextMonth.getUTCMonth() + 1,
        1,
        timezone
      ),
    };
  }

  if (!input.startDate || !input.endDate) {
    throw new ApiError(400, "startDate and endDate are required for a custom report");
  }

  const start = requireValidDate(input.startDate, "startDate");
  const end = requireValidDate(input.endDate, "endDate");

  if (
    Date.UTC(start.year, start.month - 1, start.day) >
    Date.UTC(end.year, end.month - 1, end.day)
  ) {
    throw new ApiError(400, "startDate cannot be after endDate");
  }

  const endExclusive = nextCalendarDate(end.year, end.month, end.day);

  return {
    period: "custom",
    timezone,
    startDate: formatDate(start.year, start.month, start.day),
    endDate: formatDate(end.year, end.month, end.day),
    startAt: zonedMidnightToUtc(start.year, start.month, start.day, timezone),
    endAtExclusive: zonedMidnightToUtc(
      endExclusive.year,
      endExclusive.month,
      endExclusive.day,
      timezone
    ),
  };
};

const buildRevenueAndCostPipeline = (
  dateField: "createdAt" | "deliveredAt",
  range: ReportRange,
  additionalMatch: Record<string, unknown> = {}
) => {
  const hasCostSnapshot = {
    $in: [{ $type: "$totalCost" }, MONGO_NUMERIC_TYPES],
  };

  return [
    {
      $match: {
        ...additionalMatch,
        [dateField]: { $gte: range.startAt, $lt: range.endAtExclusive },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              documentCount: { $sum: 1 },
              revenuePaise: {
                $sum: { $round: [{ $multiply: ["$totalAmount", 100] }, 0] },
              },
              knownCogsPaise: {
                $sum: {
                  $cond: [
                    hasCostSnapshot,
                    { $round: [{ $multiply: ["$totalCost", 100] }, 0] },
                    0,
                  ],
                },
              },
              costedDocumentCount: {
                $sum: { $cond: [hasCostSnapshot, 1, 0] },
              },
              incompleteCostDocumentCount: {
                $sum: { $cond: [hasCostSnapshot, 0, 1] },
              },
            },
          },
        ],
        incompleteCostSamples: [
          { $match: { $expr: { $not: [hasCostSnapshot] } } },
          { $project: { _id: 1 } },
          { $limit: SAMPLE_LIMIT },
        ],
      },
    },
  ];
};

const emptySummary: MonetarySummary = {
  documentCount: 0,
  revenuePaise: 0,
  knownCogsPaise: 0,
  costedDocumentCount: 0,
  incompleteCostDocumentCount: 0,
};

const getSummary = (result: SummaryFacet | undefined) =>
  result?.summary[0] ?? emptySummary;

const getSampleIds = (result: SummaryFacet | undefined) =>
  (result?.incompleteCostSamples ?? []).map((document) => document._id.toString());

export const getProfitAndLossReport = async (
  input: ProfitAndLossReportInput
) => {
  const range = buildReportRange(input);
  const onlineOrderMatch = {
    orderStatus: "delivered",
    paymentStatus: { $ne: "refunded" },
  };

  const [
    posResult,
    onlineResult,
    expenseResult,
    refundedOnlineOrders,
    unattributableOrderCount,
    unattributableOrderSamples,
  ] = await Promise.all([
      Sale.aggregate<SummaryFacet>(
        buildRevenueAndCostPipeline("createdAt", range)
      ),
      Order.aggregate<SummaryFacet>(
        buildRevenueAndCostPipeline("deliveredAt", range, onlineOrderMatch)
      ),
      Expense.aggregate<ExpenseSummary>([
        {
          $match: {
            expenseDate: { $gte: range.startAt, $lt: range.endAtExclusive },
          },
        },
        {
          $group: {
            _id: null,
            totalPaise: {
              $sum: { $round: [{ $multiply: ["$amount", 100] }, 0] },
            },
            documentCount: { $sum: 1 },
          },
        },
      ]),
      Order.countDocuments({
        orderStatus: "delivered",
        paymentStatus: "refunded",
        deliveredAt: { $gte: range.startAt, $lt: range.endAtExclusive },
      }),
      Order.countDocuments({
        orderStatus: "delivered",
        paymentStatus: { $ne: "refunded" },
        deliveredAt: { $exists: false },
      }),
      Order.find({
        orderStatus: "delivered",
        paymentStatus: { $ne: "refunded" },
        deliveredAt: { $exists: false },
      })
        .select("_id")
        .limit(SAMPLE_LIMIT)
        .lean(),
    ]);

  const posSummary = getSummary(posResult[0]);
  const onlineSummary = getSummary(onlineResult[0]);
  const expenses = expenseResult[0] ?? { totalPaise: 0, documentCount: 0 };

  const posRevenue = fromPaise(Math.round(posSummary.revenuePaise));
  const onlineRevenue = fromPaise(Math.round(onlineSummary.revenuePaise));
  const totalRevenue = fromPaise(toPaise(posRevenue + onlineRevenue));
  const operatingExpenses = fromPaise(Math.round(expenses.totalPaise));

  const posCogs =
    posSummary.incompleteCostDocumentCount === 0
      ? fromPaise(Math.round(posSummary.knownCogsPaise))
      : null;
  const onlineCogs =
    onlineSummary.incompleteCostDocumentCount === 0
      ? fromPaise(Math.round(onlineSummary.knownCogsPaise))
      : null;
  const totalCogs =
    posCogs !== null && onlineCogs !== null
      ? fromPaise(toPaise(posCogs + onlineCogs))
      : null;
  const grossProfit =
    totalCogs !== null ? fromPaise(toPaise(totalRevenue - totalCogs)) : null;
  const netProfit =
    grossProfit !== null
      ? fromPaise(toPaise(grossProfit - operatingExpenses))
      : null;

  return {
    accountingBasis: {
      revenueRecognition:
        "POS revenue is recognized on sale creation. Online revenue is recognized only when an order is delivered.",
      onlineOrderCriteria:
        "Delivered orders are included regardless of payment status, except refunded orders, which are excluded.",
      cogsBasis:
        "COGS uses sale and order cost snapshots captured at the time of sale; it is never recalculated from current inventory costs.",
      expenseBasis:
        "Operating expenses use expenseDate. Inventory purchases and production packaging already included in COGS are not added separately.",
    },
    period: {
      type: range.period,
      timezone: range.timezone,
      startDate: range.startDate,
      endDate: range.endDate,
      startAt: range.startAt.toISOString(),
      endAtExclusive: range.endAtExclusive.toISOString(),
    },
    totals: {
      posRevenue,
      onlineRevenue,
      totalRevenue,
      posCogs,
      onlineCogs,
      totalCogs,
      grossProfit,
      operatingExpenses,
      netProfit,
    },
    dataQuality: {
      incompleteCostSnapshots: {
        posSales: {
          count: posSummary.incompleteCostDocumentCount,
          sampleIds: getSampleIds(posResult[0]),
        },
        onlineOrders: {
          count: onlineSummary.incompleteCostDocumentCount,
          sampleIds: getSampleIds(onlineResult[0]),
        },
        impact:
          posSummary.incompleteCostDocumentCount > 0 ||
          onlineSummary.incompleteCostDocumentCount > 0
            ? "COGS, grossProfit, and netProfit are null because one or more included records have no total-cost snapshot."
            : null,
      },
      excludedRefundedOnlineOrders: refundedOnlineOrders,
      unattributableHistoricalOnlineDeliveries: {
        count: unattributableOrderCount,
        sampleIds: unattributableOrderSamples.map((order) => order._id.toString()),
        reason:
          "These delivered, non-refunded orders have no deliveredAt timestamp, so they cannot be assigned to a reporting period without guessing.",
      },
      recordCounts: {
        posSales: posSummary.documentCount,
        onlineOrders: onlineSummary.documentCount,
        expenses: expenses.documentCount,
      },
    },
  };
};
