
import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {
    createProductionBatch,
    getProductionBatches,
    getProductionBatchById,
} from "../services/production.service.js";

const createProductionController = asyncHandler(
    async (req: Request, res: Response) => {
        const batch = await createProductionBatch({
            ...req.body,
            producedBy: req.user?._id?.toString(),
        });

        return res.status(201).json(
            new ApiResponse(
                201,
                batch,
                "Bottling batch completed successfully"
            )
        );
    }
);

const getProductionBatchesController = asyncHandler(
    async (req: Request, res: Response) => {
        const result = await getProductionBatches(req.query);

        return res.status(200).json(
            new ApiResponse(
                200,
                result,
                "Production batches fetched successfully"
            )
        );
    }
);

const getProductionBatchByIdController = asyncHandler(
    async (req: Request, res: Response) => {
        const batch = await getProductionBatchById(req.params.id as string);

        return res.status(200).json(
            new ApiResponse(
                200,
                batch,
                "Production batch fetched successfully"
            )
        );
    }
);

export {
    createProductionController,
    getProductionBatchesController,
    getProductionBatchByIdController,
};
