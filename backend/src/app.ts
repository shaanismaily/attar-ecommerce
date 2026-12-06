import express, { type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import multer from "multer";
import connectDB from "./db/index.js";
import { ApiError } from "./utils/ApiError.js";

const app = express();

const allowedOrigins = new Set(
  (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

if (process.env.NODE_ENV === "production" && allowedOrigins.size === 0) {
  throw new Error("CORS_ORIGIN must be configured in production");
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Non-browser requests do not carry an Origin header. Browser requests
      // must match an explicitly configured frontend origin.
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        (process.env.NODE_ENV !== "production" && allowedOrigins.size === 0)
      ) {
        callback(null, true);
        return;
      }

      callback(new ApiError(403, "Origin is not allowed"));
    },
    credentials: true,
  })
);

app.use(express.json({limit: "16kb"}))
app.use(express.urlencoded({ extended: true, limit: "16kb" }))
app.use(cookieParser())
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


const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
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

  res.status(statusCode).json({
    success: false,
    message,
    errors: err.errors || [],
  });
};

app.use(errorHandler);

export default app;
