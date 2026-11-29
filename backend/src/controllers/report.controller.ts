import type { Request, Response } from "express";

import { getProfitAndLossReport } from "../services/report.service.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const getSingleQueryValue = (value: unknown, fieldName: string) => {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new ApiError(400, `${fieldName} must be provided once as a string`);
  }

  return value;
};

export const getProfitAndLoss = asyncHandler(
  async (req: Request, res: Response) => {
    const report = await getProfitAndLossReport({
      period: getSingleQueryValue(req.query.period, "period"),
      date: getSingleQueryValue(req.query.date, "date"),
      month: getSingleQueryValue(req.query.month, "month"),
      startDate: getSingleQueryValue(req.query.startDate, "startDate"),
      endDate: getSingleQueryValue(req.query.endDate, "endDate"),
      timezone: getSingleQueryValue(req.query.timezone, "timezone"),
    });

    return res
      .status(200)
      .json(new ApiResponse(200, report, "Profit and loss report generated successfully"));
  }
);
