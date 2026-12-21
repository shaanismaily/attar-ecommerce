import { Category } from "../models/category.model.js";
import { Product } from "../models/product.model.js";
import { Variant } from "../models/variant.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  deleteFromCloudinary,
  removeTemporaryFile,
  uploadOnCloudinary,
} from "../utils/cloudinary.js";
import slugify from "slugify";
import mongoose from "mongoose";

const parseBoolean = (value: unknown): boolean | undefined => {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }
  return undefined;
};

const escapeRegularExpression = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Storefront APIs may expose availability and stock to support purchase UX, but
// valuation is an internal accounting field and must stay admin-only.
const publicVariantProjection = {
  _id: "$$variant._id",
  volume: "$$variant.volume",
  price: "$$variant.price",
  stock: "$$variant.stock",
  isAvailable: "$$variant.isAvailable",
};

const publicVariantsExpression = {
  $map: {
    input: "$variants",
    as: "variant",
    in: publicVariantProjection,
  },
};

type FragranceNoteSection = {
  description?: string;
  notes: string[];
};

type FragranceNotes = {
  top: FragranceNoteSection;
  heart: FragranceNoteSection;
  base: FragranceNoteSection;
};

type ProductVariantInput = {
  volume: 3 | 6 | 12;
  price: number;
  stock: number;
  isAvailable: boolean;
};

type ProductImage = {
  url: string;
  publicId: string;
};

