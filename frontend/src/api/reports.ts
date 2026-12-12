
import client from "./client";

export type ReportPeriod = "daily" | "monthly" | "custom";

export interface ProfitAndLossReport {
  accountingBasis: {
    revenueRecognition: string;
    onlineOrderCriteria: string;
    cogsBasis: string;
    expenseBasis: string;
    inventoryLossBasis: string;
  };

  period: {
    type: ReportPeriod;
    timezone: string;
    startDate: string;
    endDate: string;
    startAt: string;
    endAtExclusive: string;
  };

  totals: {
    posRevenue: number;
    onlineRevenue: number;
    totalRevenue: number;
    posCogs: number | null;
    onlineCogs: number | null;
    totalCogs: number | null;
    grossProfit: number | null;
    operatingExpenses: number;
    inventoryLosses: number | null;
    netProfit: number | null;
  };

  dataQuality: {
    incompleteCostSnapshots: {
      posSales: {
        count: number;
        sampleIds: string[];
      };
      onlineOrders: {
        count: number;
        sampleIds: string[];
      };
      impact: string | null;
    };

    incompleteInventoryLossSnapshots: {
      count: number;
      sampleIds: string[];
      impact: string | null;
    };

    excludedRefundedOnlineOrders: number;
    excludedDeliveredButUnpaidOnlineOrders: number;

    unattributableHistoricalOnlineDeliveries: {
      count: number;
      sampleIds: string[];
      reason: string;
    };

    recordCounts: {
      posSales: number;
      onlineOrders: number;
      expenses: number;
      inventoryLosses: number;
    };
  };
}

export interface ReportFilters {
  period: ReportPeriod;
  date?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  timezone?: string;
}

export interface ReportPeriodDetails {
  type: ReportPeriod;
  timezone: string;
  startDate: string;
  endDate: string;
  startAt: string;
  endAtExclusive: string;
}

export interface SalesBreakdownReport {
  period: ReportPeriodDetails;
  channels: {
    pos: { revenue: number; transactions: number; units: number };
    online: { revenue: number; transactions: number; units: number };
  };
  totals: { revenue: number; transactions: number; units: number };
  accountingBasis: string;
}

export interface ExpenseBreakdownReport {
  period: ReportPeriodDetails;
  categories: Array<{ category: string; amount: number; count: number }>;
  totalAmount: number;
  inventoryLosses: {
    totalAmount: number | null;
    count: number;
    categories: Array<{ reason: string; amount: number | null; count: number }>;
    dataQuality: {
      incompleteSnapshotCount: number;
      sampleIds: string[];
      impact: string | null;
    };
  };
  accountingBasis: string;
}

export interface ProductPerformanceReport {
  period: ReportPeriodDetails;
  products: Array<{
    productId: string;
    productName: string;
    volume: number;
    units: number;
    revenue: number;
    cogs: number | null;
    grossProfit: number | null;
    costedUnits: number;
    incompleteCostUnits: number;
  }>;
  dataQuality: { productsWithIncompleteCogs: number; impact: string | null };
  accountingBasis: string;
}

export interface InventoryValuationReport {
  totals: {
    finishedProducts: number;
    rawMaterials: number;
    total: number;
    isComplete: boolean;
  };
  dataQuality: {
    variantsWithMissingCost: string[];
    rawMaterialsWithMissingCost: string[];
    impact: string | null;
  };
}

export const getProfitAndLossReport = async (
  filters: ReportFilters
): Promise<ProfitAndLossReport> => {
  const response = await client.get("/reports/profit-loss", {
    params: filters,
  });

  return response.data.data;
};

const getReport = async <T>(path: string, filters: ReportFilters) => {
  const response = await client.get<{ data: T }>(path, { params: filters });
  return response.data.data;
};

export const getSalesBreakdownReport = (filters: ReportFilters) =>
  getReport<SalesBreakdownReport>("/reports/sales-breakdown", filters);

export const getExpenseBreakdownReport = (filters: ReportFilters) =>
  getReport<ExpenseBreakdownReport>("/reports/expense-breakdown", filters);

export const getProductPerformanceReport = (filters: ReportFilters) =>
  getReport<ProductPerformanceReport>("/reports/product-performance", filters);

export const getInventoryValuationReport = () =>
  client
    .get<{ data: InventoryValuationReport }>("/reports/inventory-valuation")
    .then((response) => response.data.data);
