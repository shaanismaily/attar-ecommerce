
import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {
    createPurchase,
    getPurchases,
    getPurchaseById,
} from "../services/purchase.service.js";

const createPurchaseController = asyncHandler(
    async (req: Request, res: Response) => {
        const purchase = await createPurchase({
            ...req.body,
            purchasedBy: req.user?._id?.toString(),
        });

        return res.status(201).json(
            new ApiResponse(
                201,
                purchase,
                "Bulk fragrance purchase recorded successfully"
            )
        );
    }
);

const getPurchasesController = asyncHandler(
    async (req: Request, res: Response) => {
        const result = await getPurchases(req.query);

        return res.status(200).json(
            new ApiResponse(
                200,
                result,
                "Purchases fetched successfully"
            )
        );
    }
);

const getPurchaseByIdController = asyncHandler(
    async (req: Request, res: Response) => {
        const purchase = await getPurchaseById(
            req.params.id as string
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                purchase,
                "Purchase fetched successfully"
            )
        );
    }
);

export {
    createPurchaseController,
    getPurchasesController,
    getPurchaseByIdController,
};
