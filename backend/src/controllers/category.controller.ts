import { Category } from "../models/category.model.js";
import { Product } from "../models/product.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { deleteFromCloudinary, uploadOnCloudinary } from "../utils/cloudinary.js";
import slugify from "slugify";

const createCategory = asyncHandler( async(req, res) => {
    const { name, description, isActive } = req.body

    if (!name || !description) {
        throw new ApiError(400, "All fields are required")
    }

    const existingCategory = await Category.findOne({ name });
    if (existingCategory) {
        throw new ApiError(409, "Category already exists")
    }

    const imageLocalPath = req.file?.path
    if (!imageLocalPath) {
        throw new ApiError(400, "Image is required")
    }

    const imageFile = await uploadOnCloudinary(imageLocalPath)
    if (!imageFile) {
        throw new ApiError(500, "Image upload failed")
    }

    const isActiveValue =
    isActive === undefined
        ? true
        : isActive === "true" || isActive === true;

    const category = await Category.create({
        name,
        description,
        isActive: isActiveValue,
        image: imageFile.secure_url,
        imagePublicId: imageFile.public_id
    })

    return res.status(201).json(
        new ApiResponse(201, category, "Category created successfully")
    )
})

const findCategories = (includeInactive: boolean) =>
    Category.aggregate([
        ...(includeInactive ? [] : [{ $match: { isActive: true } }]),
        {
            $lookup: {
                from: "products",
                let: { categoryId: "$_id" },
                pipeline: [
                    { $match: { $expr: { $eq: ["$category", "$$categoryId"] } } },
                    { $count: "count" }
                ],
                as: "productStats"
            }
        },
        {
            $set: {
                productCount: { $ifNull: [{ $arrayElemAt: ["$productStats.count", 0] }, 0] }
            }
        },
        { $project: { productStats: 0 } },
        { $sort: { createdAt: -1 } }
    ]);

const getAllCategories = asyncHandler(async (_, res) => {
    const categories = await findCategories(false);

    return res.status(200).json(
        new ApiResponse(200, categories, "Active categories fetched successfully")
    )
});

const getAllAdminCategories = asyncHandler(async (_, res) => {
    const categories = await findCategories(true);

    return res.status(200).json(
        new ApiResponse(200, categories, "All categories fetched successfully")
    );
});

const getCategoryById = asyncHandler(async (req, res) => {
    const category = await Category.findOne({
        _id: req.params.categoryId,
        isActive: true,
    });

    if (!category) throw new ApiError(404, "Category not found");

    return res.status(200).json(
        new ApiResponse(200, category, "Category fetched successfully")
    );
});

const updateCategory = asyncHandler(async (req, res) => {
    const { name, description, isActive } = req.body;

    if (name === undefined && description === undefined && isActive === undefined) {
        throw new ApiError(400, "At least one field is required");
    }

    const category = await Category.findById(req.params.categoryId);

    if (!category) throw new ApiError(404, "Category not found");

    if (name !== undefined) {
        if (!name.trim()) throw new ApiError(400, "Category name cannot be empty");

        const newSlug = slugify(name, {
            lower: true,
            strict: true
        });

        const existingCategory = await Category.findOne({
            slug: newSlug,
            _id: { $ne: category._id }
        });

        if (existingCategory) {
            throw new ApiError(409, "A category with this name already exists");
        }

        // The pre("validate") hook regenerates the slug when this is saved.
        category.name = name;
    }

    if (description !== undefined) {
        if (!description.trim()) throw new ApiError(400, "Category description cannot be empty");
        category.description = description;
    }

    if (isActive !== undefined) {
        category.isActive = isActive === "true" || isActive === true;
    }

    await category.save();

    return res.status(200).json(
        new ApiResponse(200, category, "Category updated successfully")
    );
});

const updateImage = asyncHandler(async (req, res) => {
    const imageLocalPath = req.file?.path;

    if (!imageLocalPath) throw new ApiError(400, "Image is required");

    const category = await Category.findById(req.params.categoryId);

    if (!category) throw new ApiError(404, "Category not found");

    const uploadedImage = await uploadOnCloudinary(imageLocalPath);

    if (!uploadedImage) throw new ApiError(500, "Image upload failed");

    const oldImagePublicId = category.imagePublicId;
    category.image = uploadedImage.secure_url;
    category.imagePublicId = uploadedImage.public_id;
    await category.save();

    if (oldImagePublicId) await deleteFromCloudinary(oldImagePublicId);

    return res.status(200).json(
        new ApiResponse(200, category, "Category image updated successfully")
    );
});

const deleteCategory = asyncHandler(async (req, res) => {
    const category = await Category.findById(req.params.categoryId);

    if (!category) throw new ApiError(404, "Category not found");

    // Preserve the category relationship for products and their historical
    // inventory/sales records. An inactive category is hidden from ordinary
    // catalogue use without losing accounting context.
    const hasProducts = await Product.exists({ category: category._id });

    if (hasProducts) {
        category.isActive = false;
        await category.save();

        return res.status(200).json(
            new ApiResponse(200, category, "Category archived because it is referenced by products")
        );
    }

    await Category.deleteOne({ _id: category._id });

    if (category.imagePublicId) {
        await deleteFromCloudinary(category.imagePublicId);
    }

    return res.status(200).json(
        new ApiResponse(200, null, "Category deleted successfully")
    );
});

export {
    createCategory,
    getAllCategories,
    getAllAdminCategories,
    getCategoryById,
    updateCategory,
    updateImage,
    deleteCategory
}
