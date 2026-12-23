import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getRuntimeConfig } from "../config/environment.js";
import jwt from "jsonwebtoken";
import type { JwtPayload } from "jsonwebtoken";
import mongoose, { Types } from "mongoose";
import type { CookieOptions } from "express";
import { linkOrCreateOnlineCustomer } from "../services/customer.service.js";

const getCookieOptions = (): CookieOptions => {
  const { cookies } = getRuntimeConfig();

  return {
    httpOnly: true,
    secure: cookies.secure,
    sameSite: cookies.sameSite,
    ...(cookies.domain ? { domain: cookies.domain } : {}),
  };
};

interface DecodedToken extends JwtPayload {
  _id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: string;
}

const generateAccessAndRefreshToken = async (userId: Types.ObjectId) => {
  try {
    const user = await User.findById(userId);

    if (!user) {
      throw new ApiError(404, "User does not exists");
    }

    const accessToken: string = user.generateAccessToken();
    const refreshToken: string = user.generateRefreshToken();

    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });

    return { accessToken, refreshToken };
  } catch (error) {
    throw new ApiError(
      500,
      "Something went wrong while generating refresh and access tokens"
    );
  }
};

const registerUser = asyncHandler(async (req, res) => {
  const { email, fullName, password, phone } = req.body;

  if (
    [email, password, fullName].some(
      (field) => typeof field !== "string" || field.trim() === ""
    )
  ) {
    throw new ApiError(400, "All fields are required");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = fullName.trim();
  const normalizedPhone =
    typeof phone === "string" && phone.trim() ? phone.trim() : undefined;

  const existedUser = await User.findOne({
    $or: [
      { email: normalizedEmail },
      ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
    ],
  });

  if (existedUser) {
    throw new ApiError(409, "User with email or phone already exists");
  }

  const session = await mongoose.startSession();

  let createdUser: any;
  let accessToken = "";
  let refreshToken = "";

  try {
    await session.withTransaction(async () => {
      const [user] = await User.create(
        [
          {
            fullName: normalizedName,
            email: normalizedEmail,
            password,
            role: "user",
            ...(normalizedPhone && { phone: normalizedPhone }),
          },
        ],
        { session }
      );

      // Create or link the corresponding CRM customer.
      await linkOrCreateOnlineCustomer(
        {
          userId: user._id,
          fullName: user.fullName,
          phone: user.phone,
          email: user.email,
        },
        session
      );

      // Generate authentication tokens.
      accessToken = user.generateAccessToken();
      refreshToken = user.generateRefreshToken();

      user.refreshToken = refreshToken;

      await user.save({
        session,
        validateBeforeSave: false,
      });

      createdUser = await User.findById(user._id)
        .select("-password -refreshToken")
        .session(session);
    });
  } finally {
    await session.endSession();
  }

  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while registering a user");
  }

  return res
    .status(201)
    .cookie("accessToken", accessToken, getCookieOptions())
    .cookie("refreshToken", refreshToken, getCookieOptions())
    .json(
      new ApiResponse(
        201,
        { user: createdUser },
        "User registered and logged in successfully"
      )
    );
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, phone, password } = req.body;

  if (!email && !phone) {
    throw new ApiError(400, "Email or phone is required");
  }

  if (!password) {
    throw new ApiError(400, "Password is required");
  }

  const user = await User.findOne({
    $or: [{ email }, { phone }],
  });

  if (!user) {
    throw new ApiError(404, "User does not exists");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid password");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(
    user._id
  );

  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );

  return res
    .status(200)
    .cookie("accessToken", accessToken, getCookieOptions())
    .cookie("refreshToken", refreshToken, getCookieOptions())
    .json(
      new ApiResponse(
        200,
        { user: loggedInUser },
        "User logged in successfully"
      )
    );
});

const logoutUser = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $unset: {
        refreshToken: 1,
      },
    },
    { returnDocument: "after" }
  );

  return res
    .status(200)
    .clearCookie("accessToken", getCookieOptions())
    .clearCookie("refreshToken", getCookieOptions())
    .json(new ApiResponse(200, {}, "User logged out successfully"));
});

const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken =
    req.cookies?.refreshToken || req.body?.refreshToken;

  if (typeof incomingRefreshToken !== "string" || !incomingRefreshToken) {
    throw new ApiError(401, "Unauthorized request");
  }

  const secret = getRuntimeConfig().auth.refreshTokenSecret;

  if (!secret) {
    throw new ApiError(500, "REFRESH_TOKEN_SECRET is missing");
  }

  try {
    const decodedToken = jwt.verify(
      incomingRefreshToken,
      secret
    ) as DecodedToken;

    const user = await User.findById(decodedToken?._id);

    if (!user) {
      throw new ApiError(401, "Invalid refresh token");
    }

    if (incomingRefreshToken !== user?.refreshToken) {
      throw new ApiError(401, "Refresh token is expired or used");
    }

    const { refreshToken, accessToken } = await generateAccessAndRefreshToken(
      user._id
    );

    return res
      .status(200)
      .cookie("accessToken", accessToken, getCookieOptions())
      .cookie("refreshToken", refreshToken, getCookieOptions())
      .json(new ApiResponse(200, null, "Access token refreshed"));
  } catch (error: unknown) {
    throw new ApiError(401, "Invalid refresh token");
  }
});

const changePassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  const isPasswordCorrect = await user.isPasswordCorrect(oldPassword);

  if (!isPasswordCorrect) {
    throw new ApiError(400, "Incorrect old password");
  }

  user.password = newPassword;
  await user.save({ validateBeforeSave: false });

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password changed successfully"));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.user, "Current user fetched successfully"));
});

const updateAccountDetails = asyncHandler(async (req, res) => {
  const { fullName, email, phone } = req.body;

  if (!fullName && !email && !phone) {
    throw new ApiError(400, "Please provide at least one field to update");
  }

  const session = await mongoose.startSession();

  let updatedUser: any;

  try {
    await session.withTransaction(async () => {
      const user = await User.findById(req.user!._id).session(session);

      if (!user) {
        throw new ApiError(404, "User not found");
      }

      if (fullName) user.fullName = fullName.trim();
      if (email) user.email = email.trim().toLowerCase();
      if (phone) user.phone = phone.trim();

      await user.save({ session });

      // Synchronize the CRM customer record.
      await linkOrCreateOnlineCustomer(
        {
          userId: user._id,
          fullName: user.fullName,
          phone: user.phone,
          email: user.email,
        },
        session
      );

      updatedUser = await User.findById(user._id)
        .select("-password -refreshToken")
        .session(session);
    });
  } finally {
    await session.endSession();
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { user: updatedUser },
        "Account details updated successfully"
      )
    );
});

export {
  registerUser,
  loginUser,
  logoutUser,
  refreshAccessToken,
  changePassword,
  getCurrentUser,
  updateAccountDetails,
};
