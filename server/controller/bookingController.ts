import type { Response } from "express";
import { Types, type HydratedDocument } from "mongoose";
import type { AuthRequest } from "../middlewares/auth.js";
import {
  CANCELLATION_CUTOFF_HOURS,
  MAX_GUESTS_PER_BOOKING,
  MAX_TIMEZONE_OFFSET_MINUTES,
  TIME_SLOT_PATTERN,
  canTransitionBookingStatus,
  isBookingStatus,
} from "../config/booking.js";
import { Booking, generateBookingId, type IBooking } from "../models/Booking.js";
import { Restaurant } from "../models/Restaurant.js";
import { Review } from "../models/Review.js";
import { User } from "../models/User.js";
import {
  ensureBookingSlot,
  releaseBookingSlot,
  reserveBookingSlot,
} from "../services/bookingSlotService.js";
import {
  notifyBookingCreated,
  notifyBookingStatusChanged,
} from "../services/bookingNotificationService.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from "../utils/AppError.js";
import {
  canCustomerCancelBooking,
  computeStartsAt,
  formatDateKey,
  getCancellationDeadline,
  parseCalendarDate,
} from "../utils/bookingTime.js";
import { isDuplicateKeyError } from "../utils/mongo.js";
import { paginationMeta, parsePagination } from "../utils/pagination.js";
import { cleanString, firstString } from "../utils/text.js";

const MAX_IDEMPOTENCY_KEY_LENGTH = 128;

// The client sends `new Date().getTimezoneOffset()` so "today" and "has this
// slot passed" are evaluated against the diner's calendar, not the server's
// UTC clock. The offset also becomes part of the booking so the cancellation
// cutoff and auto-complete job use the same instant later.
const parseTimezoneOffset = (value: unknown): number => {
  if (value === undefined || value === null || value === "") return 0;

  const offset = Number(value);
  if (
    !Number.isInteger(offset) ||
    Math.abs(offset) > MAX_TIMEZONE_OFFSET_MINUTES
  ) {
    throw badRequest("timezoneOffset must be the client's UTC offset in minutes");
  }

  return offset;
};

const getIdempotencyKey = (req: AuthRequest): string | undefined => {
  const key =
    cleanString(req.get("Idempotency-Key")) ||
    cleanString(req.body?.idempotencyKey);

  if (!key) return undefined;

  if (key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw badRequest(
      `idempotencyKey must be ${MAX_IDEMPOTENCY_KEY_LENGTH} characters or fewer`,
    );
  }

  return key;
};

const populateBooking = async (
  booking: HydratedDocument<IBooking>,
): Promise<HydratedDocument<IBooking>> => {
  await booking.populate("restaurant", "name slug location image cuisine priceRange");
  await booking.populate("user", "name email phone");
  return booking;
};

const toCustomerBooking = (booking: HydratedDocument<IBooking>) => ({
  ...booking.toObject(),
  canCancel: canCustomerCancelBooking(booking),
  cancellationDeadline: getCancellationDeadline(booking)?.toISOString() ?? null,
});

const sendExistingBooking = async (
  booking: HydratedDocument<IBooking>,
  res: Response,
): Promise<void> => {
  await populateBooking(booking);
  res.status(200).json({
    success: true,
    message: "Booking already created",
    booking: toCustomerBooking(booking),
  });
};

// Email is a side effect, and releasing a counter must not turn a successful
// cancellation into an error response.
const safeReleaseSlot = async (
  restaurantId: Types.ObjectId,
  dateKey: string,
  timeSlot: string,
  guests: number,
): Promise<void> => {
  try {
    await releaseBookingSlot(restaurantId, dateKey, timeSlot, guests);
  } catch (error) {
    console.error(
      "[bookings] failed to release slot capacity:",
      error instanceof Error ? error.message : error,
    );
  }
};

