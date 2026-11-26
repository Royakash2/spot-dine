import { Document, model, Schema, Types } from "mongoose";
import { randomBytes } from "node:crypto";
import type { BookingStatus } from "../config/booking.js";
import { computeStartsAt, formatDateKey } from "../utils/bookingTime.js";

export interface IBooking extends Document {
  bookingId: string;
  restaurant: Types.ObjectId;
  user: Types.ObjectId;
  // UTC midnight of the chosen calendar day.
  date: Date;
  // YYYY-MM-DD copy used as the slot-counter key and for exact-day queries.
  dateKey?: string;
  // Real UTC instant of the reservation, derived from date + timeSlot + offset.
  startsAt?: Date;
  timezoneOffsetMinutes: number;
  timeSlot: string;
  guests: number;
  occasion?: string;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  status: BookingStatus;
  specialRequests?: string;
  idempotencyKey?: string;
  cancelledAt?: Date;
  cancelledBy?: Types.ObjectId;
  completedAt?: Date;
  deletedAt?: Date | null;
  deletedBy?: Types.ObjectId | null;
  deletionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Human-readable confirmation code shown to diners, owners and admins.
// 64 random bits make accidental collisions negligible while staying short.
export const generateBookingId = (): string =>
  `GR-${randomBytes(8).toString("hex").toUpperCase()}`;

const BookingSchema = new Schema<IBooking>(
  {
    // sparse keeps the unique index buildable for pre-existing bookings,
    // which get a reference code backfilled on their next save
    bookingId: {
      type: String,
      required: true,
      unique: true,
      sparse: true,
      trim: true,
    },
    restaurant: {
      type: Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    dateKey: {
      type: String,
      trim: true,
    },
    startsAt: {
      type: Date,
    },
    timezoneOffsetMinutes: {
      type: Number,
      default: 0,
    },
    timeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    guests: {
      type: Number,
      required: true,
      min: 1,
    },
    occasion: {
      type: String,
      trim: true,
      default: "",
    },
    // Contact details as entered on the booking form (snapshot at booking time)
    guestName: { type: String, trim: true, default: "" },
    guestEmail: { type: String, trim: true, lowercase: true, default: "" },
    guestPhone: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["pending", "confirmed", "completed", "cancelled"],
      default: "pending",
    },
    specialRequests: {
      type: String,
      trim: true,
      default: "",
    },
    // Client-generated key so a retried request returns the original booking
    // instead of creating a duplicate reservation.
    idempotencyKey: {
      type: String,
      trim: true,
    },
    cancelledAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
    completedAt: { type: Date },
    // Soft delete keeps the financial/history record while hiding it from
    // normal queries. Only maintenance tooling may hard-delete.
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    deletionReason: { type: String, default: "" },
  },
  {
    timestamps: true,
  },
);

// Backfill derived fields on documents that predate them, so older bookings
// can still be confirmed/cancelled without tripping validation.
BookingSchema.pre("validate", function () {
  if (!this.bookingId) {
    this.bookingId = generateBookingId();
  }

  if (this.date && !this.dateKey) {
    this.dateKey = formatDateKey(this.date);
  }

  if (this.date && this.timeSlot && !this.startsAt) {
    const startsAt = computeStartsAt(
      this.date,
      this.timeSlot,
      this.timezoneOffsetMinutes ?? 0,
    );

    if (startsAt) {
      this.startsAt = startsAt;
    }
  }
});

// Index for fast availability queries:
// "for restaurant X, on date Y, across all time slots"
BookingSchema.index({ restaurant: 1, date: 1, timeSlot: 1 });

// Slot-counter lookups use the exact calendar-day string.
BookingSchema.index({ restaurant: 1, dateKey: 1, timeSlot: 1 });

// Index for fast user booking history lookups
BookingSchema.index({ user: 1, date: -1 });

// One active booking per diner, venue, date and slot. Enforced by the database
// so a double-click or retried request cannot create two reservations.
// Cancelled/completed bookings are excluded, so a slot frees up again.
BookingSchema.index(
  { user: 1, restaurant: 1, date: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "confirmed"] } },
  },
);

// Idempotency keys are scoped to the diner and only indexed when present.
BookingSchema.index(
  { user: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);

// Background auto-complete: confirmed bookings whose window has ended.
BookingSchema.index({ status: 1, startsAt: 1 });

// Admin dashboards: "latest bookings" and status filters
BookingSchema.index({ status: 1, createdAt: -1 });

export const Booking = model<IBooking>("Booking", BookingSchema);

export default Booking;
