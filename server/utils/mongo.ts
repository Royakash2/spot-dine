interface MongoDuplicateKeyError {
  code?: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

// E11000 is expected in a few places: a double-clicked booking, a retried
// idempotency key, or two first-time slot-counter inserts. Callers use the
// field name to tell those cases apart.
export const isDuplicateKeyError = (
  error: unknown,
  field?: string,
): boolean => {
  if (!error || typeof error !== "object") return false;

  const candidate = error as MongoDuplicateKeyError;
  if (candidate.code !== 11000) return false;
  if (!field) return true;

  return Boolean(candidate.keyPattern?.[field] ?? candidate.keyValue?.[field]);
};
