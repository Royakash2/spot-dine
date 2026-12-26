import { Calendar, Users } from "lucide-react";

import { CANCELLATION_CUTOFF_HOURS } from "../../lib/bookingPolicy.ts";
import { formatTimeSlot, todayInputValue } from "../../lib/date.ts";
import type { Restaurant, SlotAvailability } from "../../types.ts";

interface BookingWidgetProps {
    restaurant: Restaurant;
    selectedDate: string;
    setSelectedDate: (date: string) => void;
    selectedGuests: string;
    setSelectedGuests: (guests: string) => void;
    selectedSlot: string;
    setSelectedSlot: (slot: string) => void;
    slotsAvailability: SlotAvailability[];
    loadingSlots: boolean;
    isAuthenticated: boolean;
    handleReserveClick: () => void;
}

export default function BookingWidget({
    restaurant,
    selectedDate,
    setSelectedDate,
    selectedGuests,
    setSelectedGuests,
    selectedSlot,
    setSelectedSlot,
    slotsAvailability,
    loadingSlots,
    isAuthenticated,
    handleReserveClick,
}: BookingWidgetProps) {
    if (!restaurant) return null;

    return (
        <div className="bg-white border border-outline-variant/20 p-6 rounded-md shadow-sm text-left">
            <h3 className="font-display text-lg font-medium text-primary mb-4 pb-3 border-b border-outline-variant/10">
                Book a Table
            </h3>

            <div className="space-y-4">
                {/* Guests count */}
                <div className="space-y-1">
                    <label className="block text-[10px] font-medium text-black/55 tracking-wider uppercase">
                        PARTY SIZE
                    </label>
                    <div className="relative">
                        <Users className="absolute left-3 top-3 text-black/55" size={16} />
                        <select
                            value={selectedGuests}
                            onChange={(e) => setSelectedGuests(e.target.value)}
                            className="w-full bg-surface-container-low/30 pl-9 pr-3 py-2.5 text-xs border border-outline-variant/40 focus:border-secondary focus:outline-none rounded-md cursor-pointer"
                        >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                <option key={n} value={String(n)}>
                                    {n} {n === 1 ? "Guest" : "Guests"}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Date */}
                <div className="space-y-1">
                    <label className="block text-[10px] font-medium text-black/55 tracking-wider uppercase">DATE</label>
                    <div className="relative">
                        <Calendar className="absolute left-3 top-3 text-black/55" size={16} />
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            min={todayInputValue()}
                            className="w-full bg-surface-container-low/30 pl-9 pr-3 py-2.5 text-xs border border-outline-variant/40 focus:border-secondary focus:outline-none rounded-md cursor-pointer"
                        />
                    </div>
                </div>

                {/* Time Slots Grid */}
                <div className="space-y-2 pt-2">
                    <span className="block text-[10px] font-medium text-black/55 tracking-wider uppercase">
                        AVAILABLE TIMES
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                        {loadingSlots ? (
                            <div className="col-span-3 py-4 text-center flex justify-center">
                                <div className="w-5 h-5 border-2 border-outline-variant/30 border-t-secondary rounded-full animate-spin"></div>
                            </div>
                        ) : (
                            (() => {
                                const isToday = selectedDate === todayInputValue();
                                const allSlots: SlotAvailability[] =
                                    slotsAvailability.length > 0
                                        ? slotsAvailability
                                        : restaurant.availableSlots.map((time) => ({
                                              time,
                                              availableSeats: restaurant.totalSeats,
                                              isAvailable: true,
                                          }));
                                const visibleSlots = allSlots.filter((slotInfo) => {
                                    if (!isToday) return true;
                                    const [slotHour, slotMinute] = slotInfo.time.split(":").map(Number);
                                    const now = new Date();
                                    return (
                                        slotHour > now.getHours() ||
                                        (slotHour === now.getHours() && slotMinute > now.getMinutes())
                                    );
                                });

                                if (visibleSlots.length === 0) {
                                    return (
                                        <div className="col-span-3 py-4 text-center text-[11px] text-black/45 italic">
                                            No time slots available for this date.
                                        </div>
                                    );
                                }

                                return visibleSlots.map((slotInfo) => {
                                    const slot = slotInfo.time;
                                    const isSelected = selectedSlot === slot;
                                    const isFull =
                                        !slotInfo.isAvailable || slotInfo.availableSeats < Number(selectedGuests);
                                    const isLow =
                                        !isFull && slotInfo.availableSeats <= 5 && slotsAvailability.length > 0;
                                    return (
                                        <button
                                            key={slot}
                                            type="button"
                                            disabled={isFull}
                                            onClick={() => setSelectedSlot(slot)}
                                            className={`py-2 px-1 text-center text-[10px] font-medium tracking-wider uppercase border transition-all rounded-sm ${
                                                isSelected
                                                    ? "bg-secondary border-secondary text-white shadow-sm cursor-pointer"
                                                    : isFull
                                                      ? "bg-black/5 border-outline-variant/10 text-black/25 cursor-not-allowed opacity-50"
                                                      : "border-outline-variant/40 text-black/55 hover:border-primary hover:text-primary cursor-pointer"
                                            }`}
                                        >
                                            {formatTimeSlot(slot)}
                                            {isFull && (
                                                <span className="block text-[8px] text-error uppercase mt-0.5">
                                                    Full
                                                </span>
                                            )}
                                            {isLow && (
                                                <span className="block text-[8px] text-amber-600 mt-0.5">
                                                    {slotInfo.availableSeats} left
                                                </span>
                                            )}
                                        </button>
                                    );
                                });
                            })()
                        )}
                    </div>
                </div>

                {/* Action Button */}
                <button
                    onClick={handleReserveClick}
                    className="w-full bg-primary hover:bg-secondary text-on-primary py-4 mt-6 text-xs font-medium tracking-widest uppercase transition-colors cursor-pointer"
                >
                    {isAuthenticated ? "RESERVE NOW" : "LOGIN TO RESERVE"}
                </button>

                <p className="text-center text-[10px] text-black/55 mt-3 leading-relaxed">
                    No reservation fee. Cancel for free up to {CANCELLATION_CUTOFF_HOURS} hours prior.
                </p>
            </div>
        </div>
    );
}
