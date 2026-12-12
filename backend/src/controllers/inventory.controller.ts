import type { Request, Response } from "express";
import { Types } from "mongoose";
import { RawMaterial } from "../models/rawMaterial.model.js";
import { RawMaterialMovement } from "../models/rawMaterialMovement.model.js";
import StockMovement from "../models/stockMovement.model.js";
import { Variant } from "../models/variant.model.js";
import inventoryService from "../services/inventory.service.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const MAX_PAGE_SIZE = 100;
const MAX_LOW_STOCK_ALERTS = 50;

const roundMoney = (value: number) => Number(value.toFixed(2));
const roundQuantity = (value: number) => Number(value.toFixed(3));

const getSingleQueryValue = (value: unknown, field: string) => {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value !== "string") {
        throw new ApiError(400, `Invalid ${field}`);
    }

    return value;
};

const parsePositiveInteger = (
    value: unknown,
    field: string,
    fallback: number,
    maximum: number
) => {
    if (value === undefined) {
        return fallback;
    }

    const text = getSingleQueryValue(value, field);
    const parsed = Number(text);

    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    return parsed;
};

const parseBoolean = (value: unknown, field: string) => {
    if (value === undefined) {
        return undefined;
    }

    const text = getSingleQueryValue(value, field)?.toLowerCase();

    if (text === "true") return true;
    if (text === "false") return false;

    throw new ApiError(400, `Invalid ${field}`);
};

const parseObjectId = (value: unknown, field: string) => {
    const id = getSingleQueryValue(value, field);

    if (id === undefined) {
        return undefined;
    }

    if (!Types.ObjectId.isValid(id)) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    return id;
};

const parseDate = (value: unknown, field: string, endOfDay: boolean) => {
    const text = getSingleQueryValue(value, field);

    if (text === undefined) {
        return undefined;
    }

    if (!text.trim()) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    const parsed = new Date(text);

    if (Number.isNaN(parsed.getTime())) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    if (endOfDay) {
        parsed.setHours(23, 59, 59, 999);
    } else {
        parsed.setHours(0, 0, 0, 0);
    }

    return parsed;
};

const getDateFilter = (query: Request["query"]) => {
    const startDate = parseDate(query.startDate, "start date", false);
    const endDate = parseDate(query.endDate, "end date", true);

    if (startDate && endDate && startDate > endDate) {
        throw new ApiError(400, "Start date cannot be after end date");
    }

    return startDate || endDate
        ? {
            ...(startDate ? { $gte: startDate } : {}),
            ...(endDate ? { $lte: endDate } : {}),
        }
        : undefined;
};

const getInventoryOverview = asyncHandler(
    async (_req: Request, res: Response) => {
        const [variants, rawMaterials] = await Promise.all([
            Variant.find()
                .populate("product", "name slug isPublished")
                .select("product volume stock averageCostPerUnit isAvailable")
                .lean(),
            RawMaterial.find()
                .populate("product", "name slug")
                .select(
                    "name sku product densityGramsPerMl stockGrams averageCostPerGram minimumStockGrams isActive"
                )
                .lean(),
        ]);

        const finishedValuation = variants.reduce(
            (total, variant) =>
                total +
                variant.stock *
                    (Number.isFinite(variant.averageCostPerUnit)
                        ? variant.averageCostPerUnit
                        : 0),
            0
        );
        const rawMaterialValuation = rawMaterials.reduce(
            (total, material) =>
                total +
                material.stockGrams *
                    (Number.isFinite(material.averageCostPerGram)
                        ? material.averageCostPerGram
                        : 0),
            0
        );
        const lowRawMaterials = rawMaterials
            .filter(
                (material) =>
                    material.isActive &&
                    material.minimumStockGrams > 0 &&
                    material.stockGrams <= material.minimumStockGrams
            )
            .slice(0, MAX_LOW_STOCK_ALERTS);
        const outOfStockVariants = variants.filter(
            (variant) => variant.isAvailable && variant.stock === 0
        );
        const incompleteVariantCosts = variants.filter(
            (variant) =>
                variant.stock > 0 &&
                (!Number.isFinite(variant.averageCostPerUnit) ||
                    variant.averageCostPerUnit <= 0)
        );
        const incompleteRawMaterialCosts = rawMaterials.filter(
            (material) =>
                material.stockGrams > 0 &&
                (!Number.isFinite(material.averageCostPerGram) ||
                    material.averageCostPerGram <= 0)
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    valuation: {
                        finishedProducts: roundMoney(finishedValuation),
                        rawMaterials: roundMoney(rawMaterialValuation),
                        total: roundMoney(
                            finishedValuation + rawMaterialValuation
                        ),
                        isComplete:
                            incompleteVariantCosts.length === 0 &&
                            incompleteRawMaterialCosts.length === 0,
                    },
                    counts: {
                        variants: variants.length,
                        rawMaterials: rawMaterials.length,
                        lowRawMaterials: lowRawMaterials.length,
                        outOfStockVariants: outOfStockVariants.length,
                    },
                    lowStockAlerts: {
                        rawMaterials: lowRawMaterials,
                        finishedVariants: outOfStockVariants.slice(
                            0,
                            MAX_LOW_STOCK_ALERTS
                        ),
                    },
                    dataQuality: {
                        variantsWithMissingCost: incompleteVariantCosts.length,
                        rawMaterialsWithMissingCost:
                            incompleteRawMaterialCosts.length,
                    },
                },
                "Inventory overview fetched successfully"
            )
        );
    }
);