const createProduct = asyncHandler(async (req, res) => {
  const {
    name,
    tagline,
    description,
    categoryId,
    gender,
    fragranceNotes,
    variants,
    longevity,
    sillage,
    concentration,
    isPublished,
    isBestSeller,
    isFeatured,
    isNewArrival,
  } = req.body;

  // ------------------------------------------
  // Basic validation
  // ------------------------------------------

  if (typeof name !== "string" || !name.trim()) {
    throw new ApiError(400, "Product name is required");
  }

  if (typeof description !== "string" || !description.trim()) {
    throw new ApiError(400, "Product description is required");
  }

  if (typeof categoryId !== "string" || !mongoose.isValidObjectId(categoryId)) {
    throw new ApiError(400, "Invalid category");
  }

  let parsedVariants: unknown;

  try {
    parsedVariants =
      typeof variants === "string" ? JSON.parse(variants) : variants;
  } catch {
    throw new ApiError(400, "Invalid variants format");
  }

  if (!Array.isArray(parsedVariants) || parsedVariants.length === 0) {
    throw new ApiError(400, "At least one variant is required");
  }

  // ------------------------------------------
  // Variants validation
  // ------------------------------------------

  const allowedVolumes = [3, 6, 12] as const;
  const seenVolumes = new Set<number>();
  const validatedVariants: ProductVariantInput[] = parsedVariants.map(
    (variant) => {
      if (!variant || typeof variant !== "object") {
        throw new ApiError(400, "Invalid variant");
      }

      const value = variant as Record<string, unknown>;
      const { volume, price, stock, isAvailable } = value;

      if (volume === undefined || price === undefined) {
        throw new ApiError(400, "Each variant must have volume and price");
      }

      if (
        typeof volume !== "number" ||
        !allowedVolumes.includes(volume as 3 | 6 | 12)
      ) {
        throw new ApiError(400, "Variant volume must be 3, 6, or 12 ml");
      }

      if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
        throw new ApiError(400, "Variant price must be a non-negative number");
      }

      if (
        stock !== undefined &&
        (typeof stock !== "number" ||
          !Number.isInteger(stock) ||
          stock !== 0)
      ) {
        throw new ApiError(
          400,
          "New variants must start with zero stock. Use an audited inventory operation to establish opening stock."
        );
      }

      if ("averageCostPerUnit" in value) {
        throw new ApiError(
          400,
          "Variant cost is calculated by inventory operations and cannot be set during product creation"
        );
      }

      if (isAvailable !== undefined && typeof isAvailable !== "boolean") {
        throw new ApiError(400, "Variant availability must be a boolean");
      }

      if (seenVolumes.has(volume)) {
        throw new ApiError(400, "Each variant must have a unique volume");
      }

      seenVolumes.add(volume);

      return {
        volume: volume as 3 | 6 | 12,
        price,
        stock: 0,
        isAvailable: isAvailable ?? true,
      };
    }
  );

  // ------------------------------------------
  // Gender validation
  // ------------------------------------------

  const allowedGenders = ["men", "women", "unisex"] as const;

  type Gender = (typeof allowedGenders)[number];

  if (
    typeof gender !== "string" ||
    !allowedGenders.includes(gender as Gender)
  ) {
    throw new ApiError(400, "Invalid gender");
  }

  const validatedGender = gender as Gender;

  // ------------------------------------------
  // Fragrance details validation
  // ------------------------------------------

  if (typeof longevity !== "string" || !longevity.trim()) {
    throw new ApiError(400, "Longevity is required");
  }

  if (typeof sillage !== "string" || !sillage.trim()) {
    throw new ApiError(400, "Sillage is required");
  }

  if (typeof concentration !== "string" || !concentration.trim()) {
    throw new ApiError(400, "Concentration is required");
  }

  // ------------------------------------------
  // Parse fragrance notes
  // ------------------------------------------

  const parsedFragranceNotes: FragranceNotes =
    typeof fragranceNotes === "string"
      ? JSON.parse(fragranceNotes)
      : fragranceNotes;

  if (!parsedFragranceNotes || typeof parsedFragranceNotes !== "object") {
    throw new ApiError(400, "Fragrance notes are required");
  }

  const { top, heart, base } = parsedFragranceNotes as FragranceNotes;

  if (!top || !heart || !base) {
    throw new ApiError(400, "Top, heart and base notes are required");
  }

  const productFragranceNotes: FragranceNotes = {
    top: {
      ...(top.description?.trim()
        ? { description: top.description.trim() }
        : {}),
      notes: top.notes.map((note) => note.trim()),
    },

    heart: {
      ...(heart.description?.trim()
        ? { description: heart.description.trim() }
        : {}),
      notes: heart.notes.map((note) => note.trim()),
    },

    base: {
      ...(base.description?.trim()
        ? { description: base.description.trim() }
        : {}),
      notes: base.notes.map((note) => note.trim()),
    },
  };

  // ------------------------------------------
  // Validate note arrays
  // ------------------------------------------

  const isValidNoteSection = (
    section: unknown
  ): section is {
    description?: string;
    notes: string[];
  } => {
    if (!section || typeof section !== "object") {
      return false;
    }

    const value = section as Record<string, unknown>;

    return (
      Array.isArray(value.notes) &&
      value.notes.length > 0 &&
      value.notes.every(
        (note) => typeof note === "string" && note.trim().length > 0
      ) &&
      (value.description === undefined || typeof value.description === "string")
    );
  };

  if (
    !isValidNoteSection(top) ||
    !isValidNoteSection(heart) ||
    !isValidNoteSection(base)
  ) {
    throw new ApiError(400, "Invalid fragrance notes");
  }

  // ------------------------------------------
  // Generate slug
  // ------------------------------------------

  const generatedSlug = slugify(name, {
    lower: true,
    strict: true,
  });

  // ------------------------------------------
  // Images
  // ------------------------------------------

  const imageFiles = req.files as Express.Multer.File[];

  if (!imageFiles || imageFiles.length === 0) {
    throw new ApiError(400, "At least one image is required");
  }

  const imageUrls: ProductImage[] = [];
  const cleanupUploadedImages = async () => {
    for (const image of imageUrls) {
      try {
        await deleteFromCloudinary(image.publicId);
      } catch (cleanupError) {
        // Preserve the original request failure while recording an orphaned
        // upload that requires operational cleanup.
        console.error(
          `Failed to compensate Cloudinary upload ${image.publicId}`,
          { errorName: cleanupError instanceof Error ? cleanupError.name : "UnknownError" },
        );
      }
    }
  };

  // ------------------------------------------
  // Parse booleans
  // ------------------------------------------

  const featured = parseBoolean(isFeatured);

  const bestSeller = parseBoolean(isBestSeller);

  const newArrival = parseBoolean(isNewArrival);

  // New catalogue records stay drafts unless an administrator explicitly
  // publishes them after completing the listing.
  const published = parseBoolean(isPublished) ?? false;

  // ------------------------------------------
  // Create product and variants atomically
  // ------------------------------------------

  let productId: mongoose.Types.ObjectId | undefined;
  let createdVariants: unknown[] = [];
  let productPersisted = false;

  try {
    for (const file of imageFiles) {
      const uploadedImage = await uploadOnCloudinary(file.path);

      if (!uploadedImage) {
        throw new ApiError(500, "Failed to upload image");
      }

      imageUrls.push({
        url: uploadedImage.secure_url,
        publicId: uploadedImage.public_id,
      });
    }

    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        // MongoDB transactions do not support parallel operations on one
        // session. Keep all session-bound reads and writes sequential.
        const existedProduct = await Product.exists({
          slug: generatedSlug,
        }).session(session);

        if (existedProduct) {
          throw new ApiError(409, "Product already exists");
        }

        const category = await Category.findById(categoryId).session(session);

        if (!category) {
          throw new ApiError(404, "Category not found");
        }

        const [product] = await Product.create(
          [
            {
              name: name.trim(),
              ...(typeof tagline === "string" &&
                tagline.trim() && { tagline: tagline.trim() }),
              description: description.trim(),
              category: categoryId,
              gender: validatedGender,
              fragranceNotes: productFragranceNotes,
              longevity: longevity.trim(),
              sillage: sillage.trim(),
              concentration: concentration.trim(),
              images: imageUrls,
              isFeatured: featured,
              isBestSeller: bestSeller,
              isNewArrival: newArrival,
              isPublished: published,
            },
          ],
          { session }
        );

        productId = product._id;
        createdVariants = await Variant.insertMany(
          validatedVariants.map((variant) => ({
            ...variant,
            product: product._id,
          })),
          { session }
        );
      });

      productPersisted = true;
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (!productPersisted) {
      await cleanupUploadedImages();
    }

    throw error;
  }

  if (!productId) {
    throw new ApiError(500, "Something went wrong while creating a product");
  }

  // ------------------------------------------
  // Populate category
  // ------------------------------------------

  const createdProduct = await Product.findById(productId).populate(
    "category",
    "name slug"
  );

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        product: createdProduct,
        variants: createdVariants,
      },
      "Product and variants created successfully"
    )
  );
});

