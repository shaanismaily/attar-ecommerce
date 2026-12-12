import { Types, type PipelineStage } from "mongoose";

import { Expense } from "../models/expense.model.js";
import { Order } from "../models/order.model.js";
import { Sale } from "../models/sale.model.js";
import { Variant } from "../models/variant.model.js";
import { RawMaterial } from "../models/rawMaterial.model.js";
import { RawMaterialMovement } from "../models/rawMaterialMovement.model.js";
import StockMovement from "../models/stockMovement.model.js";
import { ApiError } from "../utils/ApiError.js";
import { inventoryLossReasons } from "../utils/inventoryLoss.js";

type ReportPeriod = "daily" | "monthly" | "custom";

interface ProfitAndLossReportInput {
  period?: string;
  date?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  timezone?: string;
}

interface ProductPerformanceQuery extends ProfitAndLossReportInput {
  limit?: string;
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

interface InventoryLossAggregateSummary {
  documentCount: number;
  valuedDocumentCount: number;
  incompleteSnapshotCount: number;
  totalPaise: number;
}

interface InventoryLossReasonAggregate {
  _id: string;
  documentCount: number;
  valuedDocumentCount: number;
  incompleteSnapshotCount: number;
  totalPaise: number;
}

interface InventoryLossFacet {
  summary: InventoryLossAggregateSummary[];
  incompleteSnapshotSamples: Array<{ _id: Types.ObjectId }>;
  reasons: InventoryLossReasonAggregate[];
}

interface InventoryLossSummary {
  documentCount: number;
  valuedDocumentCount: number;
  incompleteSnapshotCount: number;
  totalPaise: number;
  sampleIds: string[];
  reasons: Array<{
    reason: string;
    documentCount: number;
    valuedDocumentCount: number;
    incompleteSnapshotCount: number;
    totalPaise: number;
  }>;
}

interface InventoryLossFields {
  lossUnitCost: string;
  lossValue: string;
  legacyUnitCost: string;
  legacyValue: string;
}

const MONGO_NUMERIC_TYPES = ["double", "int", "long", "decimal"];
const DEFAULT_TIMEZONE = "Asia/Kolkata";
const SAMPLE_LIMIT = 25;

const toPaise = (amount: number) => Math.round(amount * 100);
const fromPaise = (paise: number) => paise / 100;
const roundMoney = (amount: number) => fromPaise(toPaise(amount));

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

const isPositiveNumericField = (field: string) => ({
  $and: [
    { $in: [{ $type: field }, MONGO_NUMERIC_TYPES] },
    { $gt: [field, 0] },
  ],
});

const buildInventoryLossPipeline = (
  range: ReportRange,
  fields: InventoryLossFields
): PipelineStage[] => {
  const explicitSnapshot = {
    $and: [
      isPositiveNumericField(`$${fields.lossUnitCost}`),
      isPositiveNumericField(`$${fields.lossValue}`),
    ],
  };
  const legacySnapshot = {
    $and: [
      isPositiveNumericField(`$${fields.legacyUnitCost}`),
      isPositiveNumericField(`$${fields.legacyValue}`),
    ],
  };
  const hasSnapshot = { $or: [explicitSnapshot, legacySnapshot] };
  const lossValue = {
    $cond: [
      explicitSnapshot,
      `$${fields.lossValue}`,
      `$${fields.legacyValue}`,
    ],
  };
  const lossPaise = {
    $round: [{ $multiply: [lossValue, 100] }, 0],
  };

  return [
    {
      $match: {
        direction: "OUT",
        adjustmentReason: { $in: [...inventoryLossReasons] },
        createdAt: { $gte: range.startAt, $lt: range.endAtExclusive },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              documentCount: { $sum: 1 },
              valuedDocumentCount: { $sum: { $cond: [hasSnapshot, 1, 0] } },
              incompleteSnapshotCount: {
                $sum: { $cond: [hasSnapshot, 0, 1] },
              },
              totalPaise: {
                $sum: { $cond: [hasSnapshot, lossPaise, 0] },
              },
            },
          },
        ],
        incompleteSnapshotSamples: [
          { $match: { $expr: { $not: [hasSnapshot] } } },
          { $project: { _id: 1 } },
          { $limit: SAMPLE_LIMIT },
        ],
        reasons: [
          {
            $group: {
              _id: "$adjustmentReason",
              documentCount: { $sum: 1 },
              valuedDocumentCount: { $sum: { $cond: [hasSnapshot, 1, 0] } },
              incompleteSnapshotCount: {
                $sum: { $cond: [hasSnapshot, 0, 1] },
              },
              totalPaise: {
                $sum: { $cond: [hasSnapshot, lossPaise, 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ] as unknown as PipelineStage[];
};

const emptyInventoryLossAggregate: InventoryLossAggregateSummary = {
  documentCount: 0,
  valuedDocumentCount: 0,
  incompleteSnapshotCount: 0,
  totalPaise: 0,
};

const getInventoryLossSummary = async (
  range: ReportRange
): Promise<InventoryLossSummary> => {
  const [finishedResults, rawMaterialResults] = await Promise.all([
    StockMovement.aggregate<InventoryLossFacet>(
      buildInventoryLossPipeline(range, {
        lossUnitCost: "lossUnitCost",
        lossValue: "lossValue",
        legacyUnitCost: "unitCost",
        legacyValue: "totalCost",
      })
    ),
    RawMaterialMovement.aggregate<InventoryLossFacet>(
      buildInventoryLossPipeline(range, {
        lossUnitCost: "lossUnitCostPerGram",
        lossValue: "lossValue",
        legacyUnitCost: "unitCostPerGram",
        legacyValue: "totalCost",
      })
    ),
  ]);
  const facets = [finishedResults[0], rawMaterialResults[0]].filter(
    (facet): facet is InventoryLossFacet => Boolean(facet)
  );
  const summary = facets.reduce<InventoryLossAggregateSummary>(
    (total, facet) => {
      const current = facet.summary[0] ?? emptyInventoryLossAggregate;

      return {
        documentCount: total.documentCount + current.documentCount,
        valuedDocumentCount: total.valuedDocumentCount + current.valuedDocumentCount,
        incompleteSnapshotCount:
          total.incompleteSnapshotCount + current.incompleteSnapshotCount,
        totalPaise: total.totalPaise + current.totalPaise,
      };
    },
    emptyInventoryLossAggregate
  );
  const reasons = new Map<string, InventoryLossReasonAggregate>();

  for (const facet of facets) {
    for (const row of facet.reasons) {
      const current = reasons.get(row._id);
      reasons.set(
        row._id,
        current
          ? {
              ...current,
              documentCount: current.documentCount + row.documentCount,
              valuedDocumentCount: current.valuedDocumentCount + row.valuedDocumentCount,
              incompleteSnapshotCount:
                current.incompleteSnapshotCount + row.incompleteSnapshotCount,
              totalPaise: current.totalPaise + row.totalPaise,
            }
          : row
      );
    }
  }

  return {
    ...summary,
    sampleIds: [...new Set(
      facets.flatMap((facet) =>
        facet.incompleteSnapshotSamples.map((movement) => movement._id.toString())
      )
    )].slice(0, SAMPLE_LIMIT),
    reasons: [...reasons.values()]
      .sort((left, right) => left._id.localeCompare(right._id))
      .map((row) => ({
        reason: row._id,
        documentCount: row.documentCount,
        valuedDocumentCount: row.valuedDocumentCount,
        incompleteSnapshotCount: row.incompleteSnapshotCount,
        totalPaise: row.totalPaise,
      })),
  };
};

export const getProfitAndLossReport = async (
  input: ProfitAndLossReportInput
) => {
  const range = buildReportRange(input);
  const onlineOrderMatch = {
    orderStatus: "delivered",
    paymentStatus: "paid",
  };

  const [
    posResult,
    onlineResult,
    expenseResult,
    inventoryLossSummary,
    refundedOnlineOrders,
    unpaidDeliveredOnlineOrders,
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
              $sum: {
                $cond: [
                  { $eq: ["$isReversal", true] },
                  {
                    $multiply: [
                      { $round: [{ $multiply: ["$amount", 100] }, 0] },
                      -1,
                    ],
                  },
                  { $round: [{ $multiply: ["$amount", 100] }, 0] },
                ],
              },
            },
            documentCount: { $sum: 1 },
          },
        },
      ]),
      getInventoryLossSummary(range),
      Order.countDocuments({
        orderStatus: "delivered",
        paymentStatus: "refunded",
        deliveredAt: { $gte: range.startAt, $lt: range.endAtExclusive },
      }),
      Order.countDocuments({
        orderStatus: "delivered",
        paymentStatus: { $ne: "paid" },
        deliveredAt: { $gte: range.startAt, $lt: range.endAtExclusive },
      }),
      Order.countDocuments({
        orderStatus: "delivered",
        paymentStatus: "paid",
        deliveredAt: { $exists: false },
      }),
      Order.find({
        orderStatus: "delivered",
        paymentStatus: "paid",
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
  const inventoryLosses =
    inventoryLossSummary.incompleteSnapshotCount === 0
      ? fromPaise(Math.round(inventoryLossSummary.totalPaise))
      : null;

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
    grossProfit !== null && inventoryLosses !== null
      ? fromPaise(toPaise(grossProfit - operatingExpenses - inventoryLosses))
      : null;

  return {
    accountingBasis: {
      revenueRecognition:
        "POS revenue is recognized on sale creation. Online revenue is recognized only when an order is delivered and paid.",
      onlineOrderCriteria:
        "Only delivered orders with a paid payment status are included. Pending, failed, and refunded payments are excluded.",
      cogsBasis:
        "COGS uses sale and order cost snapshots captured at the time of sale; it is never recalculated from current inventory costs.",
      expenseBasis:
        "Operating expenses use expenseDate. Inventory purchases and production packaging already included in COGS are not added separately.",
      inventoryLossBasis:
        "Only explicitly classified outgoing damage, wastage, theft, and other-loss adjustments are recognized. Their immutable adjustment-time cost snapshots are reported separately from operating expenses.",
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
      inventoryLosses,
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
      incompleteInventoryLossSnapshots: {
        count: inventoryLossSummary.incompleteSnapshotCount,
        sampleIds: inventoryLossSummary.sampleIds,
        impact:
          inventoryLossSummary.incompleteSnapshotCount > 0
            ? "Inventory losses and netProfit are null because one or more classified historical loss movements have no immutable cost snapshot. Current inventory costs are not used to fill those gaps."
            : null,
      },
      excludedRefundedOnlineOrders: refundedOnlineOrders,
      excludedDeliveredButUnpaidOnlineOrders: unpaidDeliveredOnlineOrders,
      unattributableHistoricalOnlineDeliveries: {
        count: unattributableOrderCount,
        sampleIds: unattributableOrderSamples.map((order) => order._id.toString()),
        reason:
          "These delivered, paid orders have no deliveredAt timestamp, so they cannot be assigned to a reporting period without guessing.",
      },
      recordCounts: {
        posSales: posSummary.documentCount,
        onlineOrders: onlineSummary.documentCount,
        expenses: expenses.documentCount,
        inventoryLosses: inventoryLossSummary.documentCount,
      },
    },
  };
};

const getReportPeriod = (range: ReportRange) => ({
  type: range.period,
  timezone: range.timezone,
  startDate: range.startDate,
  endDate: range.endDate,
  startAt: range.startAt.toISOString(),
  endAtExclusive: range.endAtExclusive.toISOString(),
});

export const getSalesBreakdownReport = async (
  input: ProfitAndLossReportInput
) => {
  const range = buildReportRange(input);
  const onlineMatch = {
    orderStatus: "delivered",
    paymentStatus: "paid",
    deliveredAt: { $gte: range.startAt, $lt: range.endAtExclusive },
  };

  const [pos, online] = await Promise.all([
    Sale.aggregate<{ revenue: number; transactions: number; units: number }>([
      { $match: { createdAt: { $gte: range.startAt, $lt: range.endAtExclusive } } },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$totalAmount" },
          transactions: { $sum: 1 },
          units: { $sum: { $sum: "$items.quantity" } },
        },
      },
    ]),
    Order.aggregate<{ revenue: number; transactions: number; units: number }>([
      { $match: onlineMatch },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$totalAmount" },
          transactions: { $sum: 1 },
          units: { $sum: { $sum: "$orderItems.quantity" } },
        },
      },
    ]),
  ]);

