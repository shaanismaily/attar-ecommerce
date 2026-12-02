import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

const temporaryUploadDirectory = path.resolve(process.cwd(), "public", "temp");

fs.mkdirSync(temporaryUploadDirectory, { recursive: true });

const extensionsByMimeType: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

const storage = multer.diskStorage({
  destination: (_, _file, cb) => cb(null, temporaryUploadDirectory),
  filename: (_, file, cb) => {
    const extension = extensionsByMimeType[file.mimetype];
    cb(null, `${randomUUID()}${extension}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    files: 5,
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!extensionsByMimeType[file.mimetype]) {
      cb(new ApiError(400, "Only JPG, PNG, WebP, or AVIF image files are allowed"));
      return;
    }

    cb(null, true);
  },
});