// @desc  Create a new booking
// POST /api/bookings
// @access Private
export const createBooking = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const user = req.user;
  if (!user) throw unauthorized();

  const body = req.body ?? {};
  const restaurantId = cleanString(body.restaurantId);
  const dateParam = cleanString(body.date);
  const timeSlot = cleanString(body.timeSlot);
  const guests = Number(body.guests);

  // --- 1. Validate required fields ---
  if (
    !restaurantId ||
    !dateParam ||
    !timeSlot ||
    body.guests === undefined ||
    body.guests === ""
  ) {
    throw badRequest("restaurantId, date, timeSlot, and guests are required");
  }

  if (!Types.ObjectId.isValid(restaurantId)) {
    throw badRequest("Invalid restaurantId");
  }

  if (!TIME_SLOT_PATTERN.test(timeSlot)) {
    throw badRequest("timeSlot must be a 24h HH:MM value");
  }

  if (!Number.isInteger(guests) || guests < 1) {
    throw badRequest("guests must be a whole number of at least 1");
  }

  if (guests > MAX_GUESTS_PER_BOOKING) {
    throw badRequest(
      `guests cannot exceed ${MAX_GUESTS_PER_BOOKING}. Please contact the restaurant for larger parties.`,
    );
  }

  const parsedDate = parseCalendarDate(dateParam);
  if (!parsedDate) {
    throw badRequest("date must be a valid calendar date in YYYY-MM-DD format");
  }

  const timezoneOffset = parseTimezoneOffset(body.timezoneOffset);
  const startsAt = computeStartsAt(parsedDate.date, timeSlot, timezoneOffset);
  if (!startsAt) {
    throw badRequest("timeSlot must be a 24h HH:MM value");
  }

  // The diner's current calendar day, measured from their local wall clock.
  const dinerNow = new Date(Date.now() - timezoneOffset * 60_000);
  const todayStart = new Date(
    Date.UTC(
      dinerNow.getUTCFullYear(),
      dinerNow.getUTCMonth(),
      dinerNow.getUTCDate(),
    ),
  );

  if (parsedDate.dayStart < todayStart) {
    throw badRequest("Cannot book a date in the past");
  }

  if (startsAt.getTime() <= Date.now()) {
    throw badRequest(`The ${timeSlot} slot has already passed for this date`);
  }

  // --- 2. Confirm the restaurant exists and is approved ---
  const restaurant = await Restaurant.findOne({
    _id: restaurantId,
    status: "approved",
    deletedAt: null,
  });

  if (!restaurant) {
    throw notFound("Restaurant not found or not available");
  }

  // --- 3. Check the requested time slot is actually offered ---
  if (!restaurant.availableSlots.includes(timeSlot)) {
    throw badRequest(`Time slot "${timeSlot}" is not offered by this restaurant`);
  }

  const idempotencyKey = getIdempotencyKey(req);

  // A retried request (double-click, timeout, network retry) returns the first
  // successful booking instead of creating a second reservation.
  if (idempotencyKey) {
    const existing = await Booking.findOne({
      user: user._id,
      idempotencyKey,
      deletedAt: null,
    });

    if (existing) {
      await sendExistingBooking(existing, res);
      return;
    }
  }

  // --- 4. One active booking per diner/venue/date/slot ---
  const duplicate = await Booking.exists({
    user: user._id,
    restaurant: restaurant._id,
    date: { $gte: parsedDate.dayStart, $lte: parsedDate.dayEnd },
    timeSlot,
    status: { $in: ["pending", "confirmed"] },
    deletedAt: null,
  });

  if (duplicate) {
    throw conflict("You already have a booking at this restaurant for this time");
  }

  // --- 5. Atomic capacity reservation ---
  const dateKey = parsedDate.dateKey;
  const restaurantObjectId = restaurant._id as Types.ObjectId;

  await ensureBookingSlot(restaurantObjectId, dateKey, timeSlot);

  const reservation = await reserveBookingSlot(
    restaurantObjectId,
    dateKey,
    timeSlot,
    guests,
    restaurant.totalSeats,
  );

  if (!reservation.reserved) {
    // Another request with the same idempotency key may have won the race.
    if (idempotencyKey) {
      const existing = await Booking.findOne({
        user: user._id,
        idempotencyKey,
        deletedAt: null,
      });

      if (existing) {
        await sendExistingBooking(existing, res);
        return;
      }
    }

    const availableSeats = Math.max(0, restaurant.totalSeats - reservation.booked);
    throw conflict(
      `Not enough seats. Only ${availableSeats} seat(s) available for this slot.`,
      { availableSeats },
    );
  }

  const bookingPayload = {
    restaurant: restaurant._id,
    user: user._id,
    date: parsedDate.date,
    dateKey,
    startsAt,
    timezoneOffsetMinutes: timezoneOffset,
    timeSlot,
    guests,
    occasion: cleanString(body.occasion),
    guestName: cleanString(body.name) || user.name,
    guestEmail: cleanString(body.email).toLowerCase() || user.email,
    guestPhone: cleanString(body.phone) || user.phone || "",
    specialRequests: cleanString(body.specialRequests),
    status: "pending" as const,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  };

  const createBookingDocument = async (): Promise<HydratedDocument<IBooking>> => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await Booking.create({
          ...bookingPayload,
          bookingId: generateBookingId(),
        });
      } catch (error) {
        if (isDuplicateKeyError(error, "bookingId") && attempt < 2) {
          continue;
        }
        throw error;
      }
    }

    throw conflict(
      "Could not generate a unique booking reference. Please try again.",
    );
  };

  let booking: HydratedDocument<IBooking> | null = null;

  try {
    booking = await createBookingDocument();
  } catch (error) {
    await safeReleaseSlot(
      restaurantObjectId,
      dateKey,
      timeSlot,
      guests,
    );

    if (idempotencyKey && isDuplicateKeyError(error, "idempotencyKey")) {
      const existing = await Booking.findOne({
        user: user._id,
        idempotencyKey,
        deletedAt: null,
      });

      if (existing) {
        await sendExistingBooking(existing, res);
        return;
      }
    }

    if (isDuplicateKeyError(error, "user")) {
      throw conflict("You already have a booking at this restaurant for this time");
    }

    throw error;
  }

  if (!booking) {
    await safeReleaseSlot(restaurantObjectId, dateKey, timeSlot, guests);
    throw conflict("Unable to complete reservation. Please try again.");
  }

  await populateBooking(booking);

  const owner = await User.findById(restaurant.owner).select("name email");
  void notifyBookingCreated({
    bookingId: booking.bookingId,
    restaurantName: restaurant.name,
    date: booking.date,
    timeSlot: booking.timeSlot,
    guests: booking.guests,
    guestName: booking.guestName || user.name,
    dinerEmail: booking.guestEmail || user.email,
    ...(booking.specialRequests
      ? { specialRequests: booking.specialRequests }
      : {}),
    ...(owner?.email ? { ownerEmail: owner.email } : {}),
    ...(owner?.name ? { ownerName: owner.name } : {}),
  });

  res.status(201).json({
    success: true,
    message: "Booking created successfully",
    booking: toCustomerBooking(booking),
  });
};

