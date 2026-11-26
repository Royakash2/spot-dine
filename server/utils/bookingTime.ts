import {
  BOOKING_DURATION_MINUTES,
  CANCELLATION_CUTOFF_HOURS,
  TIME_SLOT_PATTERN,
  type BookingStatus,
} from "../config/booking.js";

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_CALENDAR_YEAR = 2000;
const MAX_CALENDAR_YEAR = 2100;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export interface CalendarDateParts {
  // UTC midnight of the chosen calendar day.
  date: Date;
  dateKey: string;
  dayStart: Date;
  dayEnd: Date;
}

// Parses YYYY-MM-DD as a calendar day instead of letting `new Date()` accept
// rollover dates such as 2026-02-31 or silently apply a timezone.
export const parseCalendarDate = (value: string): CalendarDateParts | null => {
  const match = CALENDAR_DATE_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < MIN_CALENDAR_YEAR || year > MAX_CALENDAR_YEAR) return null;

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    date,
    dateKey: `${match[1]}-${match[2]}-${match[3]}`,
    dayStart: date,
    dayEnd: new Date(date.getTime() + 24 * 60 * MINUTE_MS - 1),
  };
};

export const formatDateKey = (date: Date): string => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const dateKeyRange = (
  dateKey: string,
): { start: Date; end: Date } | null => {
  const parsed = parseCalendarDate(dateKey);
  return parsed ? { start: parsed.dayStart, end: parsed.dayEnd } : null;
};

// The diner's wall clock is stored as a calendar day plus an HH:MM slot.
// `timezoneOffsetMinutes` is `new Date().getTimezoneOffset()` from the client,
// so adding it to the wall-clock-as-UTC value gives the real UTC instant.
export const computeStartsAt = (
  date: Date,
  timeSlot: string,
  timezoneOffsetMinutes = 0,
): Date | null => {
  const match = TIME_SLOT_PATTERN.exec(timeSlot);
  if (!match) return null;

  const wallClockAsUtc = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    Number(match[1]),
    Number(match[2]),
  );

  return new Date(wallClockAsUtc + timezoneOffsetMinutes * MINUTE_MS);
};

export interface BookingTiming {
  date: Date;
  timeSlot: string;
  status: BookingStatus;
  startsAt?: Date | null;
  timezoneOffsetMinutes?: number;
}

export const getBookingStart = (booking: BookingTiming): Date | null => {
  if (booking.startsAt instanceof Date && !Number.isNaN(booking.startsAt.getTime())) {
    return booking.startsAt;
  }

  return computeStartsAt(
    booking.date,
    booking.timeSlot,
    booking.timezoneOffsetMinutes ?? 0,
  );
};

export const getBookingEnd = (booking: BookingTiming): Date | null => {
  const start = getBookingStart(booking);
  return start
    ? new Date(start.getTime() + BOOKING_DURATION_MINUTES * MINUTE_MS)
    : null;
};

export const getCancellationDeadline = (
  booking: BookingTiming,
): Date | null => {
  const start = getBookingStart(booking);
  return start
    ? new Date(start.getTime() - CANCELLATION_CUTOFF_HOURS * HOUR_MS)
    : null;
};

// Diners may cancel while the booking is still active and the 24-hour cutoff
// has not passed. Owners and admins use their own path and are not limited by
// this helper.
export const canCustomerCancelBooking = (
  booking: BookingTiming,
  now = Date.now(),
): boolean => {
  if (booking.status !== "pending" && booking.status !== "confirmed") {
    return false;
  }

  const deadline = getCancellationDeadline(booking);
  return deadline ? now <= deadline.getTime() : false;
};

export const hasBookingEnded = (
  booking: BookingTiming,
  now = Date.now(),
): boolean => {
  const end = getBookingEnd(booking);
  return end ? end.getTime() <= now : false;
};
