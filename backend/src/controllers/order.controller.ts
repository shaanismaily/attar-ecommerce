import type { Request, Response } from "express";
import mongoose, { Types } from "mongoose";
import { Address } from "../models/address.model.js";
import { Order } from "../models/order.model.js";
import { Product } from "../models/product.model.js";
import { Variant } from "../models/variant.model.js";
import inventoryService from "../services/inventory.service.js";
import { getRuntimeConfig } from "../config/environment.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const MAX_ORDER_LINES = 100;
const MAX_LINE_QUANTITY = 1_000;
const MAX_PAGE_SIZE = 100;

const paymentMethods = ["CASH_ON_DELIVERY", "MANUAL_UPI"] as const;
type PaymentMethod = (typeof paymentMethods)[number];

const orderStatuses = [
  "pending",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
type OrderStatus = (typeof orderStatuses)[number];

const paymentStatuses = ["pending", "paid", "failed", "refunded"] as const;
type PaymentStatus = (typeof paymentStatuses)[number];

type CheckoutLine = {
  productId: string;
  variantId: string;
  quantity: number;
};

// These immutable valuation snapshots are needed for internal reporting, but
// reveal procurement cost and margin. Customer order endpoints must never
// select or serialize them.
const customerOrderProjection =
  "-totalCost -grossProfit -orderItems.unitCost -orderItems.totalCost -orderItems.grossProfit";

const toPaise = (amount: number) => Math.round((amount + Number.EPSILON) * 100);
const fromPaise = (amountPaise: number) => amountPaise / 100;
const roundUnitCost = (value: number) => Number(value.toFixed(4));

const getOrderIdParam = (orderId: string | string[]) => {
  if (Array.isArray(orderId) || !Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  return orderId;
};

const parsePaymentMethod = (value: unknown): PaymentMethod => {
  // Keep existing storefront clients compatible while ensuring the server
  // explicitly records the V1 manual payment path.
  if (value === undefined) {
    return "CASH_ON_DELIVERY";
  }

  if (typeof value !== "string" || !paymentMethods.includes(value as PaymentMethod)) {
    throw new ApiError(
      400,
      "paymentMethod must be CASH_ON_DELIVERY or MANUAL_UPI"
    );
  }

  return value as PaymentMethod;
};

const parseCheckoutLines = (value: unknown): CheckoutLine[] => {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ApiError(400, "Order must contain at least one item");
  }

  if (value.length > MAX_ORDER_LINES) {
    throw new ApiError(400, `An order can contain at most ${MAX_ORDER_LINES} lines`);
  }

  const linesByVariant = new Map<string, CheckoutLine>();

  for (const rawItem of value) {
    if (!rawItem || typeof rawItem !== "object") {
      throw new ApiError(400, "Invalid order item");
    }

    const { productId, variantId, quantity } = rawItem as Record<string, unknown>;

    if (
      typeof productId !== "string" ||
      typeof variantId !== "string" ||
      !Types.ObjectId.isValid(productId) ||
      !Types.ObjectId.isValid(variantId)
    ) {
      throw new ApiError(400, "Invalid product or variant ID");
    }

    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_LINE_QUANTITY
    ) {
      throw new ApiError(400, "Quantity must be a positive whole number within the allowed limit");
    }

    const existing = linesByVariant.get(variantId);

    if (existing) {
      if (existing.productId !== productId) {
        throw new ApiError(400, "A variant cannot be assigned to multiple products");
      }

      existing.quantity += quantity;

      if (existing.quantity > MAX_LINE_QUANTITY) {
        throw new ApiError(400, "Combined quantity for a variant exceeds the allowed limit");
      }
    } else {
      linesByVariant.set(variantId, { productId, variantId, quantity });
    }
  }

  return [...linesByVariant.values()];
};

const normalizeDeliveryArea = (value: string) =>
  value.trim().toLocaleLowerCase("en-IN");

