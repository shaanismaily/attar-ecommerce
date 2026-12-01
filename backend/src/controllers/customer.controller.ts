import type { Request, Response } from "express";

import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import {
  getAllCustomers,
  getCustomerProfile,
  getCustomerTransactions,
} from "../services/customer.service.js";

const getCustomers = asyncHandler(async (req, res) => {
  const page = req.query.page
    ? Number(req.query.page)
    : 1;

  const limit = req.query.limit
    ? Number(req.query.limit)
    : 20;

  const search =
    typeof req.query.search === "string"
      ? req.query.search
      : undefined;

  const channel =
    typeof req.query.channel === "string"
      ? req.query.channel
      : undefined;

  const sort =
    typeof req.query.sort === "string"
      ? req.query.sort
      : "newest";

  let isActive: boolean | undefined;

  if (req.query.isActive !== undefined) {
    if (
      req.query.isActive !== "true" &&
      req.query.isActive !== "false"
    ) {
      throw new ApiError(
        400,
        "isActive must be true or false"
      );
    }

    isActive = req.query.isActive === "true";
  }

  const result = await getAllCustomers({
    page,
    limit,
    search,
    channel: channel as
      | "ONLINE"
      | "OFFLINE"
      | "BOTH"
      | undefined,
    isActive,
    sort: sort as "newest" | "oldest",
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      "Customers fetched successfully"
    )
  );
});

const getCustomerProfileDetails = asyncHandler(async (req, res) => {
  const customerId =
    typeof req.params.customerId === "string"
      ? req.params.customerId
      : undefined;

  if (!customerId) {
    throw new ApiError(400, "Customer ID is required");
  }

  const result = await getCustomerProfile(customerId);

  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      "Customer profile fetched successfully"
    )
  );
});

export const getCustomerTransactionHistory = asyncHandler(
    async (req: Request, res: Response) => {
        const customerId =
            typeof req.params.customerId === "string"
                ? req.params.customerId
                : undefined;

        if (!customerId) {
            throw new ApiError(400, "Customer ID is required");
        }

        const data = await getCustomerTransactions(customerId, {
            page: Number(req.query.page) || 1,
            limit: Number(req.query.limit) || 10,
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                data,
                "Customer transaction history fetched successfully"
            )
        );
    }
);

export {
  getCustomers,
  getCustomerProfileDetails
};
