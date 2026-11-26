import type { Booking } from "../types.ts";

// Keep in sync with server/config/booking.ts until the shared package exists.
export const CANCELLATION_CUTOFF_HOURS = 24;

export const cancellationPolicyText = `Free cancellation up to ${CANCELLATION_CUTOFF_HOURS} hours before your reservation.`;

// The server sends `canCancel` on /bookings/my. The timestamp fallback keeps
// the UI safe if an older API response is cached.
export const isCancellationOpen = (
    booking: Pick<Booking, "canCancel" | "startsAt">,
): boolean => {
    if (booking.canCancel !== undefined) return booking.canCancel;
    if (!booking.startsAt) return true;

    const startsAt = new Date(booking.startsAt).getTime();
    if (Number.isNaN(startsAt)) return true;

    return Date.now() <= startsAt - CANCELLATION_CUTOFF_HOURS * 60 * 60 * 1000;
};
