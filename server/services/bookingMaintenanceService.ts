import type { AnyBulkWriteOperation } from "mongoose";
import { Booking, type IBooking } from "../models/Booking.js";
import { BOOKING_DURATION_MINUTES } from "../config/booking.js";
import { computeStartsAt, formatDateKey } from "../utils/bookingTime.js";

const MAINTENANCE_INTERVAL_MS = 15 * 60 * 1000;

// Older bookings predate startsAt/dateKey. Fill them in once so the
// auto-complete query and cancellation policy have a single source of truth.
export const backfillBookingTiming = async (): Promise<number> => {
  const cursor = Booking.find({
    $or: [
      { startsAt: { $exists: false } },
      { dateKey: { $exists: false } },
      { timezoneOffsetMinutes: { $exists: false } },
    ],
  }).cursor();

  let updated = 0;
  let operations: AnyBulkWriteOperation<IBooking>[] = [];

  const flush = async (): Promise<void> => {
    if (operations.length === 0) return;
    await Booking.bulkWrite(operations);
    updated += operations.length;
    operations = [];
  };

  for await (const booking of cursor) {
    const existingOffset = booking.get("timezoneOffsetMinutes") as
      | number
      | undefined;
    const offset = typeof existingOffset === "number" ? existingOffset : 0;
    const existingDateKey = booking.get("dateKey") as string | undefined;
    const existingStartsAt = booking.get("startsAt") as Date | undefined;
    const startsAt =
      existingStartsAt ??
      computeStartsAt(booking.date, booking.timeSlot, offset);

    operations.push({
      updateOne: {
        filter: { _id: booking._id },
        update: {
          $set: {
            dateKey: existingDateKey ?? formatDateKey(booking.date),
            timezoneOffsetMinutes: offset,
            ...(startsAt ? { startsAt } : {}),
          },
        },
      },
    });

    if (operations.length >= 500) {
      await flush();
    }
  }

  await flush();
  return updated;
};

// A confirmed booking becomes completed once its two-hour dining window has
// ended. The query is idempotent, so overlapping runs are harmless.
export const autoCompleteBookings = async (): Promise<number> => {
  const cutoff = new Date(Date.now() - BOOKING_DURATION_MINUTES * 60_000);

  const result = await Booking.updateMany(
    {
      status: "confirmed",
      deletedAt: null,
      startsAt: { $lte: cutoff },
    },
    {
      $set: {
        status: "completed",
        completedAt: new Date(),
      },
    },
  );

  return result.modifiedCount;
};

export const startBookingMaintenance = async (): Promise<() => void> => {
  const backfilled = await backfillBookingTiming();
  if (backfilled > 0) {
    console.log(
      `[bookings] backfilled timing fields on ${backfilled} booking(s)`,
    );
  }

  const completed = await autoCompleteBookings();
  if (completed > 0) {
    console.log(`[bookings] auto-completed ${completed} booking(s)`);
  }

  const timer = setInterval(() => {
    void autoCompleteBookings()
      .then((count) => {
        if (count > 0) {
          console.log(`[bookings] auto-completed ${count} booking(s)`);
        }
      })
      .catch((error: unknown) => {
        console.error(
          "[bookings] auto-complete failed:",
          error instanceof Error ? error.message : error,
        );
      });
  }, MAINTENANCE_INTERVAL_MS);

  timer.unref();
  return () => clearInterval(timer);
};
