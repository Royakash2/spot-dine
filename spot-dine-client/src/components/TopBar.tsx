import { Link } from "react-router-dom";
import { ArrowUpRight, MapPin } from "lucide-react";

// Concierge + partner utility bar. It scrolls away while the navbar stays sticky.
export default function TopBar() {
    return (
        <div className="border-b border-[#fed488]/20 bg-[linear-gradient(180deg,#4b4c3a_0%,#3e402f_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="mx-auto grid h-9 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-6 md:px-10">
                <div className="hidden items-center gap-1.5 justify-self-start sm:flex">
                    <MapPin size={11} strokeWidth={1.8} className="text-[#e8d3a0]" />
                    <span className="text-[9px] font-medium uppercase tracking-[0.2em] text-[#f4f0e7]/75">
                        New York
                    </span>
                </div>

                <div className="col-start-2 flex items-center justify-center gap-2.5 justify-self-center whitespace-nowrap">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#e8d3a0]">
                        Concierge
                    </span>
                    <span aria-hidden className="h-3 w-px bg-[#f4f0e7]/15" />
                    <a
                        href="mailto:support@spotdine.com"
                        className="text-[9px] font-medium uppercase tracking-[0.16em] text-[#f4f0e7]/80 transition-colors hover:text-white"
                    >
                        support@spotdine.com
                    </a>
                </div>

                <Link
                    to="/owner/dashboard"
                    className="group hidden items-center gap-1.5 justify-self-end text-[9px] font-semibold uppercase tracking-[0.16em] text-[#f4f0e7]/80 transition-colors hover:text-white sm:flex"
                >
                    For Restaurants
                    <ArrowUpRight
                        size={11}
                        strokeWidth={1.8}
                        className="text-[#e8d3a0] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                </Link>
            </div>
        </div>
    );
}
