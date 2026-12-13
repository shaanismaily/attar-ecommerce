import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const liveness = asyncHandler(async (_, res) => {
  return res.status(200).json(
    new ApiResponse(
      200,
      { status: "OK", uptimeSeconds: Math.floor(process.uptime()) },
      "Server is live"
    )
  );
});

const healthcheck = asyncHandler(async (_, res) => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new ApiError(503, "Database is not ready");
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        status: "OK",
        transactions: "enabled",
      },
      "Server is ready"
    )
  );
});

export { healthcheck, liveness };
