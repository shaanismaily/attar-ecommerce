import { Product } from "../models/product.model.js";
import { Variant } from "../models/variant.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import mongoose from "mongoose";

const allowedVolumes = [3, 6, 12] as const;
type VariantVolume = (typeof allowedVolumes)[number];

const createVariant = asyncHandler(async (req, res) => {
  const { productId, volume, price, isAvailable, stock, averageCostPerUnit } =
    req.body;

  if (typeof productId !== "string" || !mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  if (
    typeof volume !== "number" ||
    !Number.isInteger(volume) ||
    !allowedVolumes.includes(volume as VariantVolume)
  ) {
    throw new ApiError(400, "Variant volume must be 3, 6, or 12 ml");
  }

  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    throw new ApiError(400, "Price must be a valid number");
  }

  if (
    stock !== undefined &&
    (typeof stock !== "number" || !Number.isInteger(stock) || stock !== 0)
  ) {
    throw new ApiError(
      400,
      "New variants must start with zero stock. Use an audited inventory operation to establish opening stock."
    );
  }

  if (averageCostPerUnit !== undefined) {
    throw new ApiError(
      400,
      "Variant cost is calculated by inventory operations and cannot be set during creation"
    );
  }

  if (isAvailable !== undefined && typeof isAvailable !== "boolean") {
    throw new ApiError(400, "Variant availability must be a boolean");
  }

  const product = await Product.findById(productId);

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const variant = await Variant.create({
    product: productId,
    volume: volume as VariantVolume,
    price,
    isAvailable: isAvailable ?? true,
    stock: 0,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, variant, "Variant created successfully"));
});

const updateVariant = asyncHandler(async (req, res) => {
  const { variantId } = req.params;
  const { product, volume, price, stock, averageCostPerUnit, isAvailable } =
    req.body;

  if (!mongoose.isValidObjectId(variantId)) {
    throw new ApiError(400, "Invalid variant ID");
  }

  if (stock !== undefined || averageCostPerUnit !== undefined) {
    throw new ApiError(
      400,
      "Stock and cost valuation are managed through audited inventory operations"
    );
  }

  if (
    product === undefined &&
    volume === undefined &&
    price === undefined &&
    isAvailable === undefined
  ) {
    throw new ApiError(400, "At least one field is required");
  }

  const variant = await Variant.findById(variantId);
  if (!variant) {
    throw new ApiError(404, "Variant not found");
  }

  if (product !== undefined) {
    throw new ApiError(
      400,
      "A variant cannot be moved to another product after creation"
    );
  }

  if (volume !== undefined) {
    if (
      typeof volume !== "number" ||
      !Number.isInteger(volume) ||
      !allowedVolumes.includes(volume as VariantVolume)
    ) {
      throw new ApiError(400, "Variant volume must be 3, 6, or 12 ml");
    }

    variant.volume = volume as VariantVolume;
  }
  if (price !== undefined) {
    if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
      throw new ApiError(400, "Price must be a valid number");
    }

    variant.price = price;
  }
  if (isAvailable !== undefined) {
    if (typeof isAvailable !== "boolean") {
      throw new ApiError(400, "Variant availability must be a boolean");
    }

    variant.isAvailable = isAvailable;
  }

  await variant.save();

  return res
    .status(200)
    .json(new ApiResponse(200, variant, "Variant updated successfully"));
});

const getVariants = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  const product = await Product.exists({
    _id: productId,
  });

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const variants = await Variant.find({
    product: productId,
  }).sort({ volume: 1 });

  return res
    .status(200)
    .json(new ApiResponse(200, variants, "Variants fetched successfully"));
});

export { createVariant, updateVariant, getVariants };
