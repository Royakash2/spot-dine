import { appUrl, sendEmail } from "./emailService.js";

type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled";

interface BookingEmailDetails {
  bookingId: string;
  restaurantName: string;
  date: Date;
  timeSlot: string;
  guests: number;
  guestName: string;
  specialRequests?: string;
}

interface BookingCreatedNotification extends BookingEmailDetails {
  dinerEmail: string;
  ownerEmail?: string;
  ownerName?: string;
}

interface BookingStatusNotification extends BookingEmailDetails {
  status: BookingStatus;
  dinerEmail: string;
  ownerEmail?: string;
  notifyOwner?: boolean;
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "pending",
  confirmed: "confirmed",
  completed: "completed",
  cancelled: "cancelled",
};

const formatDate = (date: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(date);

const detailsText = (booking: BookingEmailDetails): string =>
  [
    `Reference: ${booking.bookingId}`,
    `Restaurant: ${booking.restaurantName}`,
    `Date: ${formatDate(booking.date)}`,
    `Time: ${booking.timeSlot}`,
    `Guests: ${booking.guests}`,
    ...(booking.specialRequests
      ? [`Special requests: ${booking.specialRequests}`]
      : []),
  ].join("\n");

const safeSend = async (
  to: string,
  toName: string | undefined,
  subject: string,
  text: string,
): Promise<void> => {
  try {
    await sendEmail({
      to,
      ...(toName ? { toName } : {}),
      subject,
      text,
      html: `<div style="font-family: Arial, sans-serif; white-space: pre-line; line-height: 1.6;">${text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</div>`,
    });
  } catch (error) {
    // Email is a side effect: a provider outage must never fail a booking.
    console.error(
      `[email] failed to send "${subject}" to ${to}:`,
      error instanceof Error ? error.message : error,
    );
  }
};

export const notifyBookingCreated = async (
  booking: BookingCreatedNotification,
): Promise<void> => {
  const details = detailsText(booking);

  await Promise.all([
    safeSend(
      booking.dinerEmail,
      booking.guestName,
      `Booking request received — ${booking.restaurantName}`,
      [
        `Hi ${booking.guestName},`,
        "",
        `Your request at ${booking.restaurantName} has been received and is waiting for the restaurant to confirm it.`,
        "",
        details,
        "",
        `View or cancel it here: ${appUrl("/dashboard")}`,
      ].join("\n"),
    ),
    ...(booking.ownerEmail
      ? [
          safeSend(
            booking.ownerEmail,
            booking.ownerName,
            `New booking request — ${booking.restaurantName}`,
            [
              `Hi ${booking.ownerName ?? "there"},`,
              "",
              `${booking.guestName} requested a table at ${booking.restaurantName}.`,
              "",
              details,
              "",
              `Review it in your owner dashboard: ${appUrl("/owner/dashboard")}`,
            ].join("\n"),
          ),
        ]
      : []),
  ]);
};

export const notifyBookingStatusChanged = async (
  booking: BookingStatusNotification,
): Promise<void> => {
  const label = STATUS_LABELS[booking.status];
  const details = detailsText(booking);

  const dinerText = [
    `Hi ${booking.guestName},`,
    "",
    `Your booking at ${booking.restaurantName} is now ${label}.`,
    "",
    details,
    "",
    `View it here: ${appUrl("/dashboard")}`,
  ].join("\n");

  await safeSend(
    booking.dinerEmail,
    booking.guestName,
    `Booking ${label} — ${booking.restaurantName}`,
    dinerText,
  );

  if (booking.notifyOwner && booking.ownerEmail) {
    await safeSend(
      booking.ownerEmail,
      undefined,
      `Booking ${label} — ${booking.restaurantName}`,
      [
        `Booking ${booking.bookingId} at ${booking.restaurantName} is now ${label}.`,
        "",
        details,
        "",
        `View it here: ${appUrl("/owner/dashboard")}`,
      ].join("\n"),
    );
  }
};
