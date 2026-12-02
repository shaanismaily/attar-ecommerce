import type { Request, Response } from "express";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getPurchasePaymentHistory,
  getSupplierDues,
  getSupplierOutstandingBalance,
  getSupplierPaymentHistory,
  recordSupplierPayment,
} from "../services/supplierPayment.service.js";

export const createSupplierPayment = asyncHandler(
  async (req: Request, res: Response) => {
    const payment = await recordSupplierPayment({
      purchaseId: req.params.purchaseId as string,
      amount: req.body.amount,
      paymentMethod: req.body.paymentMethod,
      paymentDate: req.body.paymentDate,
      referenceNumber: req.body.referenceNumber,
      notes: req.body.notes,
      recordedBy: req.user?._id?.toString(),
    });

    return res
      .status(201)
      .json(new ApiResponse(201, payment, "Supplier payment recorded successfully"));
  }
);

export const getPurchasePayments = asyncHandler(
  async (req: Request, res: Response) => {
    const history = await getPurchasePaymentHistory(
      req.params.purchaseId as string,
      req.query
    );

    return res
      .status(200)
      .json(new ApiResponse(200, history, "Purchase payment history fetched successfully"));
  }
);

export const getSupplierPayments = asyncHandler(
  async (req: Request, res: Response) => {
    const history = await getSupplierPaymentHistory(
      req.params.supplierId as string,
      req.query
    );

    return res
      .status(200)
      .json(new ApiResponse(200, history, "Supplier payment history fetched successfully"));
  }
);

export const getSupplierDueBalance = asyncHandler(
  async (req: Request, res: Response) => {
    const balance = await getSupplierOutstandingBalance(
      req.params.supplierId as string
    );

    return res
      .status(200)
      .json(new ApiResponse(200, balance, "Supplier outstanding balance fetched successfully"));
  }
);

export const getSupplierDueList = asyncHandler(
  async (req: Request, res: Response) => {
    const dues = await getSupplierDues(req.query);

    return res
      .status(200)
      .json(new ApiResponse(200, dues, "Supplier outstanding balances fetched successfully"));
  }
);
