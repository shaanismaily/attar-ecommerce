
import client from "./client";

export type ReportPeriod = "daily" | "monthly" | "custom";

export interface ProfitAndLossReport {
  accountingBasis: {
    revenueRecognition: string;
    onlineOrderCriteria: string;
    cogsBasis: string;
    expenseBasis: string;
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

    excludedRefundedOnlineOrders: number;

    unattributableHistoricalOnlineDeliveries: {
      count: number;
      sampleIds: string[];
      reason: string;
    };

    recordCounts: {
      posSales: number;
      onlineOrders: number;
      expenses: number;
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

export const getProfitAndLossReport = async (
  filters: ReportFilters
): Promise<ProfitAndLossReport> => {
  const response = await client.get("/reports/profit-loss", {
    params: filters,
  });

  return response.data.data;
};