  const posSummary = pos[0] ?? { revenue: 0, transactions: 0, units: 0 };
  const onlineSummary = online[0] ?? {
    revenue: 0,
    transactions: 0,
    units: 0,
  };

  return {
    period: getReportPeriod(range),
    channels: {
      pos: {
        revenue: roundMoney(posSummary.revenue),
        transactions: posSummary.transactions,
        units: posSummary.units,
      },
      online: {
        revenue: roundMoney(onlineSummary.revenue),
        transactions: onlineSummary.transactions,
        units: onlineSummary.units,
      },
    },
    totals: {
      revenue: roundMoney(posSummary.revenue + onlineSummary.revenue),
      transactions: posSummary.transactions + onlineSummary.transactions,
      units: posSummary.units + onlineSummary.units,
    },
    accountingBasis:
      "POS sales are recognized on creation. Online sales are recognized only when delivered and paid.",
  };
};

export const getExpenseBreakdownReport = async (
  input: ProfitAndLossReportInput
) => {
  const range = buildReportRange(input);
  const [rows, inventoryLossSummary] = await Promise.all([
    Expense.aggregate<{
    _id: string;
    amount: number;
    count: number;
    }>([
    {
      $match: {
        expenseDate: { $gte: range.startAt, $lt: range.endAtExclusive },
      },
    },
    {
      $group: {
        _id: "$category",
        amount: {
          $sum: {
            $cond: [
              { $eq: ["$isReversal", true] },
              { $multiply: ["$amount", -1] },
              "$amount",
            ],
          },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { amount: -1, _id: 1 } },
    ]),
    getInventoryLossSummary(range),
  ]);

  const totalAmount = rows.reduce((sum, row) => sum + row.amount, 0);

  return {
    period: getReportPeriod(range),
    categories: rows.map((row) => ({
      category: row._id,
      amount: roundMoney(row.amount),
      count: row.count,
    })),
    totalAmount: roundMoney(totalAmount),
    inventoryLosses: {
      totalAmount:
        inventoryLossSummary.incompleteSnapshotCount === 0
          ? fromPaise(Math.round(inventoryLossSummary.totalPaise))
          : null,
      count: inventoryLossSummary.documentCount,
      categories: inventoryLossSummary.reasons.map((row) => ({
        reason: row.reason,
        amount:
          row.incompleteSnapshotCount === 0
            ? fromPaise(Math.round(row.totalPaise))
            : null,
        count: row.documentCount,
      })),
      dataQuality: {
        incompleteSnapshotCount: inventoryLossSummary.incompleteSnapshotCount,
        sampleIds: inventoryLossSummary.sampleIds,
        impact:
          inventoryLossSummary.incompleteSnapshotCount > 0
            ? "Some classified historical inventory losses have no immutable cost snapshot and are excluded rather than valued from current inventory costs."
            : null,
      },
    },
    accountingBasis:
      "Expenses are grouped by expenseDate and exclude costs capitalized into purchase or production records. Classified inventory losses are shown separately and are not included in operating-expense totals.",
  };
};

interface ProductPerformanceRow {
  productId: Types.ObjectId;
  productName: string;
  volume: number;
  revenue: number;
  units: number;
  cogs: number;
  costedUnits: number;
  incompleteCostUnits: number;
}

const productPerformancePipeline = (
  source: "pos" | "online",
  range: ReportRange
) => {
  const itemField = source === "pos" ? "$items" : "$orderItems";
  const dateField = source === "pos" ? "createdAt" : "deliveredAt";
  const baseMatch =
    source === "pos"
      ? { [dateField]: { $gte: range.startAt, $lt: range.endAtExclusive } }
      : {
          orderStatus: "delivered",
          paymentStatus: "paid",
          [dateField]: { $gte: range.startAt, $lt: range.endAtExclusive },
        };

  const itemTotalCost = `${itemField}.totalCost`;
  const itemQuantity = `${itemField}.quantity`;

  return [
    { $match: baseMatch },
    { $unwind: itemField },
    {
      $group: {
        _id: {
          product: `${itemField}.product`,
          volume: `${itemField}.volume`,
          name: `${itemField}.productName`,
        },
        revenue: { $sum: `${itemField}.subtotal` },
        units: { $sum: itemQuantity },
        cogs: {
          $sum: {
            $cond: [
              { $in: [{ $type: itemTotalCost }, MONGO_NUMERIC_TYPES] },
              itemTotalCost,
              0,
            ],
          },
        },
        costedUnits: {
          $sum: {
            $cond: [
              { $in: [{ $type: itemTotalCost }, MONGO_NUMERIC_TYPES] },
              itemQuantity,
              0,
            ],
          },
        },
        incompleteCostUnits: {
          $sum: {
            $cond: [
              { $in: [{ $type: itemTotalCost }, MONGO_NUMERIC_TYPES] },
              0,
              itemQuantity,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        productId: "$_id.product",
        productName: "$_id.name",
        volume: "$_id.volume",
        revenue: 1,
        units: 1,
        cogs: 1,
        costedUnits: 1,
        incompleteCostUnits: 1,
      },
    },
  ];
};

export const getProductPerformanceReport = async (
  input: ProductPerformanceQuery
) => {
  const range = buildReportRange(input);
  const limit = input.limit === undefined ? 25 : Number(input.limit);

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError(400, "limit must be an integer between 1 and 100");
  }

  const [posRows, onlineRows] = await Promise.all([
    Sale.aggregate<ProductPerformanceRow>(productPerformancePipeline("pos", range)),
    Order.aggregate<ProductPerformanceRow>(
      productPerformancePipeline("online", range)
    ),
  ]);
  const combined = new Map<string, ProductPerformanceRow>();

  for (const row of [...posRows, ...onlineRows]) {
    const key = `${row.productId.toString()}:${row.volume}`;
    const existing = combined.get(key);

    combined.set(
      key,
      existing
        ? {
            ...existing,
            revenue: existing.revenue + row.revenue,
            units: existing.units + row.units,
            cogs: existing.cogs + row.cogs,
            costedUnits: existing.costedUnits + row.costedUnits,
            incompleteCostUnits:
              existing.incompleteCostUnits + row.incompleteCostUnits,
          }
        : row
    );
  }

  const products = [...combined.values()]
    .sort((left, right) => right.revenue - left.revenue)
    .slice(0, limit)
    .map((row) => {
      const valuationComplete = row.incompleteCostUnits === 0;
      const cogs = valuationComplete ? roundMoney(row.cogs) : null;

      return {
        productId: row.productId.toString(),
        productName: row.productName,
        volume: row.volume,
        units: row.units,
        revenue: roundMoney(row.revenue),
        cogs,
        grossProfit:
          cogs === null ? null : roundMoney(row.revenue - cogs),
        costedUnits: row.costedUnits,
        incompleteCostUnits: row.incompleteCostUnits,
      };
    });

  return {
    period: getReportPeriod(range),
    products,
    dataQuality: {
      productsWithIncompleteCogs: products.filter(
        (product) => product.incompleteCostUnits > 0
      ).length,
      impact:
        products.some((product) => product.incompleteCostUnits > 0)
          ? "Rows with incomplete historical cost snapshots return null COGS and gross profit."
          : null,
    },
    accountingBasis:
      "Performance uses immutable POS and delivered/paid online order item snapshots, not current product prices or costs.",
  };
};

export const getInventoryValuationReport = async () => {
  const [variants, rawMaterials] = await Promise.all([
    Variant.find()
      .populate("product", "name slug")
      .select("product volume stock averageCostPerUnit isAvailable")
      .lean(),
    RawMaterial.find()
      .populate("product", "name slug")
      .select(
        "name sku product stockGrams averageCostPerGram minimumStockGrams isActive"
      )
      .lean(),
  ]);
  const invalidVariants = variants.filter(
    (variant) =>
      variant.stock > 0 &&
      (!Number.isFinite(variant.averageCostPerUnit) ||
        variant.averageCostPerUnit <= 0)
  );
  const invalidRawMaterials = rawMaterials.filter(
    (material) =>
      material.stockGrams > 0 &&
      (!Number.isFinite(material.averageCostPerGram) ||
        material.averageCostPerGram <= 0)
  );
  const finishedValue = variants.reduce(
    (total, variant) =>
      total +
      (variant.stock > 0 && variant.averageCostPerUnit > 0
        ? variant.stock * variant.averageCostPerUnit
        : 0),
    0
  );
  const rawMaterialValue = rawMaterials.reduce(
    (total, material) =>
      total +
      (material.stockGrams > 0 && material.averageCostPerGram > 0
        ? material.stockGrams * material.averageCostPerGram
        : 0),
    0
  );

  return {
    totals: {
      finishedProducts: roundMoney(finishedValue),
      rawMaterials: roundMoney(rawMaterialValue),
      total: roundMoney(finishedValue + rawMaterialValue),
      isComplete:
        invalidVariants.length === 0 && invalidRawMaterials.length === 0,
    },
    dataQuality: {
      variantsWithMissingCost: invalidVariants.map((variant) => variant._id.toString()),
      rawMaterialsWithMissingCost: invalidRawMaterials.map((material) =>
        material._id.toString()
      ),
      impact:
        invalidVariants.length || invalidRawMaterials.length
          ? "The displayed valuation excludes stock with missing or invalid cost valuation."
          : null,
    },
  };
};