// @desc  Get all bookings for the logged-in user
// GET /api/bookings/my
// @access Private
export const getUserBookings = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const user = req.user;
  if (!user) throw unauthorized();

  const bookings = await Booking.find({ user: user._id, deletedAt: null })
    .populate("restaurant", "name slug location image cuisine priceRange")
    .sort({ date: -1, timeSlot: -1 });

  // Tell the client which completed bookings already have a review, so it
  // doesn't offer "Leave Review" again (the create endpoint would return 409).
  const reviewedBookingIds = await Review.distinct("booking", {
    user: user._id,
    booking: { $in: bookings.map((booking) => booking._id) },
    deletedAt: null,
  });
  const reviewed = new Set(reviewedBookingIds.map((id) => String(id)));

  res.status(200).json({
    success: true,
    count: bookings.length,
    cancellationCutoffHours: CANCELLATION_CUTOFF_HOURS,
    bookings: bookings.map((booking) => ({
      ...booking.toObject(),
      hasReview: reviewed.has(String(booking._id)),
      canCancel: canCustomerCancelBooking(booking),
      cancellationDeadline:
        getCancellationDeadline(booking)?.toISOString() ?? null,
    })),
  });
};

// @desc  Cancel a booking (soft-cancel — sets status to "cancelled")
// PATCH /api/bookings/:id/cancel
// @access Customer (own booking) | Owner (of the restaurant) | Admin
export const cancelBooking = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = firstString(req.params.id);
  if (!id || !Types.ObjectId.isValid(id)) {
    throw badRequest("Invalid booking id");
  }

  const booking = await Booking.findOne({ _id: id, deletedAt: null });

  if (!booking) {
    throw notFound("Booking not found");
  }

  const isCustomer = booking.user.toString() === user._id.toString();
  const isAdmin = user.role === "admin";

  const restaurant = await Restaurant.findById(booking.restaurant);
  const isRestaurantOwner =
    restaurant?.owner.toString() === user._id.toString();

  if (!isCustomer && !isRestaurantOwner && !isAdmin) {
    throw forbidden("Not authorised to cancel this booking");
  }

  if (booking.status === "cancelled") {
    throw badRequest("Booking is already cancelled");
  }

  if (booking.status === "completed") {
    throw badRequest("Completed bookings cannot be cancelled");
  }

  if (!canTransitionBookingStatus(booking.status, "cancelled")) {
    throw badRequest(
      `Booking cannot be cancelled — current status is "${booking.status}"`,
    );
  }

  const isPrivileged = Boolean(isRestaurantOwner || isAdmin);

  // Diners get the published 24-hour window. Owners/admins can cancel a
  // reservation at any time when the restaurant needs to close or re-plan.
  if (isCustomer && !isPrivileged && !canCustomerCancelBooking(booking)) {
    throw badRequest(
      `Bookings can only be cancelled at least ${CANCELLATION_CUTOFF_HOURS} hours before the reservation time.`,
    );
  }

  const dateKey = booking.dateKey ?? formatDateKey(booking.date);

  // Seed the counter before changing status, so its first value includes this
  // booking and the release below leaves the correct remaining total.
  await ensureBookingSlot(booking.restaurant, dateKey, booking.timeSlot);

  // The conditional filter is the concurrency guard: if two cancel requests
  // arrive together, only the first transitions the booking and releases the
  // seats. The second sees no matching document and does not double-release.
  const cancelledBooking = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      deletedAt: null,
      status: { $in: ["pending", "confirmed"] },
    },
    {
      $set: {
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: user._id,
      },
    },
    { new: true },
  );

  if (!cancelledBooking) {
    throw badRequest("Booking is no longer active and cannot be cancelled");
  }

  await safeReleaseSlot(
    booking.restaurant as Types.ObjectId,
    dateKey,
    booking.timeSlot,
    booking.guests,
  );

  const [diner, owner] = await Promise.all([
    User.findById(booking.user).select("name email"),
    restaurant ? User.findById(restaurant.owner).select("name email") : null,
  ]);

  void notifyBookingStatusChanged({
    bookingId: cancelledBooking.bookingId,
    restaurantName: restaurant?.name ?? "the restaurant",
    date: cancelledBooking.date,
    timeSlot: cancelledBooking.timeSlot,
    guests: cancelledBooking.guests,
    guestName: cancelledBooking.guestName || diner?.name || "there",
    dinerEmail: diner?.email || cancelledBooking.guestEmail || user.email,
    status: "cancelled",
    notifyOwner: isCustomer || isAdmin,
    ...(cancelledBooking.specialRequests
      ? { specialRequests: cancelledBooking.specialRequests }
      : {}),
    ...(owner?.email ? { ownerEmail: owner.email } : {}),
  });

  res.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    booking: toCustomerBooking(cancelledBooking),
  });
};

