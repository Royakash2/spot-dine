// Booking rules shared by the API and the background maintenance job.
// Keep CANCELLATION_CUTOFF_HOURS in sync with the client copy in
// spot-dine-client/src/lib/bookingPolicy.ts until the shared package exists.

export const CANCELLATION_CUTOFF_HOURS = 24;
export const BOOKING_DURATION_MINUTES = 120;
export const MAX_GUESTS_PER_BOOKING = 20;
export const MAX_TIMEZONE_OFFSET_MINUTES = 14 * 60;

// Slot labels are 24-hour clock values, e.g. "18:30".
export const TIME_SLOT_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

// A booking may only move forward through this graph. In particular:
// - a pending request can be confirmed or cancelled
// - a confirmed booking can be completed or cancelled
// - completed and cancelled are terminal states
const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export const canTransitionBookingStatus = (
  from: BookingStatus,
  to: BookingStatus,
): boolean => ALLOWED_TRANSITIONS[from].includes(to);

export const isBookingStatus = (value: string): value is BookingStatus =>
  (BOOKING_STATUSES as readonly string[]).includes(value);
