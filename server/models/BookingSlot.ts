import { Document, model, Schema, Types } from "mongoose";

export interface IBookingSlot extends Document {
  restaurant: Types.ObjectId;
  dateKey: string;
  timeSlot: string;
  booked: number;
  createdAt: Date;
  updatedAt: Date;
}

// One counter per restaurant, calendar day and time slot. Capacity is read
// from the restaurant at request time, so an owner changing totalSeats takes
// effect immediately without rewriting every slot document.
const BookingSlotSchema = new Schema<IBookingSlot>(
  {
    restaurant: {
      type: Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      trim: true,
    },
    timeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    booked: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  },
);

BookingSlotSchema.index(
  { restaurant: 1, dateKey: 1, timeSlot: 1 },
  { unique: true },
);

export const BookingSlot = model<IBookingSlot>(
  "BookingSlot",
  BookingSlotSchema,
);

export default BookingSlot;