// ─── OWNER ROUTES ────────────────────────────────────────────────────────────

// @desc  Get all bookings for a specific restaurant (owner view)
// GET   /api/bookings/restaurant/:restaurantId?status=&date=&page=&limit=
// @access Owner
export const getRestaurantBookings = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const user = req.user;
  if (!user) throw unauthorized();

  const restaurantId = firstString(req.params.restaurantId);
  const status = firstString(req.query.status);
  const date = firstString(req.query.date);

  if (!restaurantId || !Types.ObjectId.isValid(restaurantId)) {
    throw badRequest("Invalid restaurant id");
  }

  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw notFound("Restaurant not found");
  }

  const isOwner = restaurant.owner.toString() === user._id.toString();
  if (!isOwner && user.role !== "admin") {
    throw forbidden("Not authorised to view this restaurant's bookings");
  }

  const filter: Record<string, unknown> = {
    restaurant: restaurant._id,
    deletedAt: null,
  };

  if (status && isBookingStatus(status)) {
    filter.status = status;
  }

  if (date) {
    const parsedDate = parseCalendarDate(date);
    if (!parsedDate) {
      throw badRequest("date must be a valid calendar date in YYYY-MM-DD format");
    }
    filter.date = {
      $gte: parsedDate.dayStart,
      $lte: parsedDate.dayEnd,
    };
  }

  const pagination = parsePagination(req.query as Record<string, unknown>, 50);

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate("user", "name email phone")
      .sort({ date: 1, timeSlot: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Booking.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: bookings.length,
    ...paginationMeta(total, pagination),
    bookings,
  });
};

