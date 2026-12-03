import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, MapPin, Calendar, Users, ArrowRight } from "lucide-react";
import { assets } from "../../assets/assets";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, EffectFade } from "swiper/modules";

// Swiper styles
import "swiper/css";
import "swiper/css/effect-fade";

const heroImages = [
    assets.hero_bg_two,
    assets.hero_bg_img,
    assets.default_restaurant_img,
];

export default function Hero() {
    const navigate = useNavigate();

    // Search input states
    const [searchQuery, setSearchQuery] = useState("");
    const [location, setLocation] = useState("");
    const [date, setDate] = useState("");
    const [guests, setGuests] = useState("2");
    const [activeSlide, setActiveSlide] = useState(0);

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const params = new URLSearchParams();
        if (searchQuery) params.append("search", searchQuery);
        if (location) params.append("location", location);
        if (date) params.append("date", date);
        if (guests) params.append("guests", guests);

        navigate(`/search?${params.toString()}`);
    };

    const slideNumber = String(activeSlide + 1).padStart(2, "0");
    const totalSlides = String(heroImages.length).padStart(2, "0");

    return (
        <section className="relative overflow-hidden bg-[#f4f0e7]">
            <div className="mx-auto grid max-w-7xl grid-cols-1 lg:min-h-[660px] lg:grid-cols-[1.03fr_0.97fr]">
                {/* Framed image — top on mobile, right on desktop */}
                <div className="relative order-1 h-[300px] min-w-0 sm:h-[380px] lg:order-2 lg:h-[590px]">
                    <div className="absolute inset-4 overflow-hidden border border-black/10 bg-black md:inset-6 lg:inset-5 xl:inset-6">
                        <Swiper
                            modules={[Autoplay, EffectFade]}
                            effect="fade"
                            fadeEffect={{ crossFade: true }}
                            speed={1200}
                            autoplay={{ delay: 6000, disableOnInteraction: false }}
                            loop
                            onSlideChange={(swiper) => setActiveSlide(swiper.realIndex)}
                            className="h-full w-full"
                        >
                            {heroImages.map((image, index) => (
                                <SwiperSlide key={index}>
                                    <img
                                        src={image}
                                        alt=""
                                        aria-hidden="true"
                                        className="h-full w-full object-cover"
                                    />
                                </SwiperSlide>
                            ))}
                        </Swiper>

                        {/* Readability scrim for the caption */}
                        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/75 via-black/10 to-black/5" />

                        {/* Gallery frame */}
                        <div className="pointer-events-none absolute inset-3 z-10 border border-white/20" />

                        {/* Image label */}
                        <div className="absolute left-5 top-5 z-20 flex items-center gap-2 border border-white/15 bg-black/25 px-3 py-1.5 backdrop-blur-sm">
                            <span className="size-1 rotate-45 bg-secondary-container" />
                            <span className="text-[8px] font-medium uppercase tracking-[0.28em] text-white/85">
                                Featured dining rooms
                            </span>
                        </div>

                        {/* Image caption */}
                        <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-6 p-5 sm:p-7 lg:p-8">
                            <div>
                                <p className="text-[8px] font-medium uppercase tracking-[0.3em] text-secondary-container">
                                    The SpotDine collection
                                </p>
                                <p className="mt-2 max-w-[260px] font-display text-xl leading-tight text-white sm:text-2xl">
                                    A table worth the evening
                                </p>
                            </div>

                            <div className="shrink-0 pb-1 font-display text-sm text-white/50">
                                <span className="text-secondary-container">{slideNumber}</span>
                                <span className="mx-1.5 text-white/30">/</span>
                                <span>{totalSlides}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Content panel — below image on mobile, left on desktop */}
                <div className="relative order-2 flex min-w-0 flex-col justify-center px-6 py-12 sm:px-10 sm:py-16 lg:order-1 lg:px-10 lg:py-14">
                    <div className="max-w-xl sm:max-w-2xl lg:max-w-xl">
                        <div className="flex items-center gap-3">
                            <span className="h-px w-7 bg-secondary" />
                            <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-secondary">
                                Exquisite dining experiences
                            </span>
                        </div>

                        <h1 className="mt-6 font-display text-[2.15rem] leading-[1.03] tracking-[-0.015em] text-primary min-[360px]:text-[2.5rem] sm:text-[3.2rem] lg:text-[3rem] xl:text-[3.75rem]">
                            Curation for the
                            <span className="mt-1 block">
                                <span className=" text-secondary">Discerning</span>{" "}
                                Palate
                            </span>
                        </h1>

                        <p className="mt-6 max-w-md text-sm font-light leading-relaxed text-black/55 md:text-[15px]">
                            Discover and secure reservations at the city's most exclusive
                            restaurants. From hidden local gems to Michelin-starred culinary
                            masterpieces.
                        </p>

                        {/* Booking slip */}
                        <form
                            onSubmit={handleSearchSubmit}
                            className="mt-9 border border-black/10 bg-white shadow-[0_30px_70px_-40px_rgba(0,0,0,0.5)]"
                        >
                            <div className="flex items-center justify-between gap-4 border-b border-black/[0.07] px-4 py-2.5 sm:px-5">
                                <span className="text-[8px] font-semibold uppercase tracking-[0.26em] text-secondary">
                                    Reserve your table
                                </span>
                                <span className="text-[8px] font-medium uppercase tracking-[0.2em] text-black/30">
                                    SpotDine Selects
                                </span>
                            </div>

                            <div className="grid grid-cols-2">
                                <label className="flex cursor-pointer flex-col justify-center gap-1 border-b border-r border-black/[0.07] px-4 py-3.5 sm:px-5 sm:py-4">
                                    <span className="flex items-center gap-1.5 text-[8px] font-semibold uppercase tracking-[0.24em] text-black/40">
                                        <Search size={11} className="text-secondary" />
                                        What
                                    </span>
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Cuisine or venue"
                                        className="w-full bg-transparent text-[13px] text-on-surface outline-none placeholder:text-black/35"
                                    />
                                </label>

                                <label className="flex cursor-pointer flex-col justify-center gap-1 border-b border-black/[0.07] px-4 py-3.5 sm:px-5 sm:py-4">
                                    <span className="flex items-center gap-1.5 text-[8px] font-semibold uppercase tracking-[0.24em] text-black/40">
                                        <MapPin size={11} className="text-secondary" />
                                        Where
                                    </span>
                                    <input
                                        type="text"
                                        value={location}
                                        onChange={(e) => setLocation(e.target.value)}
                                        placeholder="City or area"
                                        className="w-full bg-transparent text-[13px] text-on-surface outline-none placeholder:text-black/35"
                                    />
                                </label>

                                <label className="flex cursor-pointer flex-col justify-center gap-1 border-r border-black/[0.07] px-4 py-3.5 sm:px-5 sm:py-4">
                                    <span className="flex items-center gap-1.5 text-[8px] font-semibold uppercase tracking-[0.24em] text-black/40">
                                        <Calendar size={11} className="text-secondary" />
                                        When
                                    </span>
                                    <input
                                        type="date"
                                        value={date}
                                        onChange={(e) => setDate(e.target.value)}
                                        className="w-full cursor-pointer bg-transparent text-[13px] text-on-surface outline-none"
                                    />
                                </label>

                                <label className="flex cursor-pointer flex-col justify-center gap-1 px-4 py-3.5 sm:px-5 sm:py-4">
                                    <span className="flex items-center gap-1.5 text-[8px] font-semibold uppercase tracking-[0.24em] text-black/40">
                                        <Users size={11} className="text-secondary" />
                                        Guests
                                    </span>
                                    <select
                                        value={guests}
                                        onChange={(e) => setGuests(e.target.value)}
                                        className="w-full cursor-pointer bg-transparent text-[13px] text-on-surface outline-none"
                                    >
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                            <option key={n} value={String(n)}>
                                                {n} {n === 1 ? "Guest" : "Guests"}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            <button
                                type="submit"
                                className="group flex w-full cursor-pointer items-center justify-between bg-primary px-5 py-3.5 text-white transition-colors duration-300 hover:bg-secondary"
                            >
                                <span className="text-[10px] font-medium uppercase tracking-[0.24em]">
                                    Find a table
                                </span>
                                <ArrowRight
                                    size={15}
                                    className="transition-transform duration-300 group-hover:translate-x-1"
                                />
                            </button>
                        </form>

                        <div className="mt-5 flex items-center gap-2 text-[8px] font-medium uppercase tracking-[0.24em] text-black/35">
                            <span className="size-1 rotate-45 bg-secondary" />
                            Fine dining · Curated reservations
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
