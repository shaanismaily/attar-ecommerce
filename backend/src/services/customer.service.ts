import { Types } from "mongoose";
import type { ClientSession } from "mongoose";
import Customer from "../models/customer.model.js";
import { ApiError } from "../utils/ApiError.js";
import { Sale } from "../models/sale.model.js";
import { Order } from "../models/order.model.js";

interface GetCustomersInput {
  page?: number;
  limit?: number;
  search?: string;
  channel?: "ONLINE" | "OFFLINE" | "BOTH";
  isActive?: boolean;
  sort?: "newest" | "oldest";
}

type POSCustomerInput = {
  fullName?: string;
  phone?: string;
};

type OnlineCustomerInput = {
  userId: Types.ObjectId | string;
  fullName: string;
  phone?: string;
  email: string;
};

export const findOrCreatePOSCustomer = async (
  { fullName, phone }: POSCustomerInput,
  session: ClientSession
) => {
  const normalizedPhone = phone?.trim();
  const normalizedName = fullName?.trim();

  if (!normalizedPhone) {
    return null;
  }

  const matches = await Customer.find({
    phone: normalizedPhone,
  }).session(session);

  // Do not guess when multiple records have the same phone.
  if (matches.length > 1) {
    return null;
  }

  if (matches.length === 1) {
    const customer = matches[0];

    if (!customer.channels.includes("OFFLINE")) {
      customer.channels.push("OFFLINE");
    }

    // Replace only the generic placeholder, not an established name.
    if (normalizedName && customer.fullName === "POS Customer") {
      customer.fullName = normalizedName;
    }

    await customer.save({ session });
    return customer;
  }

  const [customer] = await Customer.create(
    [
      {
        fullName: normalizedName || "POS Customer",
        phone: normalizedPhone,
        channels: ["OFFLINE"],
      },
    ],
    { session }
  );

  return customer;
};

export const linkOrCreateOnlineCustomer = async (
  { userId, fullName, phone, email }: OnlineCustomerInput,
  session?: ClientSession
) => {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID");
  }

  const userObjectId = new Types.ObjectId(userId);
  const normalizedPhone = phone?.trim();

  let existingUserCustomerQuery = Customer.findOne({
    user: userObjectId,
  });

  if (session) {
    existingUserCustomerQuery = existingUserCustomerQuery.session(session);
  }

  const existingUserCustomer = await existingUserCustomerQuery;

  if (existingUserCustomer) {
    existingUserCustomer.fullName = fullName.trim();
    existingUserCustomer.email = email.trim().toLowerCase();

    if (normalizedPhone) {
      existingUserCustomer.phone = normalizedPhone;
    }

    if (!existingUserCustomer.channels.includes("ONLINE")) {
      existingUserCustomer.channels.push("ONLINE");
    }

    await existingUserCustomer.save({ session });
    return existingUserCustomer;
  }

  if (normalizedPhone) {
    let matchesQuery = Customer.find({
      phone: normalizedPhone,
      user: { $exists: false },
    });

    if (session) {
      matchesQuery = matchesQuery.session(session);
    }

    const matches = await matchesQuery;

    if (matches.length === 1) {
      const customer = matches[0];

      customer.user = userObjectId;
      customer.fullName = fullName.trim();
      customer.email = email.trim().toLowerCase();

      if (!customer.channels.includes("ONLINE")) {
        customer.channels.push("ONLINE");
      }

      await customer.save({ session });
      return customer;
    }
  }

  const customerData = {
    user: userObjectId,
    fullName: fullName.trim(),
    phone: normalizedPhone,
    email: email.trim().toLowerCase(),
    channels: ["ONLINE" as const],
  };

  if (session) {
    const [customer] = await Customer.create([customerData], { session });
    return customer;
  }

  return Customer.create(customerData);
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAllCustomers = async ({
  page = 1,
  limit = 20,
  search,
  channel,
  isActive,
  sort = "newest",
}: GetCustomersInput) => {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new ApiError(400, "Invalid pagination values");
  }

  if (channel && !["ONLINE", "OFFLINE", "BOTH"].includes(channel)) {
    throw new ApiError(400, "Invalid customer channel");
  }

  if (sort !== "newest" && sort !== "oldest") {
    throw new ApiError(400, "Invalid sorting option");
  }

  const filter: Record<string, any> = {};

  if (typeof search === "string" && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

    filter.$or = [
      { fullName: searchRegex },
      { phone: searchRegex },
      { email: searchRegex },
    ];
  }

  if (channel === "ONLINE" || channel === "OFFLINE") {
    filter.channels = channel;
  } else if (channel === "BOTH") {
    filter.channels = { $all: ["ONLINE", "OFFLINE"] };
  }

  if (typeof isActive === "boolean") {
    filter.isActive = isActive;
  }

  const skip = (page - 1) * limit;

  const sortOrder = sort === "newest" ? -1 : 1;

  const [customers, totalCustomers] = await Promise.all([
    Customer.find(filter)
      .select("-__v")
      .sort({ createdAt: sortOrder, _id: sortOrder })
      .skip(skip)
      .limit(limit)
      .populate("user", "fullName email")
      .lean(),

    Customer.countDocuments(filter),
  ]);

  return {
    customers,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(totalCustomers / limit),
      totalCustomers,
      limit,
    },
  };
};