const updateProductImages = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  const imageFiles = req.files as Express.Multer.File[] | undefined;
  if (!imageFiles?.length) {
    throw new ApiError(400, "At least one image is required");
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const oldImages: ProductImage[] = product.images.map((image) => ({
    url: image.url,
    publicId: image.publicId,
  }));
  const newImages: ProductImage[] = [];

  const cleanupNewImages = async () => {
    for (const image of newImages) {
      try {
        await deleteFromCloudinary(image.publicId);
      } catch (cleanupError) {
        console.error(
          `Failed to compensate Cloudinary upload ${image.publicId}`,
        { errorName: cleanupError instanceof Error ? cleanupError.name : "UnknownError" },
        );
      }
    }
  };

  try {
    for (const file of imageFiles) {
      const uploadedImage = await uploadOnCloudinary(file.path);
      if (!uploadedImage) {
        throw new ApiError(500, "Failed to upload image");
      }

      newImages.push({
        url: uploadedImage.secure_url,
        publicId: uploadedImage.public_id,
      });
    }

    product.images = newImages;
    await product.save();
  } catch (error) {
    await cleanupNewImages();
    throw error;
  } finally {
    await Promise.all(
      imageFiles.map((file) => removeTemporaryFile(file.path)),
    );
  }

  for (const image of oldImages) {
    try {
      await deleteFromCloudinary(image.publicId);
    } catch (cleanupError) {
      console.error(
        `Failed to delete replaced Cloudinary image ${image.publicId}`,
        { errorName: cleanupError instanceof Error ? cleanupError.name : "UnknownError" },
      );
    }
  }

  const updatedProduct = await Product.findById(product._id).populate(
    "category",
    "name slug",
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      updatedProduct,
      "Product images updated successfully",
    ),
  );
});

