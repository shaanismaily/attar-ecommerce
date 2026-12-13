import { useState, type ChangeEvent } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { ImagePlus, X } from "lucide-react";
import type {
  CreateProductData,
  Product,
  ProductImage,
  UpdateProductData,
} from "../api/products";
import type { UpdateVariantData } from "../api/variants";
import Input from "./Input";

export type ProductCategoryOption = { _id: string; name: string };

type ProductFormValues = Omit<
  CreateProductData,
  "images" | "fragranceNotes"
> & {
  topNotes: string;
  topDescription?: string;
  heartNotes: string;
  heartDescription?: string;
  baseNotes: string;
  baseDescription?: string;
};

type CreateProductFormProps = {
  mode?: "create";
  categories: ProductCategoryOption[];
  onSubmit: (data: CreateProductData) => Promise<unknown>;
  onCancel?: () => void;
};

type EditProductFormProps = {
  mode: "edit";
  product: Product;
  categories: ProductCategoryOption[];
  onSubmit: (data: UpdateProductData) => Promise<unknown>;
  onUpdateVariant: (
    variantId: string,
    data: UpdateVariantData,
  ) => Promise<unknown>;
  onUpdateImages: (images: File[]) => Promise<ProductImage[]>;
  onCancel?: () => void;
};

type ProductFormProps = CreateProductFormProps | EditProductFormProps;

type VariantDraft = {
  id: string;
  volume: number;
  price: number;
  stock: number;
  isAvailable: boolean;
  savedPrice: number;
  savedAvailability: boolean;
};

const MAX_PRODUCT_IMAGES = 5;
const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const splitNotes = (value: string) =>
  value
    .split(",")
    .map((note) => note.trim())
    .filter(Boolean);

const errorMessage = (message?: string) => message ?? "Invalid value";

const imageKey = (file: File) =>
  `${file.name}-${file.size}-${file.lastModified}`;