const getFinishedInventory = asyncHandler(
    async (req: Request, res: Response) => {
        const page = parsePositiveInteger(req.query.page, "page", 1, 1_000_000);
        const limit = parsePositiveInteger(
            req.query.limit,
            "limit",
            20,
            MAX_PAGE_SIZE
        );
        const productId = parseObjectId(req.query.productId, "product ID");
        const lowStockOnly = parseBoolean(req.query.lowStockOnly, "lowStockOnly");
        const filter: Record<string, unknown> = {};

        if (productId) {
            filter.product = productId;
        }

        if (lowStockOnly) {
            filter.stock = { $lte: 0 };
        }

        const [variants, totalVariants] = await Promise.all([
            Variant.find(filter)
                .populate("product", "name slug isPublished")
                .sort({ updatedAt: -1, _id: 1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Variant.countDocuments(filter),
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    variants: variants.map((variant) => {
                        const valuationComplete =
                            variant.stock === 0 ||
                            (Number.isFinite(variant.averageCostPerUnit) &&
                                variant.averageCostPerUnit > 0);

                        return {
                            ...variant,
                            stockValue: valuationComplete
                                ? roundMoney(
                                    variant.stock *
                                        variant.averageCostPerUnit
                                )
                                : null,
                            valuationComplete,
                        };
                    }),
                    pagination: {
                        currentPage: page,
                        totalPages: Math.max(1, Math.ceil(totalVariants / limit)),
                        totalVariants,
                        limit,
                    },
                },
                "Finished inventory fetched successfully"
            )
        );
    }
);

const getRawMaterialInventory = asyncHandler(
    async (req: Request, res: Response) => {
        const page = parsePositiveInteger(req.query.page, "page", 1, 1_000_000);
        const limit = parsePositiveInteger(
            req.query.limit,
            "limit",
            20,
            MAX_PAGE_SIZE
        );
        const lowStockOnly = parseBoolean(req.query.lowStockOnly, "lowStockOnly");
        const filter: Record<string, unknown> = {};

        if (lowStockOnly) {
            filter.$expr = {
                $and: [
                    { $gt: ["$minimumStockGrams", 0] },
                    { $lte: ["$stockGrams", "$minimumStockGrams"] },
                ],
            };
        }

        const [rawMaterials, totalRawMaterials] = await Promise.all([
            RawMaterial.find(filter)
                .populate("product", "name slug")
                .sort({ updatedAt: -1, _id: 1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            RawMaterial.countDocuments(filter),
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    rawMaterials: rawMaterials.map((material) => {
                        const valuationComplete =
                            material.stockGrams === 0 ||
                            (Number.isFinite(material.averageCostPerGram) &&
                                material.averageCostPerGram > 0);

                        return {
                            ...material,
                            stockValue: valuationComplete
                                ? roundMoney(
                                    material.stockGrams *
                                        material.averageCostPerGram
                                )
                                : null,
                            stockQuantity: roundQuantity(material.stockGrams),
                            valuationComplete,
                        };
                    }),
                    pagination: {
                        currentPage: page,
                        totalPages: Math.max(
                            1,
                            Math.ceil(totalRawMaterials / limit)
                        ),
                        totalRawMaterials,
                        limit,
                    },
                },
                "Raw material inventory fetched successfully"
            )
        );
    }
);

const getFinishedStockMovements = asyncHandler(
    async (req: Request, res: Response) => {
        const page = parsePositiveInteger(req.query.page, "page", 1, 1_000_000);
        const limit = parsePositiveInteger(
            req.query.limit,
            "limit",
            20,
            MAX_PAGE_SIZE
        );
        const variantId = parseObjectId(req.query.variantId, "variant ID");
        const productId = parseObjectId(req.query.productId, "product ID");
        const dateFilter = getDateFilter(req.query);
        const filter: Record<string, unknown> = {};

        if (variantId) filter.variant = variantId;
        if (productId) filter.product = productId;
        if (dateFilter) filter.createdAt = dateFilter;

        const [movements, totalMovements] = await Promise.all([
            StockMovement.find(filter)
                .populate("product", "name slug")
                .populate("variant", "volume price")
                .populate("performedBy", "fullName email")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            StockMovement.countDocuments(filter),
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    movements,
                    pagination: {
                        currentPage: page,
                        totalPages: Math.max(
                            1,
                            Math.ceil(totalMovements / limit)
                        ),
                        totalMovements,
                        limit,
                    },
                },
                "Finished-stock movements fetched successfully"
            )
        );
    }
);

const getRawMaterialMovements = asyncHandler(
    async (req: Request, res: Response) => {
        const page = parsePositiveInteger(req.query.page, "page", 1, 1_000_000);
        const limit = parsePositiveInteger(
            req.query.limit,
            "limit",
            20,
            MAX_PAGE_SIZE
        );
        const rawMaterialId = parseObjectId(
            req.query.rawMaterialId,
            "raw material ID"
        );
        const dateFilter = getDateFilter(req.query);
        const filter: Record<string, unknown> = {};

        if (rawMaterialId) filter.rawMaterial = rawMaterialId;
        if (dateFilter) filter.createdAt = dateFilter;

        const [movements, totalMovements] = await Promise.all([
            RawMaterialMovement.find(filter)
                .populate("rawMaterial", "name sku densityGramsPerMl")
                .populate("performedBy", "fullName email")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            RawMaterialMovement.countDocuments(filter),
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    movements,
                    pagination: {
                        currentPage: page,
                        totalPages: Math.max(
                            1,
                            Math.ceil(totalMovements / limit)
                        ),
                        totalMovements,
                        limit,
                    },
                },
                "Raw-material movements fetched successfully"
            )
        );
    }
);