const updateProduct = asyncHandler(async (req, res) => {
  const {
    name,
    tagline,
    description,
    category,
    gender,
    fragranceNotes,
    longevity,
    sillage,
    concentration,
    isFeatured,
    isNewArrival,
    isPublished,
    isBestSeller,
  } = req.body;

  const { productId } = req.params;

  // ------------------------------------------
  // Check if at least one field is provided
  // ------------------------------------------

  const hasUpdate =
    name !== undefined ||
    tagline !== undefined ||
    description !== undefined ||
    category !== undefined ||
    gender !== undefined ||
    fragranceNotes !== undefined ||
    longevity !== undefined ||
    sillage !== undefined ||
    concentration !== undefined ||
    isFeatured !== undefined ||
    isNewArrival !== undefined ||
    isPublished !== undefined ||
    isBestSeller !== undefined;

  if (!hasUpdate) {
    throw new ApiError(400, "At least one field is required");
  }

  // ------------------------------------------
  // Find product
  // ------------------------------------------

  const product = await Product.findById(productId);

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  // ------------------------------------------
  // Name + slug
  // ------------------------------------------

  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim()) {
      throw new ApiError(400, "Product name cannot be empty");
    }

    const newSlug = slugify(name, {
      lower: true,
      strict: true,
    });

    const existingProduct = await Product.findOne({
      slug: newSlug,
      _id: { $ne: product._id },
    });

    if (existingProduct) {
      throw new ApiError(409, "A product with this name already exists");
    }

    product.name = name.trim();
  }

  // ------------------------------------------
  // Tagline
  // ------------------------------------------

  if (tagline !== undefined) {
    if (typeof tagline !== "string") {
      throw new ApiError(400, "Invalid tagline");
    }

    // Allow empty tagline to remove it
    product.tagline = tagline.trim() || undefined;
  }

  // ------------------------------------------
  // Description
  // ------------------------------------------

  if (description !== undefined) {
    if (typeof description !== "string" || !description.trim()) {
      throw new ApiError(400, "Product description cannot be empty");
    }

    product.description = description.trim();
  }

  // ------------------------------------------
  // Category
  // ------------------------------------------

  if (category !== undefined) {
    if (typeof category !== "string" || !mongoose.isValidObjectId(category)) {
      throw new ApiError(400, "Invalid category");
    }

    const categoryExists = await Category.findById(category);

    if (!categoryExists) {
      throw new ApiError(404, "Category not found");
    }

    product.category = categoryExists._id;
  }

  // ------------------------------------------
  // Gender
  // ------------------------------------------

  if (gender !== undefined) {
    const allowedGenders = ["men", "women", "unisex"] as const;

    type Gender = (typeof allowedGenders)[number];

    if (
      typeof gender !== "string" ||
      !allowedGenders.includes(gender as Gender)
    ) {
      throw new ApiError(400, "Invalid gender");
    }

    product.gender = gender as Gender;
  }

  // ------------------------------------------
  // Fragrance notes
  // ------------------------------------------

  if (fragranceNotes !== undefined) {
    let parsedFragranceNotes;

    try {
      parsedFragranceNotes =
        typeof fragranceNotes === "string"
          ? JSON.parse(fragranceNotes)
          : fragranceNotes;
    } catch {
      throw new ApiError(400, "Invalid fragrance notes format");
    }

    if (!parsedFragranceNotes || typeof parsedFragranceNotes !== "object") {
      throw new ApiError(400, "Fragrance notes are required");
    }

    const { top, heart, base } = parsedFragranceNotes as Record<
      string,
      unknown
    >;

    if (!top || !heart || !base) {
      throw new ApiError(400, "Top, heart and base notes are required");
    }

    // ------------------------------------------
    // Validate note sections
    // ------------------------------------------

    const isValidNoteSection = (
      section: unknown
    ): section is {
      description?: string;
      notes: string[];
    } => {
      if (!section || typeof section !== "object") {
        return false;
      }

      const value = section as Record<string, unknown>;

      return (
        Array.isArray(value.notes) &&
        value.notes.length > 0 &&
        value.notes.every(
          (note) => typeof note === "string" && note.trim().length > 0
        ) &&
        (value.description === undefined ||
          typeof value.description === "string")
      );
    };

    if (
      !isValidNoteSection(top) ||
      !isValidNoteSection(heart) ||
      !isValidNoteSection(base)
    ) {
      throw new ApiError(400, "Invalid fragrance notes");
    }

    // ------------------------------------------
    // Update fragrance notes
    // ------------------------------------------

    product.fragranceNotes = {
      top: {
        description: top.description?.trim(),
        notes: top.notes.map((note) => note.trim()),
      },

      heart: {
        description: heart.description?.trim(),
        notes: heart.notes.map((note) => note.trim()),
      },

      base: {
        description: base.description?.trim(),
        notes: base.notes.map((note) => note.trim()),
      },
    };
  }

  // ------------------------------------------
  // Longevity
  // ------------------------------------------

  if (longevity !== undefined) {
    if (typeof longevity !== "string" || !longevity.trim()) {
      throw new ApiError(400, "Longevity cannot be empty");
    }

    product.longevity = longevity.trim();
  }

  // ------------------------------------------
  // Sillage
  // ------------------------------------------

  if (sillage !== undefined) {
    if (typeof sillage !== "string" || !sillage.trim()) {
      throw new ApiError(400, "Sillage cannot be empty");
    }

    product.sillage = sillage.trim();
  }

  // ------------------------------------------
  // Concentration
  // ------------------------------------------

  if (concentration !== undefined) {
    if (typeof concentration !== "string" || !concentration.trim()) {
      throw new ApiError(400, "Concentration cannot be empty");
    }

    product.concentration = concentration.trim();
  }

  // ------------------------------------------
  // Boolean fields
  // ------------------------------------------

  const featured = parseBoolean(isFeatured);

  const bestSeller = parseBoolean(isBestSeller);

  const newArrival = parseBoolean(isNewArrival);

  const published = parseBoolean(isPublished);

  // ------------------------------------------
  // Featured product
  // ------------------------------------------

  if (featured === true) {
    await Product.updateMany(
      {
        _id: {
          $ne: product._id,
        },
      },
      {
        isFeatured: false,
      }
    );

    product.isFeatured = true;
  } else if (featured === false) {
    product.isFeatured = false;
  }

  // ------------------------------------------
  // Other boolean fields
  // ------------------------------------------

  if (published !== undefined) {
    product.isPublished = published;
  }

  if (bestSeller !== undefined) {
    product.isBestSeller = bestSeller;
  }

  if (newArrival !== undefined) {
    product.isNewArrival = newArrival;
  }

  // ------------------------------------------
  // Save product
  // ------------------------------------------

  await product.save();

  // ------------------------------------------
  // Populate category
  // ------------------------------------------

  const updatedProduct = await Product.findById(product._id).populate(
    "category",
    "name slug"
  );

  return res
    .status(200)
    .json(new ApiResponse(200, updatedProduct, "Product updated successfully"));
});