const assertAddressIsServiceable = (address: { country: string; state: string }) => {
  const shipping = getRuntimeConfig().shipping;
  const country = normalizeDeliveryArea(address.country);
  const state = normalizeDeliveryArea(address.state);

  // Local development and isolated tests intentionally have no delivery list.
  // Deployed configurations require an explicit country and state policy.
  if (
    shipping.serviceableCountries.length > 0 &&
    !shipping.serviceableCountries.includes(country)
  ) {
    throw new ApiError(422, "Delivery is not available for this country");
  }

  if (
    shipping.serviceableStates !== "*" &&
    shipping.serviceableStates.length > 0 &&
    !shipping.serviceableStates.includes(state)
  ) {
    throw new ApiError(422, "Delivery is not available for this state");
  }
};

const calculateShippingChargePaise = (subtotalPaise: number) => {
  const shipping = getRuntimeConfig().shipping;

  if (
    shipping.freeThresholdPaise !== undefined &&
    subtotalPaise >= shipping.freeThresholdPaise
  ) {
    return 0;
  }

  return shipping.flatRatePaise;
};

const getSingleQueryValue = (value: unknown, field: string) => {
  if (value === undefined) return undefined;

  if (typeof value !== "string") {
    throw new ApiError(400, `Invalid ${field}`);
  }

  return value;
};

const parsePositiveIntegerQuery = (
  value: unknown,
  field: string,
  fallback: number,
  maximum: number
) => {
  const text = getSingleQueryValue(value, field);

  if (text === undefined) return fallback;

  const parsed = Number(text);

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ApiError(400, `Invalid ${field}`);
  }

  return parsed;
};

const escapeRegularExpression = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const aggregateOrderItemQuantities = (
  orderItems: Array<{ variant: Types.ObjectId; quantity: number }>
) => {
  const requirements = new Map<string, number>();

  for (const item of orderItems) {
    const variantId = item.variant.toString();
    requirements.set(variantId, (requirements.get(variantId) ?? 0) + item.quantity);
  }

  return requirements;
};

