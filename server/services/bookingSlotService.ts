import { Types } from "mongoose";
import { Booking } from "../models/Booking.js";
import { BookingSlot } from "../models/BookingSlot.js";
import { dateKeyRange } from "../utils/bookingTime.js";
import { isDuplicateKeyError } from "../utils/mongo.js";

const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;

const toObjectId = (restaurantId: Types.ObjectId | string): Types.ObjectId =>
  typeof restaurantId === "string" ? new Types.ObjectId(restaurantId) : restaurantId;

// The first request for a slot seeds the counter from the bookings that
// already exist. Every later booking increments the same document atomically.
const insertSlot = async (
  restaurant: Types.ObjectId,
  dateKey: string,
  timeSlot: string,
  booked: number,
): Promise<void> => {
  try {
    await BookingSlot.updateOne(
      { restaurant, dateKey, timeSlot },
      { $setOnInsert: { restaurant, dateKey, timeSlot, booked } },
      { upsert: true },
    );
  } catch (error) {
    // Two first-time requests can race to create the counter. The unique index
    // picks a winner; the loser simply uses the document that now exists.
    if (!isDuplicateKeyError(error)) throw error;
  }
};

export const ensureBookingSlot = async (
  restaurantId: Types.ObjectId | string,
  dateKey: string,
  timeSlot: string,
): Promise<void> => {
  const range = dateKeyRange(dateKey);
  if (!range) return;

  const restaurant = toObjectId(restaurantId);
  const [summary] = await Booking.aggregate<{ booked: number }>([
    {
      $match: {
        restaurant,
        timeSlot,
        date: { $gte: range.start, $lte: range.end },
        status: { $in: ACTIVE_BOOKING_STATUSES },
        deletedAt: null,
      },
    },
    {
      $group: {
        _id: null,
        booked: { $sum: "$guests" },
      },
    },
  ]);

  await insertSlot(restaurant, dateKey, timeSlot, summary?.booked ?? 0);
};

export const ensureBookingSlotsForDate = async (
  restaurantId: Types.ObjectId | string,
  dateKey: string,
  timeSlots: string[],
): Promise<void> => {
  const range = dateKeyRange(dateKey);
  if (!range) return;

  const restaurant = toObjectId(restaurantId);
  const rows = await Booking.aggregate<{ _id: string; booked: number }>([
    {
      $match: {
        restaurant,
        date: { $gte: range.start, $lte: range.end },
        status: { $in: ACTIVE_BOOKING_STATUSES },
        deletedAt: null,
      },
    },
    {
      $group: {
        _id: "$timeSlot",
        booked: { $sum: "$guests" },
      },
    },
  ]);

  const bookedBySlot = new Map(rows.map((row) => [row._id, row.booked]));

  await Promise.all(
    timeSlots.map((timeSlot) =>
      insertSlot(restaurant, dateKey, timeSlot, bookedBySlot.get(timeSlot) ?? 0),
    ),
  );
};

export interface SlotReservation {
  reserved: boolean;
  booked: number;
}

// This is the only capacity check that matters. The conditional update and the
// increment happen in one MongoDB operation, so concurrent requests cannot
// both observe the same free seats and overbook the slot.
export const reserveBookingSlot = async (
  restaurantId: Types.ObjectId | string,
  dateKey: string,
  timeSlot: string,
  guests: number,
  capacity: number,
): Promise<SlotReservation> => {
  const restaurant = toObjectId(restaurantId);
  const remaining = capacity - guests;

  if (remaining < 0) {
    return { reserved: false, booked: 0 };
  }

  const slot = await BookingSlot.findOneAndUpdate(
    {
      restaurant,
      dateKey,
      timeSlot,
      booked: { $lte: remaining },
    },
    { $inc: { booked: guests } },
    { new: true },
  );

  if (slot) {
    return { reserved: true, booked: slot.booked };
  }

  const current = await BookingSlot.findOne({
    restaurant,
    dateKey,
    timeSlot,
  }).select("booked");

  return { reserved: false, booked: current?.booked ?? 0 };
};

export const releaseBookingSlot = async (
  restaurantId: Types.ObjectId | string,
  dateKey: string,
  timeSlot: string,
  guests: number,
): Promise<void> => {
  const restaurant = toObjectId(restaurantId);

  await BookingSlot.updateOne(
    { restaurant, dateKey, timeSlot },
    { $inc: { booked: -guests } },
  );

  // Defensive clamp: a duplicate release must never create negative capacity,
  // which would let later bookings overfill the slot.
  await BookingSlot.updateOne(
    { restaurant, dateKey, timeSlot, booked: { $lt: 0 } },
    { $set: { booked: 0 } },
  );
};

export const getBookedSeatsBySlot = async (
  restaurantId: Types.ObjectId | string,
  dateKey: string,
): Promise<Map<string, number>> => {
  const restaurant = toObjectId(restaurantId);
  const rows = await BookingSlot.find({ restaurant, dateKey }).select(
    "timeSlot booked",
  );

  return new Map(rows.map((row) => [row.timeSlot, row.booked]));
};
