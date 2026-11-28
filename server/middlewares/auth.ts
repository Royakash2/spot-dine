import { type NextFunction, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import type { IUser } from "../models/User.js";
import { forbidden, unauthorized } from "../utils/AppError.js";

export interface AuthRequest extends Request {
  user?: IUser;
}

interface TokenPayload {
  id: string;
  tokenVersion?: number;
}

// Verifies the Bearer token, loads the user and attaches it to req.user.
// Express 5 forwards rejected promises to the error handler, so failures are
// thrown here instead of replying directly.
export const protect = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");

  if (scheme !== "Bearer" || !token) {
    throw unauthorized("Not authorized, no token");
  }

  let decoded: TokenPayload;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET as string, {
      algorithms: ["HS256"],
    }) as TokenPayload;
  } catch {
    throw unauthorized("Not authorized, token failed");
  }

  if (!decoded.id) {
    throw unauthorized("Not authorized, token failed");
  }

  const user = await User.findById(decoded.id).select("-password");
  if (!user) {
    throw unauthorized("Not authorized, user not found");
  }

  // Password resets increment this value, which signs out older sessions.
  if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
    throw unauthorized("Session expired. Please sign in again.");
  }

  req.user = user;
  next();
};

export const adminOnly = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role !== "admin") {
    throw forbidden("Only admins can access this route");
  }
  next();
};

export const ownerOnly = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role !== "owner" && req.user?.role !== "admin") {
    throw forbidden("Only restaurant owners can access this route");
  }
  next();
};

// Privileged content creation requires a confirmed email address. The client
// already shows a verification banner and can resend the link.
export const verifiedEmailOnly = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): void => {
  if (!req.user?.emailVerified) {
    throw forbidden("Please verify your email address before continuing");
  }
  next();
};