// @desc  Confirm a pending booking
// PATCH /api/bookings/:id/confirm
// @access Owner
export const confirmBooking = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  await changeBookingStatus(req, res, {
    to: "confirmed",
    message: "Booking confirmed successfully",
  });
};

// @desc  Mark a confirmed booking as completed (guest has dined)
// PATCH /api/bookings/:id/complete
// @access Owner (of the restaurant) | Admin
export const completeBooking = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  await changeBookingStatus(req, res, {
    to: "completed",
    message: "Booking marked as completed",
  });
};

// Shared owner-side status transition: same ownership check, same response shape.
const changeBookingStatus = async (
  req: AuthRequest,
  res: Response,
  transition: {
    to: "confirmed" | "completed";
    message: string;
  },
): Promise<void> => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = firstString(req.params.id);
  if (!id || !Types.ObjectId.isValid(id)) {
    throw badRequest("Invalid booking id");
  }

  const booking = await Booking.findOne({ _id: id, deletedAt: null });

  if (!booking) {
    throw notFound("Booking not found");
  }

  const restaurant = await Restaurant.findById(booking.restaurant);
  if (!restaurant) {
    throw notFound("Restaurant not found");
  }

  const isOwner = restaurant.owner.toString() === user._id.toString();
  if (!isOwner && user.role !== "admin") {
    throw forbidden(`Not authorised to ${transition.to} this booking`);
  }

  if (!canTransitionBookingStatus(booking.status, transition.to)) {
    throw badRequest(
      `Booking cannot be ${transition.to} — current status is "${booking.status}"`,
    );
  }

  // Match the status we just read so a concurrent confirm/complete/cancel
  // cannot apply a second, conflicting transition.
  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      deletedAt: null,
      status: booking.status,
    },
    {
      $set: {
        status: transition.to,
        ...(transition.to === "completed"
          ? { completedAt: new Date() }
          : {}),
      },
    },
    { new: true },
  );

  if (!updatedBooking) {
    throw badRequest(
      `Booking cannot be ${transition.to} — its status changed. Please refresh.`,
    );
  }

  const diner = await User.findById(updatedBooking.user).select("name email");
  await updatedBooking.populate("user", "name email");
  await updatedBooking.populate("restaurant", "name slug");

  void notifyBookingStatusChanged({
    bookingId: updatedBooking.bookingId,
    restaurantName: restaurant.name,
    date: updatedBooking.date,
    timeSlot: updatedBooking.timeSlot,
    guests: updatedBooking.guests,
    guestName: updatedBooking.guestName || diner?.name || "there",
    dinerEmail: diner?.email || updatedBooking.guestEmail || "",
    status: transition.to,
    ...(updatedBooking.specialRequests
      ? { specialRequests: updatedBooking.specialRequests }
      : {}),
  });

  res.status(200).json({
    success: true,
    message: transition.message,
    booking: toCustomerBooking(updatedBooking),
  });
};
