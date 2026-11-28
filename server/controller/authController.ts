import type { Request, Response } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import bcrypt from "bcrypt";
import { User } from "../models/User.js";
import type { IUser } from "../models/User.js";
import type { AuthRequest } from "../middlewares/auth.js";
import { badGateway, badRequest, notFound, unauthorized } from "../utils/AppError.js";
import {
  createRawToken,
  EMAIL_VERIFICATION_TOKEN_HOURS,
  hashToken,
  PASSWORD_RESET_TOKEN_HOURS,
  tokenExpiresAt,
} from "../utils/tokens.js";
import {
  emailDeliveryMode,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../services/emailService.js";
import { cleanString } from "../utils/text.js";

// Roles a visitor may choose when signing up.
// "admin" is intentionally excluded: admins are created with `npm run seed:admin`.
const REGISTRATION_ROLES = ["user", "owner"] as const;
type RegistrationRole = (typeof REGISTRATION_ROLES)[number];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const MIN_PHONE_LENGTH = 6;
const MAX_NAME_LENGTH = 80;
const JWT_SIGN_OPTIONS: SignOptions = {
  expiresIn: (process.env.JWT_EXPIRES_IN?.trim() ||
    "7d") as NonNullable<SignOptions["expiresIn"]>,
  algorithm: "HS256",
};

const validatePassword = (password: string): void => {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    );
  }

  // bcrypt only uses the first 72 bytes. Reject longer inputs instead of
  // silently truncating them.
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw badRequest(`Password must be ${MAX_PASSWORD_BYTES} bytes or fewer`);
  }
};

const generateToken = (id: string, tokenVersion: number): string =>
  jwt.sign(
    { id, tokenVersion },
    process.env.JWT_SECRET as string,
    JWT_SIGN_OPTIONS,
  );

// One shape for the user object on every auth response, so the client only
// ever has to deal with a single contract.
const publicUser = (user: IUser) => ({
  _id: user._id.toString(),
  name: user.name,
  email: user.email,
  phone: user.phone ?? null,
  role: user.role,
  emailVerified: Boolean(user.emailVerified),
});

// Create a new user account
// POST /api/auth/register
const registerUser = async (req: Request, res: Response): Promise<void> => {
  const body = req.body ?? {};

  const name = cleanString(body.name);
  const email = cleanString(body.email).toLowerCase();
  const phone = cleanString(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const requestedRole = cleanString(body.role).toLowerCase() || "user";

  if (!name || !email || !password) {
    throw badRequest("Please enter all required fields");
  }

  if (name.length > MAX_NAME_LENGTH) {
    throw badRequest(`name must be ${MAX_NAME_LENGTH} characters or fewer`);
  }

  if (!EMAIL_REGEX.test(email)) {
    throw badRequest("Please enter a valid email address");
  }

  validatePassword(password);

  if (phone && phone.length < MIN_PHONE_LENGTH) {
    throw badRequest(`Phone number must be at least ${MIN_PHONE_LENGTH} characters`);
  }

  if (!REGISTRATION_ROLES.includes(requestedRole as RegistrationRole)) {
    throw badRequest(`role must be one of: ${REGISTRATION_ROLES.join(", ")}`);
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw badRequest("User already exists");
  }

  const verificationToken = createRawToken();

  const user = await User.create({
    name,
    email,
    password: await bcrypt.hash(password, 10),
    role: requestedRole as RegistrationRole,
    emailVerificationToken: hashToken(verificationToken),
    emailVerificationExpires: tokenExpiresAt(EMAIL_VERIFICATION_TOKEN_HOURS),
    ...(phone ? { phone } : {}),
  }).catch((error: unknown) => {
    // The unique index can still be hit if two requests race past findOne()
    if ((error as { code?: number })?.code === 11000) {
      throw badRequest("User already exists");
    }
    throw error;
  });

  // Registration must succeed even when the email provider is temporarily
  // down; the diner can request another verification email from the app.
  // Send before responding so the client can say whether this was a real send
  // or only a development-console preview.
  let emailDelivery = emailDeliveryMode();

  try {
    const result = await sendVerificationEmail(user, verificationToken);
    emailDelivery = result.delivery;
  } catch (error: unknown) {
    console.error(
      "[auth] failed to send verification email:",
      error instanceof Error ? error.message : error,
    );
    emailDelivery = "failed";
  }

  res.status(201).json({
    success: true,
    message:
      emailDelivery === "failed"
        ? "User created successfully, but the verification email could not be sent."
        : emailDelivery === "console"
          ? "User created successfully. The verification link was printed to the server console."
          : "User created successfully",
    token: generateToken(user._id.toString(), user.tokenVersion ?? 0),
    user: publicUser(user),
    emailDelivery,
  });
};

// Verify user credentials & generate JWT
// POST /api/auth/login
const loginUser = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    throw badRequest("Please enter all required fields");
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
    "+password",
  );
  if (!user || !user.password) {
    throw unauthorized("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(password, user.password);
  if (!passwordMatches) {
    throw unauthorized("Invalid email or password");
  }

  res.status(200).json({
    success: true,
    message: "User logged in successfully",
    token: generateToken(user._id.toString(), user.tokenVersion ?? 0),
    user: publicUser(user),
  });
};

// Fetch current logged-in user data
// GET /api/auth/me
// @access Private
const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  if (!req.user) {
    throw unauthorized();
  }

  res.status(200).json({ success: true, user: publicUser(req.user) });
};