const deleteProduct = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  const session = await mongoose.startSession();
  let archivedProductId: mongoose.Types.ObjectId | undefined;

  try {
    await session.withTransaction(async () => {
      const product = await Product.findById(productId).session(session);

      if (!product) {
        throw new ApiError(404, "Product not found");
      }

      // Catalogue records can be referenced by immutable historical sales,
      // orders, production, and stock records. Archive instead of deleting
      // the product or its images, and make every variant unavailable.
      product.isPublished = false;
      product.isFeatured = false;
      product.isBestSeller = false;
      product.isNewArrival = false;
      await product.save({ session });

      await Variant.updateMany(
        { product: product._id },
        { $set: { isAvailable: false } },
        { session }
      );

      archivedProductId = product._id;
    });
  } finally {
    await session.endSession();
  }

  const archivedProduct = await Product.findById(archivedProductId).populate(
    "category",
    "name slug"
  );

  return res
    .status(200)
    .json(new ApiResponse(200, archivedProduct, "Product archived successfully"));
});

const createGetProductsHandler = (includeUnpublished: boolean) =>
  asyncHandler(async (req, res) => {
  const {
    page = "1",
    limit = "10",
    query,
    bestSeller,
    newArrival,
    gender,
    sortBy,
    category,
    minPrice,
    maxPrice,
    available,
  } = req.query;

  // ------------------------------------------
  // Pagination
  // ------------------------------------------

  const pageNumber = Math.max(1, Number(page) || 1);

  const limitNumber = Math.min(50, Math.max(1, Number(limit) || 10));

  // ------------------------------------------
  // Product-level filters
  // ------------------------------------------

  // Public catalogue callers must never discover drafts. The protected admin
  // catalogue route uses the same safe response projection, but includes
  // unpublished records so staff can finish and publish them.
  const filter: Record<string, unknown> = includeUnpublished
    ? {}
    : { isPublished: true };

  // Search
  if (typeof query === "string" && query.trim()) {
    if (query.trim().length > 100) {
      throw new ApiError(400, "Search query is too long");
    }

    filter.name = {
      $regex: escapeRegularExpression(query.trim()),
      $options: "i",
    };
  }

  // Category
  if (typeof category === "string" && category.trim()) {
    const categorySlugs = category
      .split(",")
      .map((slug) => slug.trim())
      .filter(Boolean);

    const categories = await Promise.all(
      categorySlugs.map((slug) =>
        Category.findOne({ slug }).select("_id").lean()
      )
    );

    const categoryIds = categories
      .filter((category) => category !== null)
      .map((category) => category._id);

    filter.category = {
      $in: categoryIds,
    };
  }

  // Best seller
  if (bestSeller === "true") {
    filter.isBestSeller = true;
  }

  // New arrival
  if (newArrival === "true") {
    filter.isNewArrival = true;
  }

  // Gender
  if (typeof gender === "string" && gender.trim()) {
    const allowedGenders = ["men", "women", "unisex"] as const;

    const genders = gender
      .split(",")
      .map((value) => value.trim())
      .filter((value): value is (typeof allowedGenders)[number] =>
        allowedGenders.includes(value as (typeof allowedGenders)[number])
      );

    if (genders.length === 0) {
      throw new ApiError(400, "Invalid gender");
    }

    filter.gender = {
      $in: genders,
    };
  }

  // ------------------------------------------
  // Price
  // ------------------------------------------

  const minPriceNumber =
    minPrice !== undefined ? Math.max(0, Number(minPrice) || 0) : undefined;

  const maxPriceNumber =
    maxPrice !== undefined ? Math.max(0, Number(maxPrice) || 0) : undefined;

  // ------------------------------------------
  // Sorting
  // ------------------------------------------

  type SortOption =
    "featured" | "price-asc" | "price-desc" | "rating" | "newest";

  const requestedSort =
    typeof sortBy === "string" ? (sortBy as SortOption) : "featured";
  const sortOption: SortOption = [
    "featured",
    "price-asc",
    "price-desc",
    "rating",
    "newest",
  ].includes(requestedSort)
    ? requestedSort
    : "featured";

  // ------------------------------------------
  // Variant filter
  // ------------------------------------------

  const variantFilter: Record<string, unknown> = {};

  // Available / in-stock products
  if (available === "true") {
    variantFilter.isAvailable = true;
    variantFilter.stock = {
      $gt: 0,
    };
  }

  // Price range
  if (minPriceNumber !== undefined || maxPriceNumber !== undefined) {
    const priceFilter: Record<string, number> = {};

    if (minPriceNumber !== undefined) {
      priceFilter.$gte = minPriceNumber;
    }

    if (maxPriceNumber !== undefined) {
      priceFilter.$lte = maxPriceNumber;
    }

    variantFilter.price = priceFilter;
  }

  // ------------------------------------------
  // Aggregation
  // ------------------------------------------

  const pipeline: any[] = [
    // Product filters
    {
      $match: filter,
    },

    // Category
    {
      $lookup: {
        from: "categories",
        localField: "category",
        foreignField: "_id",
        as: "category",
      },
    },

    {
      $unwind: "$category",
    },

    // Variants
    {
      $lookup: {
        from: "variants",
        localField: "_id",
        foreignField: "product",
        as: "variants",
      },
    },

    // --------------------------------------
    // Filter products by variants
    // --------------------------------------

    ...(Object.keys(variantFilter).length > 0
      ? [
          {
            $match: {
              variants: {
                $elemMatch: variantFilter,
              },
            },
          },
        ]
      : []),

    // --------------------------------------
    // Calculate lowest available price
    // --------------------------------------

    {
      $addFields: {
        minPrice: {
          $min: {
            $map: {
              input: {
                $filter: {
                  input: "$variants",
                  as: "variant",
                  cond: {
                    $and: [
                      "$$variant.isAvailable",
                      {
                        $gt: ["$$variant.stock", 0],
                      },
                    ],
                  },
                },
              },
              as: "variant",
              in: "$$variant.price",
            },
          },
        },
      },
    },

    // Calculate the average review rating for rating-based sorting.
    {
      $lookup: {
        from: "reviews",
        localField: "_id",
        foreignField: "product",
        as: "reviews",
      },
    },

    {
      $addFields: {
        averageRating: { $ifNull: [{ $avg: "$reviews.rating" }, 0] },
      },
    },

    // --------------------------------------
    // Sorting
    // --------------------------------------

    {
      $sort:
        sortOption === "price-asc"
          ? { minPrice: 1, createdAt: -1, _id: 1 }
          : sortOption === "price-desc"
            ? { minPrice: -1, createdAt: -1, _id: 1 }
            : sortOption === "rating"
              ? { averageRating: -1, createdAt: -1, _id: 1 }
              : sortOption === "newest"
                ? { createdAt: -1, _id: 1 }
                : { isFeatured: -1, createdAt: -1, _id: 1 },
    },

    // --------------------------------------
    // Pagination
    // --------------------------------------

    {
      $skip: (pageNumber - 1) * limitNumber,
    },

    {
      $limit: limitNumber,
    },

    // --------------------------------------
    // Response shape
    // --------------------------------------

    {
      $project: {
        _id: 1,

        name: 1,
        slug: 1,
        tagline: 1,
        description: 1,

        images: 1,

        gender: 1,

        fragranceNotes: 1,
        longevity: 1,
        sillage: 1,
        concentration: 1,

        startingPrice: "$minPrice",

        isFeatured: 1,
        isBestSeller: 1,
        isNewArrival: 1,
        isPublished: 1,

        category: {
          _id: 1,
          name: 1,
          slug: 1,
        },

        variants: publicVariantsExpression,
        createdAt: 1,
        updatedAt: 1,
      },
    },
  ];

  const [products, totalProducts] = await Promise.all([
    Product.aggregate(pipeline),

    Product.aggregate([
      {
        $match: filter,
      },

      {
        $lookup: {
          from: "variants",
          localField: "_id",
          foreignField: "product",
          as: "variants",
        },
      },

      ...(Object.keys(variantFilter).length > 0
        ? [
            {
              $match: {
                variants: {
                  $elemMatch: variantFilter,
                },
              },
            },
          ]
        : []),

      {
        $count: "total",
      },
    ]),
  ]);

  const priceRangeResult = await Product.aggregate([
    ...(includeUnpublished
      ? []
      : [
          {
            $match: {
              isPublished: true,
            },
          },
        ]),
    {
      $lookup: {
        from: "variants",
        localField: "_id",
        foreignField: "product",
        as: "variants",
      },
    },
    { $unwind: "$variants" },
    {
      $match: {
        "variants.isAvailable": true,
        "variants.stock": { $gt: 0 },
      },
    },
    {
      $group: {
        _id: null,
        min: { $min: "$variants.price" },
        max: { $max: "$variants.price" },
      },
    },
  ]);

  const total = totalProducts[0]?.total ?? 0;
  const priceRange = priceRangeResult[0] ?? { min: 0, max: 0 };

  const totalPages = Math.ceil(total / limitNumber);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        products,
        page: pageNumber,
        limit: limitNumber,
        totalProducts: total,
        totalPages,
        priceRange: {
          min: priceRange.min,
          max: priceRange.max,
        },
      },
      "Products fetched successfully"
    )
  );
  });

