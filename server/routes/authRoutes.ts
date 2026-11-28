import { Router } from "express";
import {
  changePassword,
  forgotPassword,
  getMe,
  loginUser,
  registerUser,
  resendVerification,
  resetPassword,
  updateProfile,
  verifyEmail,
} from "../controller/authController.js";
import { protect } from "../middlewares/auth.js";

const router = Router();

// Auth responses contain tokens or account state, so never cache them.
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.post("/register", registerUser);                    // POST  /api/auth/register
router.post("/login", loginUser);                          // POST  /api/auth/login
router.post("/forgot-password", forgotPassword);           // POST  /api/auth/forgot-password
router.post("/reset-password", resetPassword);             // POST  /api/auth/reset-password
router.post("/verify-email", verifyEmail);                 // POST  /api/auth/verify-email
router.post("/resend-verification", protect, resendVerification); // POST /api/auth/resend-verification
router.get("/me", protect, getMe);                         // GET   /api/auth/me
router.patch("/me", protect, updateProfile);               // PATCH /api/auth/me
router.patch("/me/password", protect, changePassword);     // PATCH /api/auth/me/password

export default router;