const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const { addressId, items, paymentMethod } = req.body;

  if (typeof addressId !== "string" || !Types.ObjectId.isValid(addressId)) {
    throw new ApiError(400, "A valid address is required");
  }

  const checkoutLines = parseCheckoutLines(items);
  const selectedPaymentMethod = parsePaymentMethod(paymentMethod);
  const session = await mongoose.startSession();
  let createdOrderId: Types.ObjectId | undefined;

  try {
    await session.withTransaction(async () => {
      const address = await Address.findOne({
        _id: addressId,
        user: req.user!._id,
      }).session(session);

      if (!address) {
        throw new ApiError(404, "Address not found");
      }

      assertAddressIsServiceable(address);

      const addressTypes = ["home", "work", "other"] as const;

      if (!addressTypes.includes(address.addressType as (typeof addressTypes)[number])) {
        throw new ApiError(400, "Invalid address type");
      }

      const orderItems: Array<Record<string, unknown>> = [];
      let subtotalPaise = 0;
      let totalCostPaise = 0;

      // All session-bound operations are intentionally sequential. MongoDB
      // transactions do not support parallel work on the same session.
      for (const item of checkoutLines) {
        const product = await Product.findById(item.productId).session(session);

        if (!product || !product.isPublished) {
          throw new ApiError(404, "Product is not available");
        }

        const variant = await Variant.findOne({
          _id: item.variantId,
          product: product._id,
        }).session(session);

        if (!variant || !variant.isAvailable) {
          throw new ApiError(400, `${product.name} is not available`);
        }

        if (variant.stock < item.quantity) {
          throw new ApiError(409, `Insufficient stock for ${product.name}`);
        }

        const rawUnitCost = Number(variant.averageCostPerUnit);

        if (!Number.isFinite(rawUnitCost) || rawUnitCost <= 0) {
          throw new ApiError(
            409,
            `Cannot place order for ${product.name} (${variant.volume} ml): average inventory cost is missing or zero.`
          );
        }

        const rawSellingPrice = Number(variant.price);

        if (!Number.isFinite(rawSellingPrice) || rawSellingPrice < 0) {
          throw new ApiError(409, `Current selling price is invalid for ${product.name}`);
        }

        const unitCost = roundUnitCost(rawUnitCost);
        const pricePaise = toPaise(rawSellingPrice);
        const lineSubtotalPaise = pricePaise * item.quantity;
        const lineCostPaise = toPaise(unitCost * item.quantity);

        subtotalPaise += lineSubtotalPaise;
        totalCostPaise += lineCostPaise;

        orderItems.push({
          product: product._id,
          variant: variant._id,
          productName: product.name,
          volume: variant.volume,
          price: fromPaise(pricePaise),
          quantity: item.quantity,
          subtotal: fromPaise(lineSubtotalPaise),
          unitCost,
          totalCost: fromPaise(lineCostPaise),
          grossProfit: fromPaise(lineSubtotalPaise - lineCostPaise),
        });
      }

      const shippingChargePaise = calculateShippingChargePaise(subtotalPaise);
      const totalAmountPaise = subtotalPaise + shippingChargePaise;

      const [order] = await Order.create(
        [
          {
            orderedBy: req.user!._id,
            subtotal: fromPaise(subtotalPaise),
            shippingCharge: fromPaise(shippingChargePaise),
            totalAmount: fromPaise(totalAmountPaise),
            totalCost: fromPaise(totalCostPaise),
            grossProfit: fromPaise(totalAmountPaise - totalCostPaise),
            orderStatus: "pending",
            paymentStatus: "pending",
            paymentMethod: selectedPaymentMethod,
            shippingAddressSnapshot: {
              firstName: address.firstName,
              lastName: address.lastName,
              phone: address.phone,
              street: address.street,
              landmark: address.landmark,
              city: address.city,
              state: address.state,
              country: address.country,
              zipCode: address.zipCode,
              addressType: address.addressType as (typeof addressTypes)[number],
            },
            orderItems,
          },
        ],
        { session }
      );

      for (const item of checkoutLines) {
        await inventoryService.removeStock(
          {
            variantId: item.variantId,
            quantity: item.quantity,
            movementType: "ONLINE_ORDER",
            referenceType: "ORDER",
            referenceId: order._id.toString(),
            performedBy: req.user!._id.toString(),
            note: "Stock deducted for online order",
          },
          session
        );
      }

      createdOrderId = order._id;
    });
  } finally {
    await session.endSession();
  }

  if (!createdOrderId) {
    throw new ApiError(500, "Order creation failed");
  }

  const createdOrder = await Order.findById(createdOrderId)
    .select(customerOrderProjection)
    .populate("orderItems.product", "name slug images")
    .populate("orderItems.variant", "volume price stock");

  return res.status(201).json(
    new ApiResponse(
      201,
      createdOrder,
      "Order placed. Payment remains pending until it is collected or manually verified."
    )
  );
});

const getUserOrders = asyncHandler(async (req: Request, res: Response) => {
  const orders = await Order.find({ orderedBy: req.user!._id })
    .select(customerOrderProjection)
    .sort({ createdAt: -1 })
    .populate("orderItems.product", "name slug images")
    .populate("orderItems.variant", "volume price stock");

  return res.status(200).json(new ApiResponse(200, orders, "Orders fetched successfully"));
});

const getOrder = asyncHandler(async (req: Request, res: Response) => {
  const orderId = getOrderIdParam(req.params.orderId);
  const order = await Order.findById(orderId)
    .select(customerOrderProjection)
    .populate("orderItems.product", "name slug images")
    .populate("orderItems.variant", "volume price stock");

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (order.orderedBy.toString() !== req.user!._id.toString()) {
    throw new ApiError(403, "Unauthorized request");
  }

  return res.status(200).json(new ApiResponse(200, order, "Order fetched successfully"));
});

