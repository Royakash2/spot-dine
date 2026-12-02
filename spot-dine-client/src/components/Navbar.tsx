import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAppContext } from "../context/AppContext.tsx";
import {
    Menu,
    X,
    LogOut,
    LayoutDashboard,
    ShieldCheck,
    Settings,
    ChevronDown,
    ArrowUpRight,
} from "lucide-react";
import TopBar from "./TopBar.tsx";
import ProfileSettingsModal from "./profile/ProfileSettingsModal.tsx";
import EmailVerificationBanner from "./EmailVerificationBanner.tsx";

export default function Navbar() {
    const { user, logout, setAuthModalOpen } = useAppContext();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [scrolled, setScrolled] = useState(() => window.scrollY > 8);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const navRef = useRef<HTMLElement>(null);
    const [mobileDrawerTop, setMobileDrawerTop] = useState(64);

    const navigate = useNavigate();
    const location = useLocation();
    const [menuLocationKey, setMenuLocationKey] = useState(location.key);

    // Close menus whenever the route changes. Adjusting state during render is
    // React's recommended alternative to a state-setting effect here.
    if (menuLocationKey !== location.key) {
        setMenuLocationKey(location.key);
        setMobileMenuOpen(false);
        setDropdownOpen(false);
    }

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 8);
        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    // The mobile drawer is fixed, so keep its top edge pinned to the navbar's
    // bottom as the concierge bar scrolls away and the navbar sticks.
    useLayoutEffect(() => {
        if (!mobileMenuOpen) return;

        const updateDrawerTop = () => {
            const bottom = navRef.current?.getBoundingClientRect().bottom;
            if (bottom) setMobileDrawerTop(Math.round(bottom));
        };

        updateDrawerTop();
        window.addEventListener("scroll", updateDrawerTop, { passive: true });
        window.addEventListener("resize", updateDrawerTop);
        return () => {
            window.removeEventListener("scroll", updateDrawerTop);
            window.removeEventListener("resize", updateDrawerTop);
        };
    }, [mobileMenuOpen]);

    // Dismiss the account menu on outside click or Escape.
    useEffect(() => {
        if (!dropdownOpen) return;

        const handlePointerDown = (event: MouseEvent) => {
            if (!dropdownRef.current?.contains(event.target as Node)) {
                setDropdownOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setDropdownOpen(false);
        };

        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [dropdownOpen]);

    const handleDashboardClick = () => {
        if (!user) {
            setAuthModalOpen(true);
        } else {
            navigate("/dashboard");
        }
    };

    const navLinks = [
        {
            name: "Discover",
            path: "/",
            isButton: false,
            isActive: location.pathname === "/",
        },
        {
            name: "Restaurants",
            path: "/search",
            isButton: false,
            isActive:
                location.pathname.startsWith("/search") ||
                location.pathname.startsWith("/restaurant/"),
        },
        {
            name: "My Bookings",
            isButton: true,
            action: handleDashboardClick,
            isActive: location.pathname === "/dashboard",
        },
    ];

    const desktopLinkClasses = (isActive: boolean) =>
        `group relative inline-flex items-center whitespace-nowrap py-2 text-[11px] font-medium uppercase tracking-[0.2em] transition-colors duration-300 ${
            isActive ? "text-secondary-container" : "text-white/55 hover:text-white"
        }`;

    const underlineClasses = (isActive: boolean) =>
        `absolute -bottom-0.5 left-1/2 h-px -translate-x-1/2 bg-secondary-container transition-all duration-300 ${
            isActive
                ? "w-5 opacity-100"
                : "w-0 opacity-0 group-hover:w-3 group-hover:opacity-60"
        }`;

    const roleLabel =
        user?.role === "admin"
            ? "Administrator"
            : user?.role === "owner"
              ? "Restaurant partner"
              : "Member";

    return (
        <>
            <TopBar />

            <nav
                ref={navRef}
                className={`sticky top-0 z-40 border-b border-white/[0.07] bg-[#121212]  ${scrolled ? "" : ""}`}
            >
                <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between px-6 md:px-10 lg:h-20">
                    {/* Desktop navigation */}
                    <div className="hidden items-center gap-9 lg:flex">
                        {navLinks.map((link, index) =>
                            link.isButton ? (
                                <button
                                    key={index}
                                    onClick={link.action}
                                    className={`${desktopLinkClasses(link.isActive)} cursor-pointer`}
                                >
                                    {link.name}
                                    <span className={underlineClasses(link.isActive)} />
                                </button>
                            ) : (
                                <Link
                                    key={index}
                                    to={link.path!}
                                    className={desktopLinkClasses(link.isActive)}
                                >
                                    {link.name}
                                    <span className={underlineClasses(link.isActive)} />
                                </Link>
                            ),
                        )}
                    </div>

                    {/* Brand — centered on desktop, left on mobile */}
                    <Link
                        to="/"
                        aria-label="SpotDine home"
                        className="shrink-0 transition-opacity duration-300 hover:opacity-75 lg:absolute lg:left-1/2 lg:-translate-x-1/2"
                    >
                        <img
                            src="/logo.svg"
                            alt="SpotDine"
                            className="h-8 brightness-0 invert lg:h-9"
                        />
                    </Link>

                    {/* Desktop actions */}
                    <div className="hidden items-center gap-5 lg:flex">
                        {user ? (
                            <div className="relative" ref={dropdownRef}>
                                <button
                                    onClick={() => setDropdownOpen((open) => !open)}
                                    aria-haspopup="menu"
                                    aria-expanded={dropdownOpen}
                                    className="group flex cursor-pointer items-center gap-2.5 py-1.5"
                                >
                                    <span className="flex size-8 items-center justify-center rounded-full bg-secondary-container text-[11px] font-medium uppercase text-[#1a1c1c] ring-1 ring-white/15 transition duration-300 group-hover:ring-secondary-container/70">
                                        {user.name.charAt(0)}
                                    </span>
                                    <span className="max-w-[110px] truncate text-[11px] font-medium uppercase tracking-[0.16em] text-white/80">
                                        {user.name.split(" ")[0]}
                                    </span>
                                    <ChevronDown
                                        size={14}
                                        className={`text-white/40 transition-transform duration-300 ${
                                            dropdownOpen ? "rotate-180" : ""
                                        }`}
                                    />
                                </button>

                                {/* Account menu */}
                                {dropdownOpen && (
                                    <div
                                        role="menu"
                                        className="nav-dropdown-enter absolute right-0 top-full mt-3 w-64 overflow-hidden rounded-lg border border-black/[0.06] bg-white shadow-[0_28px_60px_-24px_rgba(0,0,0,0.45)]"
                                    >
                                        <div className="border-b border-black/[0.05] px-4 py-3.5">
                                            <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-secondary">
                                                {roleLabel}
                                            </p>
                                            <p className="mt-1 truncate text-sm text-primary">
                                                {user.name}
                                            </p>
                                            <p className="truncate text-xs text-black/45">
                                                {user.email}
                                            </p>
                                        </div>

                                        <div className="p-1.5">
                                            <button
                                                onClick={handleDashboardClick}
                                                className="flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs text-black/60 transition-colors hover:bg-surface hover:text-primary"
                                            >
                                                <LayoutDashboard size={15} className="text-black/35" />
                                                My Bookings
                                            </button>

                                            <button
                                                onClick={() => {
                                                    setDropdownOpen(false);
                                                    setSettingsOpen(true);
                                                }}
                                                className="flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs text-black/60 transition-colors hover:bg-surface hover:text-primary"
                                            >
                                                <Settings size={15} className="text-black/35" />
                                                Account Settings
                                            </button>

                                            {user.role === "admin" && (
                                                <Link
                                                    to="/admin/dashboard"
                                                    className="flex items-center gap-3 rounded-md px-3 py-2.5 text-xs text-black/60 transition-colors hover:bg-surface hover:text-primary"
                                                >
                                                    <ShieldCheck size={15} className="text-black/35" />
                                                    Admin Panel
                                                </Link>
                                            )}

                                            {user.role === "owner" && (
                                                <Link
                                                    to="/owner/dashboard"
                                                    className="flex items-center gap-3 rounded-md px-3 py-2.5 text-xs text-black/60 transition-colors hover:bg-surface hover:text-primary"
                                                >
                                                    <ShieldCheck size={15} className="text-black/35" />
                                                    Owner Panel
                                                </Link>
                                            )}
                                        </div>

                                        <div className="border-t border-black/[0.05] p-1.5">
                                            <button
                                                onClick={logout}
                                                className="flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs text-error transition-colors hover:bg-error-container/40"
                                            >
                                                <LogOut size={15} />
                                                Sign Out
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <>
                                <button
                                    onClick={() => setAuthModalOpen(true)}
                                    className="group relative cursor-pointer whitespace-nowrap py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-white/55 transition-colors duration-300 hover:text-white"
                                >
                                    Sign In
                                    <span className="absolute -bottom-0.5 left-1/2 h-px w-0 -translate-x-1/2 bg-secondary-container opacity-0 transition-all duration-300 group-hover:w-4 group-hover:opacity-60" />
                                </button>

                                <span aria-hidden className="h-4 w-px bg-white/15" />

                                <button
                                    onClick={() => setAuthModalOpen(true)}
                                    className="group inline-flex cursor-pointer items-center gap-2 whitespace-nowrap bg-secondary-container px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[#1a1c1c] transition-soft hover:bg-white"
                                >
                                    Sign Up
                                    <ArrowUpRight
                                        size={13}
                                        className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                                    />
                                </button>
                            </>
                        )}
                    </div>

                    {/* Mobile menu toggle */}
                    <div className="flex items-center lg:hidden">
                        <button
                            onClick={() => setMobileMenuOpen((open) => !open)}
                            className="flex size-10 cursor-pointer items-center justify-center text-white/80 transition-colors hover:text-secondary-container"
                            aria-label="Toggle menu"
                            aria-expanded={mobileMenuOpen}
                        >
                            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                        </button>
                    </div>
                </div>

                {/* Mobile drawer */}
                {mobileMenuOpen && (
                    <div
                        style={{ top: mobileDrawerTop }}
                        className="nav-drawer-enter fixed inset-x-0 bottom-0 z-50 flex flex-col gap-5 overflow-y-auto overscroll-contain bg-[#121212] px-6 py-7 lg:hidden"
                    >
                        {navLinks.map((link, index) => {
                            const content = (
                                <span className="flex items-center gap-3">
                                    <span
                                        className={`h-px transition-all duration-300 ${
                                            link.isActive
                                                ? "w-4 bg-secondary-container"
                                                : "w-0 bg-transparent"
                                        }`}
                                    />
                                    {link.name}
                                </span>
                            );
                            const classes = `text-xs uppercase tracking-[0.18em] transition-colors ${
                                link.isActive
                                    ? "text-secondary-container"
                                    : "text-white/65 hover:text-white"
                            }`;

                            return link.isButton ? (
                                <button
                                    key={index}
                                    onClick={link.action}
                                    className={`${classes} cursor-pointer text-left`}
                                >
                                    {content}
                                </button>
                            ) : (
                                <Link key={index} to={link.path!} className={classes}>
                                    {content}
                                </Link>
                            );
                        })}

                        <div className="my-1 border-t border-white/10" />

                        {user ? (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-3">
                                    <span className="flex size-10 items-center justify-center rounded-full bg-secondary-container text-sm uppercase text-[#1a1c1c] ring-1 ring-white/15">
                                        {user.name.charAt(0)}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-secondary-container">
                                            {roleLabel}
                                        </p>
                                        <p className="truncate text-sm text-white">{user.name}</p>
                                        <p className="truncate text-xs text-white/45">{user.email}</p>
                                    </div>
                                </div>
                                <Link
                                    to="/dashboard"
                                    className="text-sm font-medium text-white/65 hover:text-white"
                                >
                                    My Bookings
                                </Link>
                                <button
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        setSettingsOpen(true);
                                    }}
                                    className="flex cursor-pointer items-center gap-2 text-left text-sm font-medium text-white/65 hover:text-white"
                                >
                                    <Settings size={14} />
                                    Account Settings
                                </button>
                                {user.role === "admin" && (
                                    <Link
                                        to="/admin/dashboard"
                                        className="text-sm font-medium text-white/65 hover:text-white"
                                    >
                                        Admin Console
                                    </Link>
                                )}
                                {user.role === "owner" && (
                                    <Link
                                        to="/owner/dashboard"
                                        className="text-sm font-medium text-white/65 hover:text-white"
                                    >
                                        Owner Console
                                    </Link>
                                )}
                                <button
                                    onClick={logout}
                                    className="cursor-pointer text-left text-sm font-medium text-red-300"
                                >
                                    Sign Out
                                </button>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={() => setAuthModalOpen(true)}
                                    className="w-full cursor-pointer border border-white/20 py-3 text-center text-[11px] font-medium uppercase tracking-[0.18em] text-white transition-colors hover:border-secondary-container hover:text-secondary-container"
                                >
                                    Sign In
                                </button>
                                <button
                                    onClick={() => setAuthModalOpen(true)}
                                    className="w-full cursor-pointer bg-secondary-container py-3 text-center text-[11px] font-medium uppercase tracking-[0.18em] text-[#1a1c1c] transition-colors hover:bg-white"
                                >
                                    Sign Up
                                </button>
                            </div>
                        )}

                        <p className="mt-auto pt-10 text-[9px] uppercase tracking-[0.25em] text-white/25">
                            Curated dining experiences
                        </p>
                    </div>
                )}

                <ProfileSettingsModal
                    isOpen={settingsOpen}
                    onClose={() => setSettingsOpen(false)}
                />
            </nav>
            <EmailVerificationBanner />
        </>
    );
}
