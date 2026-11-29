
import { useCallback, useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";

import {
  getProfitAndLossReport,
  type ProfitAndLossReport,
  type ReportFilters,
} from "../api/reports";

interface UseProfitAndLossReturn {
  report: ProfitAndLossReport | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

function useProfitAndLoss(
  filters: ReportFilters
): UseProfitAndLossReturn {
  const [report, setReport] = useState<ProfitAndLossReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestId = useRef(0);

  const {
    period,
    date,
    month,
    startDate,
    endDate,
    timezone,
  } = filters;

  const fetchReport = useCallback(async () => {
    const currentRequestId = ++requestId.current;

    setLoading(true);
    setError(null);

    try {
      const data = await getProfitAndLossReport({
        period,
        date,
        month,
        startDate,
        endDate,
        timezone,
      });

      if (currentRequestId === requestId.current) {
        setReport(data);
      }
    } catch (err: unknown) {
      if (currentRequestId !== requestId.current) return;

      if (isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
          "Unable to load the financial report."
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Something went wrong while loading the report.");
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
      }
    }
  }, [
    period,
    date,
    month,
    startDate,
    endDate,
    timezone,
  ]);

  useEffect(() => {
    void fetchReport();

    return () => {
      requestId.current += 1;
    };
  }, [fetchReport]);

  return {
    report,
    loading,
    error,
    refresh: fetchReport,
  };
}

export default useProfitAndLoss;
