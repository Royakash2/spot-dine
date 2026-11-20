import { createHash, randomBytes } from "node:crypto";

// Raw tokens are sent to the user's email. Only the hash is stored in MongoDB,
// so a database leak cannot be used to reset an account password.
export const createRawToken = (): string => randomBytes(32).toString("hex");

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const tokenExpiresAt = (hours: number): Date =>
  new Date(Date.now() + hours * 60 * 60 * 1000);

export const EMAIL_VERIFICATION_TOKEN_HOURS = 24;
export const PASSWORD_RESET_TOKEN_HOURS = 1;