const getProducts = createGetProductsHandler(false);
const getAdminProducts = createGetProductsHandler(true);

const getProduct = asyncHandler(async (req, res) => {
  const { slug } = req.params;

  if (typeof slug !== "string" || !slug.trim()) {
    throw new ApiError(400, "Slug is required");
  }

  const product = await Product.aggregate([
    {
      $match: {
        slug: slug.trim().toLowerCase(),
        isPublished: true,
      },
    },
    {
      $lookup: {
        from: "categories",
        localField: "category",
        foreignField: "_id",
        as: "category",
      },
    },
    {
      $unwind: "$category",
    },
    {
      $lookup: {
        from: "variants",
        localField: "_id",
        foreignField: "product",
        as: "variants",
      },
    },
    {
      $project: {
        _id: 1,
        name: 1,
        slug: 1,
        tagline: 1,
        description: 1,

        category: {
          _id: "$category._id",
          name: "$category.name",
          slug: "$category.slug",
        },

        gender: 1,

        fragranceNotes: 1,

        longevity: 1,
        sillage: 1,
        concentration: 1,

        images: 1,

        isFeatured: 1,
        isBestSeller: 1,
        isNewArrival: 1,
        isPublished: 1,

        variants: publicVariantsExpression,

        createdAt: 1,
        updatedAt: 1,
      },
    },
  ]);

  if (product.length === 0) {
    throw new ApiError(404, "Product not found");
  }

  const relatedProducts = await Product.aggregate([
    {
      $match: {
        category: product[0].category._id,
        _id: { $ne: product[0]._id },
        isPublished: true,
      },
    },
    {
      $lookup: {
        from: "variants",
        localField: "_id",
        foreignField: "product",
        as: "variants",
      },
    },
    {
      $match: {
        variants: {
          $elemMatch: {
            isAvailable: true,
            stock: { $gt: 0 },
          },
        },
      },
    },
    {
      $lookup: {
        from: "categories",
        localField: "category",
        foreignField: "_id",
        as: "category",
      },
    },
    {
      $unwind: "$category",
    },
    {
      $addFields: {
        startingPrice: {
          $min: {
            $map: {
              input: {
                $filter: {
                  input: "$variants",
                  as: "variant",
                  cond: {
                    $and: [
                      "$$variant.isAvailable",
                      {
                        $gt: ["$$variant.stock", 0],
                      },
                    ],
                  },
                },
              },
              as: "variant",
              in: "$$variant.price",
            },
          },
        },
      },
    },
    {
      $project: {
        _id: 1,
        name: 1,
        slug: 1,
        tagline: 1,
        description: 1,
        images: 1,

        category: {
          _id: "$category._id",
          name: "$category.name",
          slug: "$category.slug",
        },

        startingPrice: 1,
        variants: publicVariantsExpression,

        isFeatured: 1,
        isBestSeller: 1,
        isNewArrival: 1,
      },
    },
    {
      $limit: 4,
    },
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        product: product[0],
        relatedProducts,
      },
      "Product fetched successfully"
    )
  );
});

const getFeaturedProduct = asyncHandler(async (_, res) => {
  const featuredProduct = await Product.findOne({
    isFeatured: true,
    isPublished: true,
  })
    .populate("category", "name slug")
    .lean();

  if (!featuredProduct) {
    throw new ApiError(404, "No featured product found");
  }

  const variants = await Variant.find({
    product: featuredProduct._id,
    isAvailable: true,
    stock: { $gt: 0 },
  })
    .select("price")
    .lean();

  const startingPrice =
    variants.length > 0
      ? Math.min(...variants.map((variant) => variant.price))
      : null;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        ...featuredProduct,
        startingPrice,
      },
      "Featured product fetched successfully"
    )
  );
});

export {
  createProduct,
  updateProductImages,
  updateProduct,
  deleteProduct,
  getAdminProducts,
  getProducts,
  getProduct,
  getFeaturedProduct,
};
