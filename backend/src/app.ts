import express, { type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import multer from "multer";
import connectDB from "./db/index.js";
import { getRuntimeConfig } from "./config/environment.js";
import { liveness } from "./controllers/healthcheck.controller.js";
import { ApiError } from "./utils/ApiError.js";
import { removeTemporaryFile } from "./utils/cloudinary.js";

const app = express();
const configuration = getRuntimeConfig();

const allowedOrigins = new Set(
  configuration.cors.allowedOrigins
);

app.disable("x-powered-by");
app.set("trust proxy", configuration.trustProxy);
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      // Non-browser requests do not carry an Origin header. Browser requests
      // must match an explicitly configured frontend origin.
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        ((configuration.deploymentEnvironment === "development" ||
          configuration.deploymentEnvironment === "test") &&
          allowedOrigins.size === 0)
      ) {
        callback(null, true);
        return;
      }

      callback(new ApiError(403, "Origin is not allowed"));
    },
    credentials: true,
  })
);

// This endpoint deliberately does not wait for MongoDB, allowing hosting
// platforms to distinguish a live process from a database-ready application.
app.get("/api/v1/health/live", liveness);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(cookieParser());
app.use(async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

import userRouter from "./routes/user.routes.js"
import productRouter from "./routes/product.routes.js"
import categoryRouter from "./routes/category.routes.js"
import orderRouter from "./routes/order.routes.js"
import cartRouter from "./routes/cart.routes.js"
import variantRouter from "./routes/variant.routes.js"
import healthcheckRouter from "./routes/healthcheck.route.js"
import addressRouter from "./routes/address.routes.js"
import purchaseRouter from "./routes/purchase.routes.js";
import productionRouter from "./routes/production.routes.js";
import rawMaterialRouter from "./routes/rawMaterial.routes.js"
import supplierRouter from "./routes/supplier.routes.js"
import saleRouter from "./routes/sale.routes.js";
import expenseRouter from "./routes/expense.routes.js";
import reportRouter from "./routes/report.routes.js";
import customerRouter from "./routes/customer.routes.js";
import inventoryRouter from "./routes/inventory.routes.js";
import supplierPaymentRouter from "./routes/supplierPayment.routes.js";

app.use("/api/v1", healthcheckRouter)
app.use("/api/v1/users", userRouter)
app.use("/api/v1", productRouter)
app.use("/api/v1", categoryRouter)
app.use("/api/v1", orderRouter)
app.use("/api/v1/cart", cartRouter)
app.use("/api/v1", variantRouter)
app.use("/api/v1/address", addressRouter)
app.use("/api/v1/purchases", purchaseRouter);
app.use("/api/v1/production", productionRouter);
app.use("/api/v1/raw-materials", rawMaterialRouter);
app.use("/api/v1/suppliers", supplierRouter);
app.use("/api/v1/sales", saleRouter)
app.use("/api/v1/expenses", expenseRouter);
app.use("/api/v1/reports", reportRouter);
app.use("/api/v1/customers", customerRouter)
app.use("/api/v1/inventory", inventoryRouter)
app.use("/api/v1/supplier-payments", supplierPaymentRouter)

const getTemporaryUploadPaths = (req: express.Request) => {
  const files = req.files;
  const fromArray = Array.isArray(files) ? files : [];
  const fromFieldMap =
    files && !Array.isArray(files)
      ? Object.values(files).flatMap((fieldFiles) => fieldFiles)
      : [];

  return [req.file, ...fromArray, ...fromFieldMap]
    .map((file) => file?.path)
    .filter((path): path is string => Boolean(path));
};

const errorHandler: ErrorRequestHandler = async (err, req, res, _next) => {
  await Promise.all(getTemporaryUploadPaths(req).map(removeTemporaryFile));

  const isValidationError = err?.name === "ValidationError";
  const isDuplicateKeyError = err?.code === 11000;
  const isMulterError = err instanceof multer.MulterError;
  const isMalformedJson = err instanceof SyntaxError && "body" in err;
  const statusCode = isMalformedJson
    ? 400
    : isMulterError
      ? 400
      : isValidationError
    ? 400
    : isDuplicateKeyError
      ? 409
      : err.statusCode || 500;

  const message = isMalformedJson
    ? "Invalid JSON request body"
    : isMulterError && err.code === "LIMIT_FILE_SIZE"
      ? "Each uploaded image must be 5 MB or smaller"
      : isMulterError
        ? "Invalid image upload"
        : isValidationError
    ? "Validation failed"
    : isDuplicateKeyError
      ? "A record with this value already exists"
      : err instanceof ApiError
        ? err.message
        : "Internal server error";

  if (statusCode >= 500) {
    // Do not log request bodies, authorization headers, or database URLs.
    console.error("Unhandled API request error", {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      errorName: err?.name ?? "UnknownError",
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors: err.errors || [],
  });
};

app.use(errorHandler);

export default app;