function ProductForm(props: ProductFormProps) {
  const { categories, onCancel } = props;
  const isEditing = props.mode === "edit";
  const editingProduct = isEditing ? props.product : undefined;
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [currentImages, setCurrentImages] = useState<ProductImage[]>(
    () => editingProduct?.images ?? [],
  );
  const [imageError, setImageError] = useState<string | null>(null);
  const [savingImages, setSavingImages] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>(() =>
    editingProduct?.variants.map((variant) => ({
      id: variant._id,
      volume: variant.volume,
      price: variant.price,
      stock: variant.stock,
      isAvailable: variant.isAvailable,
      savedPrice: variant.price,
      savedAvailability: variant.isAvailable,
    })) ?? [],
  );
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    defaultValues: {
      name: editingProduct?.name,
      tagline: editingProduct?.tagline ?? "",
      description: editingProduct?.description,
      categoryId: editingProduct?.category._id,
      gender: editingProduct?.gender,
      topNotes: editingProduct?.fragranceNotes.top.notes.join(", ") ?? "",
      topDescription: editingProduct?.fragranceNotes.top.description ?? "",
      heartNotes:
        editingProduct?.fragranceNotes.heart.notes.join(", ") ?? "",
      heartDescription:
        editingProduct?.fragranceNotes.heart.description ?? "",
      baseNotes: editingProduct?.fragranceNotes.base.notes.join(", ") ?? "",
      baseDescription: editingProduct?.fragranceNotes.base.description ?? "",
      longevity: editingProduct?.longevity,
      sillage: editingProduct?.sillage,
      concentration: editingProduct?.concentration,
      isFeatured: editingProduct?.isFeatured ?? false,
      isBestSeller: editingProduct?.isBestSeller ?? false,
      isNewArrival: editingProduct?.isNewArrival ?? false,
      isPublished: editingProduct?.isPublished ?? false,
      variants: [{ volume: 3, price: 0, stock: 0, isAvailable: true }],
    },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "variants",
  });

  const addImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (!files.length) return;

    if (files.some((file) => !SUPPORTED_IMAGE_TYPES.has(file.type))) {
      setImageError("Choose JPG, PNG, WebP, or AVIF image files.");
      return;
    }

    if (files.some((file) => file.size > MAX_PRODUCT_IMAGE_BYTES)) {
      setImageError("Each image must be 5 MB or smaller.");
      return;
    }

    const existingImages = new Set(selectedImages.map(imageKey));
    const newImages = files.filter((file) => !existingImages.has(imageKey(file)));
    const availableSlots = MAX_PRODUCT_IMAGES - selectedImages.length;

    if (availableSlots <= 0) {
      setImageError(`You can upload up to ${MAX_PRODUCT_IMAGES} images.`);
      return;
    }

    if (newImages.length > availableSlots) {
      setImageError(
        `Only ${availableSlots} more image${availableSlots === 1 ? "" : "s"} can be added.`,
      );
    } else {
      setImageError(null);
    }

    setSelectedImages((images) => [
      ...images,
      ...newImages.slice(0, availableSlots),
    ]);
  };

  const removeImage = (index: number) => {
    setSelectedImages((images) =>
      images.filter((_, imageIndex) => imageIndex !== index),
    );
    setImageError(null);
  };

  const saveProductImages = async () => {
    if (props.mode !== "edit") return;

    if (selectedImages.length === 0) {
      setImageError("Choose at least one replacement image.");
      return;
    }

    setImageError(null);
    setSavingImages(true);

    try {
      const updatedImages = await props.onUpdateImages(selectedImages);
      setCurrentImages(updatedImages);
      setSelectedImages([]);
    } catch (error) {
      setImageError(
        error instanceof Error
          ? error.message
          : "Could not replace product images.",
      );
    } finally {
      setSavingImages(false);
    }
  };

  const updateVariantDraft = (
    variantId: string,
    changes: Partial<Pick<VariantDraft, "price" | "isAvailable">>,
  ) => {
    setVariantDrafts((variants) =>
      variants.map((variant) =>
        variant.id === variantId ? { ...variant, ...changes } : variant,
      ),
    );
  };

  const saveVariant = async (variant: VariantDraft) => {
    if (props.mode !== "edit") return;

    if (!Number.isFinite(variant.price) || variant.price < 0) {
      setVariantError(`Enter a valid price for the ${variant.volume} ml variant.`);
      return;
    }

    setVariantError(null);
    setSavingVariantId(variant.id);

    try {
      await props.onUpdateVariant(variant.id, {
        price: variant.price,
        isAvailable: variant.isAvailable,
      });
      setVariantDrafts((variants) =>
        variants.map((draft) =>
          draft.id === variant.id
            ? {
                ...draft,
                savedPrice: draft.price,
                savedAvailability: draft.isAvailable,
              }
            : draft,
        ),
      );
    } catch (error) {
      setVariantError(
        error instanceof Error ? error.message : "Could not update the variant.",
      );
    } finally {
      setSavingVariantId(null);
    }
  };

  const submitProduct = async (data: ProductFormValues) => {
    setSubmitError(null);

    if (!isEditing && selectedImages.length === 0) {
      setImageError("Add at least one product image.");
      return;
    }

    const volumes = data.variants.map((variant) => variant.volume);
    if (!isEditing && new Set(volumes).size !== volumes.length) {
      setSubmitError("Each variant must use a different volume.");
      return;
    }

    const fragranceNotes = {
      top: {
        description: data.topDescription?.trim() || undefined,
        notes: splitNotes(data.topNotes),
      },
      heart: {
        description: data.heartDescription?.trim() || undefined,
        notes: splitNotes(data.heartNotes),
      },
      base: {
        description: data.baseDescription?.trim() || undefined,
        notes: splitNotes(data.baseNotes),
      },
    };

    try {
      if (props.mode === "edit") {
        const updateData: UpdateProductData = {
          name: data.name.trim(),
          tagline: data.tagline?.trim() ?? "",
          description: data.description.trim(),
          category: data.categoryId,
          gender: data.gender,
          fragranceNotes,
          longevity: data.longevity.trim(),
          sillage: data.sillage.trim(),
          concentration: data.concentration.trim(),
          isFeatured: data.isFeatured,
          isBestSeller: data.isBestSeller,
          isNewArrival: data.isNewArrival,
          isPublished: data.isPublished,
        };
        await props.onSubmit(updateData);
      } else {
        const createData: CreateProductData = {
          name: data.name.trim(),
          tagline: data.tagline?.trim() || undefined,
          description: data.description.trim(),
          categoryId: data.categoryId,
          gender: data.gender,
          images: selectedImages,
          fragranceNotes,
          longevity: data.longevity.trim(),
          sillage: data.sillage.trim(),
          concentration: data.concentration.trim(),
          isFeatured: data.isFeatured,
          isBestSeller: data.isBestSeller,
          isNewArrival: data.isNewArrival,
          isPublished: data.isPublished,
          variants: data.variants.map((variant) => ({
            volume: variant.volume,
            price: variant.price,
            isAvailable: variant.isAvailable,
            stock: 0,
          })),
        };
        await props.onSubmit(createData);
      }

      reset();
      setSelectedImages([]);
      setImageError(null);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to save product.",
      );
    }
  };

  const noteValidation = (value: string) =>
    splitNotes(value).length > 0 || "Enter at least one note";

  return (
    <form onSubmit={handleSubmit(submitProduct)} className="mt-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <Input
            label="PRODUCT NAME"
            className="input-luxury"
            {...register("name", { required: "Product name is required" })}
          />
          {errors.name && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.name.message)}
            </p>
          )}
        </div>
        <div>
          <Input
            label="TAGLINE (OPTIONAL)"
            className="input-luxury"
            {...register("tagline")}
          />
        </div>

        <div className="md:col-span-2">
          <label
            className="mb-2 block text-[0.68rem] tracking-[0.15em] uppercase text-[#888]"
            htmlFor="product-description"
          >
            DESCRIPTION
          </label>
          <textarea
            id="product-description"
            className="input-luxury min-h-28 w-full"
            {...register("description", {
              required: "Product description is required",
            })}
          />
          {errors.description && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.description.message)}
            </p>
          )}
        </div>

        <div>
          <label
            className="mb-2 block text-[0.68rem] tracking-[0.15em] uppercase text-[#888]"
            htmlFor="product-category"
          >
            CATEGORY
          </label>
          <select
            id="product-category"
            className="input-luxury w-full"
            {...register("categoryId", { required: "Category is required" })}
          >
            <option value="" disabled>
              Select a category
            </option>
            {categories.map((category) => (
              <option key={category._id} value={category._id}>
                {category.name}
              </option>
            ))}
          </select>
          {errors.categoryId && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.categoryId.message)}
            </p>
          )}
        </div>

        <div className="md:col-span-2">
            <label className="mb-2 block text-[0.68rem] tracking-[0.15em] uppercase text-[#888]">
              PRODUCT IMAGES
            </label>
            <div className="rounded border border-dashed border-[#d7d1c5] p-4">
              {isEditing && currentImages.length > 0 && (
                <div>
                  <p className="text-xs text-[#777]">Current images</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {currentImages.map((image, index) => (
                      <img
                        key={image.publicId}
                        src={image.url}
                        alt={`Current product image ${index + 1}`}
                        className="h-16 w-16 border border-[#e8e4d8] object-cover"
                      />
                    ))}
                  </div>
                </div>
              )}
              <input
                id="product-images"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                onChange={addImages}
                className="sr-only"
              />
              <label
                htmlFor="product-images"
                className="btn-outline mt-3 inline-flex min-h-10 cursor-pointer items-center gap-2 px-4 py-2 text-xs"
              >
                <ImagePlus size={16} />
                {isEditing ? "Choose replacement images" : "Add images"}
              </label>
              <p className="mt-2 text-xs text-[#777]">
                {isEditing
                  ? `Choose 1–${MAX_PRODUCT_IMAGES} images, then explicitly replace the complete current set.`
                  : `Select several images at once or add more later. Up to ${MAX_PRODUCT_IMAGES} images, 5 MB each.`}
              </p>
              {selectedImages.length > 0 && (
                <ul className="mt-4 divide-y divide-[#eeeae1] border-t border-[#eeeae1]">
                  {selectedImages.map((image, index) => (
                    <li
                      key={imageKey(image)}
                      className="flex items-center gap-3 py-2 text-sm"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#f3f0e8] text-[0.65rem] font-medium text-[#0F5132]">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[#555]">
                        {image.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="rounded p-1 text-[#999] transition-colors hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove ${image.name}`}
                        title="Remove image"
                      >
                        <X size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {isEditing && (
                <button
                  type="button"
                  onClick={() => void saveProductImages()}
                  disabled={selectedImages.length === 0 || savingImages}
                  className="btn-primary mt-4 min-h-10 px-4 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingImages ? "Replacing images…" : "Replace product images"}
                </button>
              )}
              {imageError && (
                <p role="alert" className="mt-3 text-sm text-red-500">
                  {imageError}
                </p>
              )}
            </div>
        </div>
        {isEditing && (
          <>
            <p className="md:col-span-2 rounded border border-[#e8e4d8] bg-[#fcfbf8] px-4 py-3 text-sm text-[#777]">
              Stock and cost valuation remain managed through the inventory workflow.
            </p>
            <section className="md:col-span-2 rounded border border-[#e8e4d8] p-4 sm:p-5">
              <div>
                <p
                  className="text-sm font-semibold text-[#222]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  VARIANTS & PRICING
                </p>
                <p className="mt-1 text-xs text-[#777]">
                  Update a variant’s online selling price or availability. Each row saves independently and never changes stock or cost.
                </p>
              </div>
              {variantDrafts.length ? (
                <div className="mt-4 space-y-3">
                  {variantDrafts.map((variant) => {
                    const isDirty =
                      variant.price !== variant.savedPrice ||
                      variant.isAvailable !== variant.savedAvailability;
                    const isSaving = savingVariantId === variant.id;

                    return (
                      <div
                        key={variant.id}
                        className="grid gap-3 rounded border border-[#eeeae1] p-4 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,0.8fr)_auto_auto] sm:items-end"
                      >
                        <div>
                          <p className="font-medium text-[#333]">
                            {variant.volume} ml
                          </p>
                          <p className="mt-1 text-xs text-[#888]">
                            Current stock: {variant.stock} unit{variant.stock === 1 ? "" : "s"}
                          </p>
                        </div>
                        <div>
                          <label
                            className="mb-2 block text-[0.68rem] tracking-[0.15em] uppercase text-[#888]"
                            htmlFor={`variant-price-${variant.id}`}
                          >
                            SELLING PRICE
                          </label>
                          <input
                            id={`variant-price-${variant.id}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={Number.isFinite(variant.price) ? variant.price : ""}
                            onChange={(event) =>
                              updateVariantDraft(variant.id, {
                                price: event.currentTarget.valueAsNumber,
                              })
                            }
                            className="input-luxury w-full"
                          />
                        </div>
                        <label className="flex min-h-11 items-center gap-2 text-sm text-[#555]">
                          <input
                            type="checkbox"
                            checked={variant.isAvailable}
                            onChange={(event) =>
                              updateVariantDraft(variant.id, {
                                isAvailable: event.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#0F5132]"
                          />
                          Available
                        </label>
                        <button
                          type="button"
                          onClick={() => void saveVariant(variant)}
                          disabled={!isDirty || isSaving}
                          className="btn-outline min-h-11 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isSaving ? "Saving…" : isDirty ? "Save price" : "Saved"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[#777]">
                  No variants are available for this product.
                </p>
              )}
              {variantError && (
                <p role="alert" className="mt-3 text-sm text-red-500">
                  {variantError}
                </p>
              )}
            </section>
          </>
        )}

        <div className="md:col-span-2">
          <p
            className="mb-3 text-sm font-semibold text-[#222]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            GENDER
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            <Input
              type="radio"
              label="MEN"
              value="men"
              {...register("gender", { required: "Gender is required" })}
            />
            <Input
              type="radio"
              label="WOMEN"
              value="women"
              {...register("gender", { required: "Gender is required" })}
            />
            <Input
              type="radio"
              label="UNISEX"
              value="unisex"
              {...register("gender", { required: "Gender is required" })}
            />
          </div>
          {errors.gender && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.gender.message)}
            </p>
          )}
        </div>

        <div>
          <Input
            label="SILLAGE"
            className="input-luxury"
            {...register("sillage", { required: "Sillage is required" })}
          />
          {errors.sillage && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.sillage.message)}
            </p>
          )}
        </div>
        <div>
          <Input
            label="CONCENTRATION"
            className="input-luxury"
            {...register("concentration", {
              required: "Concentration is required",
            })}
          />
          {errors.concentration && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.concentration.message)}
            </p>
          )}
        </div>
        <div>
          <Input
            label="LONGEVITY"
            className="input-luxury"
            {...register("longevity", { required: "Longevity is required" })}
          />
          {errors.longevity && (
            <p className="mt-1 text-sm text-red-500">
              {errorMessage(errors.longevity.message)}
            </p>
          )}
        </div>

        <div className="md:col-span-2">
          <p
            className="mb-1 text-sm font-semibold text-[#222]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            FRAGRANCE NOTES
          </p>
          <p className="mb-3 text-xs text-[#888]">
            Separate notes with commas. Each layer requires at least one note.
          </p>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {(
              [
                ["top", "TOP NOTES"],
                ["heart", "HEART NOTES"],
                ["base", "BASE NOTES"],
              ] as const
            ).map(([tier, label]) => (
              <div key={tier} className="rounded border border-[#e8e4d8] p-4">
                <Input
                  label={label}
                  placeholder="Bergamot, lemon"
                  className="input-luxury"
                  {...register(`${tier}Notes`, { validate: noteValidation })}
                />
                {errors[`${tier}Notes`] && (
                  <p className="mt-1 text-sm text-red-500">
                    {errorMessage(errors[`${tier}Notes`]?.message)}
                  </p>
                )}
                <Input
                  label="DESCRIPTION (OPTIONAL)"
                  className="input-luxury mt-3"
                  {...register(`${tier}Description`)}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-3 md:col-span-2">
          <Input label="FEATURED" type="checkbox" {...register("isFeatured")} />
          <Input
            label="BEST SELLER"
            type="checkbox"
            {...register("isBestSeller")}
          />
          <Input
            label="NEW ARRIVAL"
            type="checkbox"
            {...register("isNewArrival")}
          />
          <Input
            label="PUBLISHED"
            type="checkbox"
            {...register("isPublished")}
          />
        </div>

        {!isEditing && (
          <div className="md:col-span-2">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div>
                <p
                  className="text-sm font-semibold text-[#222]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  VARIANTS
                </p>
                <p className="mt-1 text-xs text-[#888]">
                  Add each bottle size and its online selling price. New variants
                  start at zero stock; establish quantity and cost through the
                  audited inventory workflow.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  append({ volume: 6, price: 0, stock: 0, isAvailable: true })
                }
                disabled={fields.length === 3}
                className="btn-outline px-4 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40"
              >
                + Add variant
              </button>
            </div>

            <div className="space-y-3">
              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid grid-cols-1 gap-3 rounded border border-[#e8e4d8] p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]"
                >
                  <div>
                    <label
                      className="mb-2 block text-[0.68rem] tracking-[0.15em] uppercase text-[#888]"
                      htmlFor={`variant-volume-${field.id}`}
                    >
                      VOLUME
                    </label>
                    <select
                      id={`variant-volume-${field.id}`}
                      className="input-luxury w-full"
                      {...register(`variants.${index}.volume`, {
                        valueAsNumber: true,
                        validate: (value) =>
                          [3, 6, 12].includes(value) ||
                          "Select a supported volume",
                      })}
                    >
                      <option value={3}>3 ml</option>
                      <option value={6}>6 ml</option>
                      <option value={12}>12 ml</option>
                    </select>
                    {errors.variants?.[index]?.volume && (
                      <p className="mt-1 text-sm text-red-500">
                        {errorMessage(errors.variants[index]?.volume?.message)}
                      </p>
                    )}
                  </div>
                  <div>
                    <Input
                      label="PRICE"
                      type="number"
                      min="0"
                      step="0.01"
                      className="input-luxury"
                      {...register(`variants.${index}.price`, {
                        valueAsNumber: true,
                        min: { value: 0, message: "Price cannot be negative" },
                        validate: (value) =>
                          Number.isFinite(value) || "Price is required",
                      })}
                    />
                    {errors.variants?.[index]?.price && (
                      <p className="mt-1 text-sm text-red-500">
                        {errorMessage(errors.variants[index]?.price?.message)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-end pb-1">
                    <Input
                      label="AVAILABLE"
                      type="checkbox"
                      {...register(`variants.${index}.isAvailable`)}
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      disabled={fields.length === 1}
                      className="text-xs font-medium uppercase tracking-[0.12em] text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {submitError && (
        <p role="alert" className="mt-4 text-sm text-red-500">
          {submitError}
        </p>
      )}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:gap-4">
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary min-h-11 flex-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Save product details"
              : "Save product"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn-outline min-h-11 flex-1"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export default ProductForm;
