import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Pencil, Plus, Power, Trash2, X } from "lucide-react";
import {
  createCategory,
  deleteCategory,
  updateCategory,
  updateImage,
  type Collection,
} from "../../api/collections";
import useCollections from "../../hooks/useCollection";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const getImageValidationError = (selectedImage: File | null, imageRequired: boolean) => {
  if (!selectedImage) {
    return imageRequired ? "Please choose an image for the category." : null;
  }

  if (!SUPPORTED_IMAGE_TYPES.has(selectedImage.type)) {
    return "Choose a JPG, PNG, WebP, or AVIF image.";
  }

  if (selectedImage.size > MAX_IMAGE_BYTES) {
    return "The image must be 5 MB or smaller.";
  }

  return null;
};

function Categories() {
  const { collections, loading, error, refetch } = useCollections({
    includeInactive: true,
  });
  const [open, setOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Collection | null>(
    null,
  );
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const resetImageSelection = () => {
    setImage(null);
    setImageError(null);

    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    resetImageSelection();
    setIsActive(true);
    setEditingCategory(null);
    setOpen(false);
  };

  const openCreateForm = () => {
    resetForm();
    setOpen(true);
  };

  const openEditForm = (category: Collection) => {
    setEditingCategory(category);
    setName(category.name);
    setDescription(category.description);
    resetImageSelection();
    setIsActive(category.isActive);
    setMessage(null);
    setOpen(true);
  };

  const selectImage = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedImage = event.currentTarget.files?.[0] ?? null;

    if (!selectedImage) {
      // Closing the native picker does not mean the user cancelled the form.
      // Keep an existing selection so it can still be submitted or retried.
      return;
    }

    // Keep the native FileList and React state in sync. Clearing the input here
    // made Chrome reject creates as "Please select a file" before submit ran.
    setImage(selectedImage);
    setImageError(getImageValidationError(selectedImage, true));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const imageValidationError = getImageValidationError(image, !editingCategory);
    if (imageValidationError) {
      setImageError(imageValidationError);
      if (!image) setMessage(imageValidationError);
      return;
    }

    setSaving(true);
    setMessage(null);

    let categoryDetailsSaved = false;

    try {
      if (editingCategory) {
        await updateCategory(editingCategory._id, {
          name: name.trim(),
          description: description.trim(),
          isActive,
        });
        categoryDetailsSaved = true;

        if (image) {
          await updateImage(image, editingCategory._id);
        }
      } else if (image) {
        await createCategory({
          name: name.trim(),
          description: description.trim(),
          isActive,
          image,
        });
      }

      await refetch();
      resetForm();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Could not save category.";

      if (categoryDetailsSaved) {
        try {
          await refetch();
        } catch {
          // Keep the original upload error visible even if the refresh fails.
        }
        setMessage(
          `Category details were saved, but the replacement image could not be uploaded: ${errorMessage}`,
        );
      } else {
        setMessage(errorMessage);
      }
    } finally {
      setSaving(false);
    }
  };

  const changeActive = async (id: string, active: boolean) => {
    setMessage(null);
    try {
      await updateCategory(id, { isActive: !active });
      await refetch();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not update category.",
      );
    }
  };

  const remove = async (
    id: string,
    categoryName: string,
    productCount: number,
  ) => {
    if (
      !window.confirm(
        `Delete “${categoryName}”?${productCount ? " It is assigned to existing products, so review those first." : ""}`,
      )
    ) {
      return;
    }

    setMessage(null);
    try {
      await deleteCategory(id);
      await refetch();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not delete category.",
      );
    }
  };

  const isEditing = Boolean(editingCategory);

  return (
    <div className="mx-auto max-w-360 px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-label">Catalogue structure</p>
          <h1
            className="mt-2 text-3xl text-[#173a28] sm:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Categories
          </h1>
          <p className="mt-2 text-sm text-[#777]">
            Group your fragrances into collections shoppers can browse.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (open ? resetForm() : openCreateForm())}
          className="btn-primary flex w-fit items-center gap-2 px-5 py-3"
        >
          <Plus size={16} /> {open ? "Close form" : "Add category"}
        </button>
      </div>

      {open && (
        <form
          onSubmit={(event) => void submit(event)}
          className="mb-7 border border-[#e5e1d7] bg-white p-5 sm:p-7"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                className="text-2xl text-[#173a28]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {isEditing ? "Edit category" : "New category"}
              </h2>
              <p className="mt-1 text-sm text-[#777]">
                {isEditing
                  ? "Update how this collection appears to customers."
                  : "Use a clear name and a strong image to make collections easier to shop."}
              </p>
            </div>
            <button
              type="button"
              onClick={resetForm}
              className="p-1 text-[#888]"
              aria-label="Close category form"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <label>
              <span className="mb-2 block text-[0.68rem] tracking-[0.15em] text-[#777]">
                CATEGORY NAME
              </span>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="input-luxury"
                placeholder="e.g. Traditional Attars"
              />
            </label>
            <label>
              <span className="mb-2 block text-[0.68rem] tracking-[0.15em] text-[#777]">
                CATEGORY IMAGE
              </span>
              <span className="flex min-h-11 cursor-pointer items-center gap-2 border border-dashed border-[#d7d1c5] px-3 text-sm text-[#777]">
                <ImagePlus size={17} />
                <span className="truncate">
                  {image?.name ??
                    (isEditing
                      ? "Choose a replacement image (optional)"
                      : "Choose image")}
                </span>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={selectImage}
                  className="sr-only"
                  aria-required={!isEditing}
                  aria-invalid={Boolean(imageError)}
                  aria-describedby={imageError ? "category-image-error" : undefined}
                />
              </span>
              {isEditing && (
                <span className="mt-2 block text-xs text-[#888]">
                  Leave this blank to keep the current image.
                </span>
              )}
              {imageError && (
                <span
                  id="category-image-error"
                  role="alert"
                  className="mt-2 block text-xs text-red-500"
                >
                  {imageError}
                </span>
              )}
            </label>
            <label className="md:col-span-2">
              <span className="mb-2 block text-[0.68rem] tracking-[0.15em] text-[#777]">
                DESCRIPTION
              </span>
              <textarea
                required
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="input-luxury min-h-25"
                placeholder="A short introduction to this collection"
              />
            </label>
            <label className="flex items-center gap-3 text-sm text-[#444]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                className="h-4 w-4 accent-[#0F5132]"
              />
              Make this category visible to customers
            </label>
          </div>

          <div className="mt-6 flex gap-3">
            <button disabled={saving} className="btn-primary disabled:opacity-50">
              {saving
                ? "Saving…"
                : isEditing
                  ? "Save changes"
                  : "Create category"}
            </button>
            <button type="button" onClick={resetForm} className="btn-outline">
              Cancel
            </button>
          </div>
        </form>
      )}

      {message && (
        <p
          role="alert"
          className="mb-5 border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
        >
          {message}
        </p>
      )}
      {error && (
        <p className="mb-5 border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-[#888]">
          Loading categories…
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {collections.map((category) => (
            <article
              key={category._id}
              className="overflow-hidden border border-[#e5e1d7] bg-white"
            >
              <div className="h-35 bg-[#f3f0e8]">
                {category.image && (
                  <img
                    src={category.image}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2
                      className="text-xl text-[#173a28]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {category.name}
                    </h2>
                    <p className="mt-1 text-xs text-[#999]">
                      {category.productCount}{" "}
                      {category.productCount === 1 ? "product" : "products"}
                    </p>
                  </div>
                  <span
                    className={
                      category.isActive
                        ? "bg-emerald-50 px-2 py-1 text-[0.63rem] text-[#0F5132]"
                        : "bg-[#f3f0e9] px-2 py-1 text-[0.63rem] text-[#777]"
                    }
                  >
                    {category.isActive ? "Active" : "Hidden"}
                  </span>
                </div>
                <p className="mt-4 min-h-10 text-sm leading-5 text-[#777]">
                  {category.description}
                </p>
                <div className="mt-5 flex border-t border-[#f0ede6] pt-4">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => openEditForm(category)}
                    className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-[#777] hover:text-[#c9a227] disabled:opacity-40"
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void changeActive(category._id, category.isActive)
                    }
                    className="ml-4 flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-[#0F5132] hover:text-[#c9a227]"
                  >
                    <Power size={14} /> {category.isActive ? "Hide" : "Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void remove(
                        category._id,
                        category.name,
                        category.productCount,
                      )
                    }
                    className="ml-auto flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-[#999] hover:text-red-600"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
          {!collections.length && (
            <div className="col-span-full border border-dashed border-[#d7d1c5] py-14 text-center text-sm text-[#888]">
              No categories yet. Create a category before adding products.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Categories;