const cancelOrderAndRestoreStock = async (
  orderId: string,
  performedBy: string,
  orderedBy?: string
) => {
  const session = await mongoose.startSession();

  try {
    let cancelledOrderId: Types.ObjectId | undefined;

    await session.withTransaction(async () => {
      const filter: Record<string, unknown> = {
        _id: orderId,
        orderStatus: { $in: ["pending", "packed"] },
        paymentStatus: { $ne: "paid" },
      };

      if (orderedBy) {
        filter.orderedBy = orderedBy;
      }

      const order = await Order.findOneAndUpdate(
        filter,
        { $set: { orderStatus: "cancelled" } },
        { returnDocument: "after", session }
      );

      if (!order) {
        const existingOrder = await Order.findById(orderId).session(session);

        if (!existingOrder) {
          throw new ApiError(404, "Order not found");
        }

        if (orderedBy && existingOrder.orderedBy.toString() !== orderedBy) {
          throw new ApiError(403, "Unauthorized request");
        }

        if (existingOrder.orderStatus === "cancelled") {
          throw new ApiError(409, "Order has already been cancelled");
        }

        if (existingOrder.paymentStatus === "paid") {
          throw new ApiError(
            409,
            "A paid order must be marked refunded before it can be cancelled"
          );
        }

        throw new ApiError(400, "Order cannot be cancelled in its current status");
      }

      const stockRequirements = aggregateOrderItemQuantities(order.orderItems);

      for (const [variantId, quantity] of stockRequirements) {
        await inventoryService.addStock(
          {
            variantId,
            quantity,
            movementType: "ORDER_CANCELLATION",
            referenceType: "ORDER",
            referenceId: order._id.toString(),
            performedBy,
            note: "Stock restored after order cancellation",
          },
          session
        );
      }

      cancelledOrderId = order._id;
    });

    return cancelledOrderId;
  } finally {
    await session.endSession();
  }
};

const cancelOrder = asyncHandler(async (req: Request, res: Response) => {
  const orderId = getOrderIdParam(req.params.orderId);

  await cancelOrderAndRestoreStock(
    orderId,
    req.user!._id.toString(),
    req.user!._id.toString()
  );

  return res.status(200).json(new ApiResponse(200, null, "Order cancelled successfully"));
});

const getAllOrders = asyncHandler(async (req: Request, res: Response) => {
  const page = parsePositiveIntegerQuery(req.query.page, "page", 1, 1_000_000);
  const limit = parsePositiveIntegerQuery(req.query.limit, "limit", 20, MAX_PAGE_SIZE);
  const query = getSingleQueryValue(req.query.query, "query")?.trim();
  const sortType = getSingleQueryValue(req.query.sortType, "sortType");

  if (sortType !== undefined && sortType !== "asc" && sortType !== "desc") {
    throw new ApiError(400, "sortType must be asc or desc");
  }

  if (query && query.length > 100) {
    throw new ApiError(400, "Search query is too long");
  }

  const filter: Record<string, unknown> = {};

  if (query) {
    const safePattern = escapeRegularExpression(query);
    const matches: Array<Record<string, unknown>> = [
      { "orderItems.productName": { $regex: safePattern, $options: "i" } },
      { "shippingAddressSnapshot.firstName": { $regex: safePattern, $options: "i" } },
      { "shippingAddressSnapshot.lastName": { $regex: safePattern, $options: "i" } },
      { orderStatus: { $regex: safePattern, $options: "i" } },
      { paymentStatus: { $regex: safePattern, $options: "i" } },
      { paymentMethod: { $regex: safePattern, $options: "i" } },
    ];

    const searchedVolume = Number(query);
    if (Number.isInteger(searchedVolume) && [3, 6, 12].includes(searchedVolume)) {
      matches.push({ "orderItems.volume": searchedVolume });
    }

    filter.$or = matches;
  }

  const sortDirection: 1 | -1 = sortType === "asc" ? 1 : -1;
  const [orders, totalOrders] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: sortDirection, _id: sortDirection })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        orders,
        pagination: {
          currentPage: page,
          totalPages: Math.max(1, Math.ceil(totalOrders / limit)),
          totalOrders,
          limit,
        },
      },
      "Orders fetched successfully"
    )
  );
});

