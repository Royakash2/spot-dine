import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import restaurantRoutes from "./routes/restaurantRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { emailProvider, isEmailConfigured } from "./services/emailService.js";
import { startBookingMaintenance } from "./services/bookingMaintenanceService.js";

const requireEnv = (key: string): string => {
  const value = process.env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

const allowedOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();

app.disable("x-powered-by");
// Needed for correct client IPs behind a single reverse proxy (rate limiting)
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "1mb" }));

// Credential endpoints get separate budgets so a noisy sign-in attempt cannot
// exhaust the email-verification or password-reset allowance.
const limitMessage = (message: string) => ({ success: false, message });

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Too many sign-in attempts. Please try again in 15 minutes.",
  ),
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Too many accounts created from this address. Please try again later.",
  ),
});

const emailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Too many email requests. Please try again in 15 minutes.",
  ),
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Too many password attempts. Please try again in 15 minutes.",
  ),
});

app.get("/", (_req, res) => {
  res.send("Server is Live!");
});

app.get("/health", (_req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    status: databaseConnected ? "ok" : "degraded",
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use("/api/auth/login", loginLimiter);
app.use("/api/auth/register", registerLimiter);
app.use("/api/auth/forgot-password", emailLimiter);
app.use("/api/auth/reset-password", emailLimiter);
app.use("/api/auth/verify-email", emailLimiter);
app.use("/api/auth/resend-verification", emailLimiter);
app.use("/api/auth/me/password", passwordLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin", adminRoutes);

// Unmatched routes get JSON, then one handler owns every error response
app.use(notFoundHandler);
app.use(errorHandler);

const port = Number(process.env.PORT ?? 5000);

const start = async (): Promise<void> => {
  requireEnv("MONGODB_URI");
  const jwtSecret = requireEnv("JWT_SECRET");

  if (process.env.NODE_ENV === "production" && jwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET must be at least 32 characters in production for cryptographic security",
    );
  }

  const emailConfigured = isEmailConfigured();

  if (!emailConfigured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Email is not configured. Set SMTP_USER and SMTP_PASS (or BREVO_API_KEY) " +
          "and EMAIL_FROM in production.",
      );
    }

    console.warn(
      "[email] SMTP credentials or EMAIL_FROM are missing. " +
        "Emails will be printed to this console in development.",
    );
  }

  if (emailConfigured) {
    console.log(`[email] provider: ${emailProvider()}`);

    if (emailProvider() === "smtp") {
      const smtpUser = process.env.SMTP_USER?.trim().toLowerCase();
      const fromEmail = process.env.EMAIL_FROM?.trim().toLowerCase();

      if (fromEmail && smtpUser && fromEmail !== smtpUser) {
        console.warn(
          "[email] EMAIL_FROM differs from SMTP_USER. Gmail rejects this unless " +
            "EMAIL_FROM is a verified \"Send mail as\" alias. Leave EMAIL_FROM " +
            "blank to send as SMTP_USER.",
        );
      }
    }
  }

  await connectDB();

  // Backfill timing fields once, then complete confirmed bookings whose dining
  // window has ended. The timer is unref'd so it never blocks shutdown.
  const stopBookingMaintenance = await startBookingMaintenance();

  const server = app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
  });

  const shutdown = (signal: string): void => {
    console.log(`[server] ${signal} received, shutting down`);
    stopBookingMaintenance();

    server.close(() => {
      void mongoose.disconnect().finally(() => process.exit(0));
    });

    // Don't hang forever on stuck connections
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

start().catch((error: unknown) => {
  console.error(
    "[server] failed to start:",
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