const recordFinishedStockAdjustment = asyncHandler(
    async (req: Request, res: Response) => {
        const { variantId } = req.params;

        if (typeof variantId !== "string" || !Types.ObjectId.isValid(variantId)) {
            throw new ApiError(400, "Invalid variant ID");
        }

        const result = await inventoryService.recordVariantAdjustment({
            variantId,
            quantity: req.body.quantity as number,
            direction: req.body.direction as "IN" | "OUT",
            unitCost: req.body.unitCost as number | undefined,
            reason: req.body.reason as
                | "OPENING_INVENTORY"
                | "STOCKTAKE_CORRECTION"
                | "DAMAGE"
                | "WASTAGE"
                | "THEFT"
                | "OTHER_LOSS"
                | "CUSTOMER_RETURN"
                | "OTHER",
            performedBy: req.user?._id?.toString(),
            note: req.body.note,
        });

        return res.status(201).json(
            new ApiResponse(
                201,
                result,
                "Finished-stock adjustment recorded successfully"
            )
        );
    }
);

const recordRawMaterialStockAdjustment = asyncHandler(
    async (req: Request, res: Response) => {
        const { rawMaterialId } = req.params;

        if (
            typeof rawMaterialId !== "string" ||
            !Types.ObjectId.isValid(rawMaterialId)
        ) {
            throw new ApiError(400, "Invalid raw material ID");
        }

        const result = await inventoryService.recordRawMaterialAdjustment({
            rawMaterialId,
            quantityGrams: req.body.quantityGrams as number,
            direction: req.body.direction as "IN" | "OUT",
            unitCostPerGram: req.body.unitCostPerGram as number | undefined,
            reason: req.body.reason as
                | "OPENING_INVENTORY"
                | "STOCKTAKE_CORRECTION"
                | "DAMAGE"
                | "WASTAGE"
                | "THEFT"
                | "OTHER_LOSS"
                | "OTHER",
            performedBy: req.user?._id?.toString(),
            note: req.body.note,
        });

        return res.status(201).json(
            new ApiResponse(
                201,
                result,
                "Raw-material adjustment recorded successfully"
            )
        );
    }
);

export {
    getInventoryOverview,
    getFinishedInventory,
    getRawMaterialInventory,
    getFinishedStockMovements,
    getRawMaterialMovements,
    recordFinishedStockAdjustment,
    recordRawMaterialStockAdjustment,
};