export const getCustomerProfile = async (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new ApiError(400, "Invalid customer ID");
  }

  const customer = await Customer.findById(customerId)
    .populate("user", "fullName email")
    .lean();

  if (!customer) {
    throw new ApiError(404, "Customer not found");
  }

  const linkedUser = customer.user as any;

  const userId = linkedUser?._id
    ? new Types.ObjectId(linkedUser._id.toString())
    : null;

  // POS sales are completed transactions.
  const posPromise = Sale.aggregate([
    {
      $match: {
        customer: customer._id,
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalSpent: { $sum: "$totalAmount" },
              purchaseCount: { $sum: 1 },
              lastPurchase: { $max: "$createdAt" },
            },
          },
        ],
        products: [
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.productName",
              quantity: { $sum: "$items.quantity" },
              revenue: { $sum: "$items.subtotal" },
            },
          },
          { $sort: { quantity: -1 } },
          { $limit: 10 },
        ],
      },
    },
  ]);

  // Online revenue is recognized only for delivered and paid orders.
  const onlinePromise = userId
    ? Order.aggregate([
        {
          $match: {
            orderedBy: userId,
            orderStatus: "delivered",
            paymentStatus: "paid",
          },
        },
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  totalSpent: { $sum: "$totalAmount" },
                  purchaseCount: { $sum: 1 },
                  lastPurchase: { $max: "$deliveredAt" },
                },
              },
            ],
            products: [
              { $unwind: "$orderItems" },
              {
                $group: {
                  _id: "$orderItems.productName",
                  quantity: { $sum: "$orderItems.quantity" },
                  revenue: {
                    $sum: {
                      $multiply: [
                        "$orderItems.price",
                        "$orderItems.quantity",
                      ],
                    },
                  },
                },
              },
              { $sort: { quantity: -1 } },
              { $limit: 10 },
            ],
          },
        },
      ])
    : Promise.resolve([]);

  const [posResult, onlineResult] = await Promise.all([
    posPromise,
    onlinePromise,
  ]);

  const posSummary = posResult[0]?.summary[0] || {
    totalSpent: 0,
    purchaseCount: 0,
    lastPurchase: null,
  };

  const onlineSummary = onlineResult[0]?.summary[0] || {
    totalSpent: 0,
    purchaseCount: 0,
    lastPurchase: null,
  };

  const posProducts = posResult[0]?.products || [];
  const onlineProducts = onlineResult[0]?.products || [];

  // Combine popular fragrances from both sales channels.
  const productMap = new Map<
    string,
    { productName: string; quantity: number; revenue: number }
  >();

  for (const product of [...posProducts, ...onlineProducts]) {
    const productName = String(product._id || "").trim();

    if (!productName) continue;

    const key = productName.toLowerCase();
    const existing = productMap.get(key);

    if (existing) {
      existing.quantity += product.quantity;
      existing.revenue += product.revenue;
    } else {
      productMap.set(key, {
        productName,
        quantity: product.quantity,
        revenue: product.revenue,
      });
    }
  }

  const popularProducts = Array.from(productMap.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const posSpent = Number(posSummary.totalSpent || 0);
  const onlineSpent = Number(onlineSummary.totalSpent || 0);

  const posPurchaseCount = Number(posSummary.purchaseCount || 0);
  const onlinePurchaseCount = Number(
    onlineSummary.purchaseCount || 0
  );

  const purchaseDates = [
    posSummary.lastPurchase,
    onlineSummary.lastPurchase,
  ].filter(Boolean) as Date[];

  const lastPurchase = purchaseDates.length
    ? new Date(
        Math.max(...purchaseDates.map((date) => new Date(date).getTime()))
      )
    : null;

  return {
    customer,

    statistics: {
      posSpent,
      onlineSpent,
      lifetimeSpent: posSpent + onlineSpent,

      posPurchaseCount,
      onlinePurchaseCount,
      totalPurchaseCount: posPurchaseCount + onlinePurchaseCount,

      lastPurchase,
    },

    popularProducts,
  };
};