// Update the logged-in user's own profile
// PATCH /api/auth/me
// body  { name?, phone? }   (send phone: "" to clear it)
// @access Private
const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  if (!req.user) {
    throw unauthorized();
  }

  const body = req.body ?? {};
  const nextName = body.name === undefined ? undefined : cleanString(body.name);
  const nextPhone = body.phone === undefined ? undefined : cleanString(body.phone);

  if (nextName === undefined && nextPhone === undefined) {
    throw badRequest("Provide at least one field to update: name or phone");
  }

  if (nextName !== undefined) {
    if (!nextName) throw badRequest("name cannot be empty");
    if (nextName.length > MAX_NAME_LENGTH) {
      throw badRequest(`name must be ${MAX_NAME_LENGTH} characters or fewer`);
    }
  }

  if (nextPhone && nextPhone.length < MIN_PHONE_LENGTH) {
    throw badRequest(`Phone number must be at least ${MIN_PHONE_LENGTH} characters`);
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    throw notFound("User not found");
  }

  if (nextName !== undefined) {
    user.name = nextName;
  }

  if (nextPhone !== undefined) {
    if (nextPhone) {
      user.phone = nextPhone;
    } else {
      user.set("phone", undefined);
    }
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile updated successfully",
    user: publicUser(user),
  });
};

// Change the logged-in user's password
// PATCH /api/auth/me/password
// body  { currentPassword, newPassword }
// @access Private
const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  if (!req.user) {
    throw unauthorized();
  }

  const { currentPassword, newPassword } = req.body ?? {};

  if (typeof currentPassword !== "string" || !currentPassword) {
    throw badRequest("currentPassword is required");
  }

  if (typeof newPassword !== "string" || !newPassword) {
    throw badRequest("newPassword is required");
  }

  validatePassword(newPassword);

  if (currentPassword === newPassword) {
    throw badRequest("New password must be different from the current password");
  }

  const user = await User.findById(req.user._id).select("+password");
  if (!user) {
    throw notFound("User not found");
  }

  const passwordMatches = await bcrypt.compare(currentPassword, user.password);
  if (!passwordMatches) {
    throw badRequest("Current password is incorrect");
  }

  user.password = await bcrypt.hash(newPassword, 10);
  // Invalidate every token issued before this password change. The response
  // carries a replacement token so the current device stays signed in.
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();

  res.status(200).json({
    success: true,
    message: "Password updated successfully. Other sessions have been signed out.",
    token: generateToken(user._id.toString(), user.tokenVersion),
  });
};