const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const orderId = getOrderIdParam(req.params.orderId);
  const { updatedStatus } = req.body as { updatedStatus?: unknown };

  if (typeof updatedStatus !== "string" || !orderStatuses.includes(updatedStatus as OrderStatus)) {
    throw new ApiError(400, "Invalid order status");
  }

  const nextStatus = updatedStatus as OrderStatus;

  if (nextStatus === "cancelled") {
    const cancelledOrderId = await cancelOrderAndRestoreStock(
      orderId,
      req.user!._id.toString()
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        { orderId: cancelledOrderId, orderStatus: "cancelled" },
        "Order cancelled successfully"
      )
    );
  }

  const order = await Order.findById(orderId).select("orderStatus");

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const validTransitions: Record<Exclude<OrderStatus, "delivered" | "cancelled">, OrderStatus[]> = {
    pending: ["packed"],
    packed: ["shipped"],
    shipped: ["delivered"],
  };

  const allowedTargets = validTransitions[order.orderStatus as keyof typeof validTransitions] ?? [];

  if (!allowedTargets.includes(nextStatus)) {
    throw new ApiError(
      409,
      `Cannot change status from ${order.orderStatus} to ${nextStatus}`
    );
  }

  const update: Record<string, unknown> = { orderStatus: nextStatus };
  if (nextStatus === "delivered") {
    update.deliveredAt = new Date();
  }

  const updatedOrder = await Order.findOneAndUpdate(
    { _id: orderId, orderStatus: order.orderStatus },
    { $set: update },
    { returnDocument: "after" }
  );

  if (!updatedOrder) {
    throw new ApiError(409, "Order status changed concurrently. Please retry.");
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      { orderStatus: updatedOrder.orderStatus, deliveredAt: updatedOrder.deliveredAt },
      "Order status updated successfully"
    )
  );
});

const updateOrderPaymentStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const orderId = getOrderIdParam(req.params.orderId);
    const { paymentStatus } = req.body as { paymentStatus?: unknown };

    if (
      typeof paymentStatus !== "string" ||
      !paymentStatuses.includes(paymentStatus as PaymentStatus)
    ) {
      throw new ApiError(400, "Invalid payment status");
    }

    const nextStatus = paymentStatus as PaymentStatus;
    const order = await Order.findById(orderId).select("orderStatus paymentStatus");

    if (!order) {
      throw new ApiError(404, "Order not found");
    }

    if (order.orderStatus === "cancelled") {
      throw new ApiError(409, "Payment status cannot be changed after cancellation");
    }

    const validTransitions: Record<PaymentStatus, PaymentStatus[]> = {
      pending: ["paid", "failed"],
      paid: ["refunded"],
      failed: ["pending"],
      refunded: [],
    };

    if (!validTransitions[order.paymentStatus as PaymentStatus].includes(nextStatus)) {
      throw new ApiError(
        409,
        `Cannot change payment status from ${order.paymentStatus} to ${nextStatus}`
      );
    }

    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, paymentStatus: order.paymentStatus },
      { $set: { paymentStatus: nextStatus } },
      { returnDocument: "after" }
    );

    if (!updatedOrder) {
      throw new ApiError(409, "Payment status changed concurrently. Please retry.");
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        { paymentStatus: updatedOrder.paymentStatus },
        "Order payment status updated successfully"
      )
    );
  }
);

export {
  createOrder,
  getUserOrders,
  getOrder,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
  updateOrderPaymentStatus,
};