// Send a password-reset link
// POST /api/auth/forgot-password
// Always returns the same message so this endpoint cannot be used to discover
// which email addresses have an account.
const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  const email = cleanString(req.body?.email).toLowerCase();
  let emailDelivery = emailDeliveryMode();

  if (email && EMAIL_REGEX.test(email)) {
    const user = await User.findOne({ email });

    if (user) {
      const rawToken = createRawToken();
      user.passwordResetToken = hashToken(rawToken);
      user.passwordResetExpires = tokenExpiresAt(PASSWORD_RESET_TOKEN_HOURS);
      await user.save();

      try {
        const result = await sendPasswordResetEmail(user, rawToken);
        emailDelivery = result.delivery;
      } catch (error: unknown) {
        emailDelivery = "failed";
        // Keep the response generic so this endpoint cannot be used to discover
        // which email addresses have accounts.
        console.error(
          "[auth] failed to send password reset email:",
          error instanceof Error ? error.message : error,
        );
      }
    }
  }

  const message =
    emailDelivery === "console"
      ? "Email delivery is unavailable. The password reset link was printed to the server console."
      : "If an account exists for that email, a password reset link has been sent.";

  // Never expose a provider failure that only happens for existing accounts;
  // that would turn this endpoint into an account-enumeration oracle.
  const publicDelivery = emailDelivery === "console" ? "console" : "sent";

  res.status(200).json({
    success: true,
    message,
    emailDelivery: publicDelivery,
  });
};

// Complete a password reset
// POST /api/auth/reset-password
// body { token, newPassword }
const resetPassword = async (req: Request, res: Response): Promise<void> => {
  const token = cleanString(req.body?.token);
  const newPassword =
    typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

  if (!token || !newPassword) {
    throw badRequest("token and newPassword are required");
  }

  validatePassword(newPassword);

  const user = await User.findOne({
    passwordResetToken: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  }).select("+password +passwordResetToken +passwordResetExpires");

  if (!user) {
    throw badRequest("Invalid or expired password reset link");
  }

  if (await bcrypt.compare(newPassword, user.password)) {
    throw badRequest("New password must be different from the current password");
  }

  user.password = await bcrypt.hash(newPassword, 10);
  user.set("passwordResetToken", undefined);
  user.set("passwordResetExpires", undefined);
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();

  res.status(200).json({
    success: true,
    message: "Password reset successfully. You can now sign in.",
  });
};

// Confirm an email address from the link sent at registration
// POST /api/auth/verify-email
// body { token }
const verifyEmail = async (req: Request, res: Response): Promise<void> => {
  const token = cleanString(req.body?.token);
  if (!token) {
    throw badRequest("token is required");
  }

  const user = await User.findOne({
    emailVerificationToken: hashToken(token),
    emailVerificationExpires: { $gt: new Date() },
  }).select("+emailVerificationToken +emailVerificationExpires");

  if (!user) {
    throw badRequest("Invalid or expired verification link");
  }

  user.emailVerified = true;
  user.set("emailVerificationToken", undefined);
  user.set("emailVerificationExpires", undefined);
  await user.save();

  res.status(200).json({
    success: true,
    message: "Email verified successfully",
    user: publicUser(user),
  });
};

// Send a fresh verification link to the signed-in user
// POST /api/auth/resend-verification
// @access Private
const resendVerification = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.user) {
    throw unauthorized();
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    throw notFound("User not found");
  }

  if (user.emailVerified) {
    res.status(200).json({
      success: true,
      message: "Email is already verified",
    });
    return;
  }

  const rawToken = createRawToken();
  user.emailVerificationToken = hashToken(rawToken);
  user.emailVerificationExpires = tokenExpiresAt(EMAIL_VERIFICATION_TOKEN_HOURS);
  await user.save();

  let emailDelivery: "sent" | "console" = "console";

  try {
    const result = await sendVerificationEmail(user, rawToken);
    emailDelivery = result.delivery;
  } catch (error: unknown) {
    console.error(
      "[auth] failed to send verification email:",
      error instanceof Error ? error.message : error,
    );
    throw badGateway(
      "Could not send the verification email. Please try again later.",
    );
  }

  res.status(200).json({
    success: true,
    message:
      emailDelivery === "console"
        ? "Email delivery is unavailable. The verification link was printed to the server console."
        : "Verification email sent",
    emailDelivery,
  });
};

export {
  registerUser,
  loginUser,
  getMe,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
};
