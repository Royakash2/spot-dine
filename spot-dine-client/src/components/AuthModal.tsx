import { ArrowLeft, Lock, Mail, Phone, User, X } from "lucide-react";
import React, { useState } from "react";
import toast from "react-hot-toast";

import { useAppContext } from "../context/AppContext.tsx";
import { authApi } from "../lib/api.ts";

export default function AuthModal() {
    const { isAuthModalOpen, setAuthModalOpen, login, register } = useAppContext();
    const [isLoginTab, setIsLoginTab] = useState<boolean>(true);
    const [forgotMode, setForgotMode] = useState<boolean>(false);

    // Form states
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [phone, setPhone] = useState("");
    const [isOwner, setIsOwner] = useState<boolean>(false);

    const [formLoading, setFormLoading] = useState(false);

    if (!isAuthModalOpen) return null;

    const resetForm = () => {
        setName("");
        setEmail("");
        setPassword("");
        setPhone("");
        setIsOwner(false);
        setForgotMode(false);
    };

    const handleClose = () => {
        resetForm();
        setAuthModalOpen(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (formLoading) return;
        setFormLoading(true);

        try {
            if (forgotMode) {
                const result = await authApi.forgotPassword(email);

                if (result.emailDelivery === "console" || result.emailDelivery === "failed") {
                    toast.error(result.message);
                } else {
                    toast.success(result.message);
                }

                setForgotMode(false);
                setIsLoginTab(true);
                return;
            }

            if (isLoginTab) {
                await login(email, password);
            } else {
                await register(name, email, password, phone, isOwner ? "owner" : "user");
            }
            handleClose();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Authentication failed. Please try again.");
        } finally {
            setFormLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            {/* Click outside to close */}
            <div className="absolute inset-0" onClick={handleClose}></div>

            {/* Modal Container — capped to the viewport so the form scrolls instead of being clipped */}
            <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] bg-white border border-outline-variant/30 ambient-shadow rounded-lg overflow-hidden z-10 transition-soft transform scale-100 flex flex-col">
                {/* Close Button */}
                <button
                    onClick={handleClose}
                    className="absolute top-4 right-4 text-black/55 hover:text-primary transition-colors cursor-pointer"
                    aria-label="Close"
                >
                    <X size={20} />
                </button>

                {/* Header Tabs */}
                {forgotMode ? (
                    <div className="shrink-0 border-b border-outline-variant/20 px-6 py-4">
                        <button
                            type="button"
                            onClick={() => setForgotMode(false)}
                            className="flex items-center gap-2 text-[10px] font-medium tracking-widest uppercase text-black/55 hover:text-primary transition-colors cursor-pointer"
                        >
                            <ArrowLeft size={14} /> Back to sign in
                        </button>
                    </div>
                ) : (
                    <div className="flex shrink-0 border-b border-outline-variant/20">
                        <button
                            onClick={() => {
                                setIsLoginTab(true);
                                setForgotMode(false);
                            }}
                            className={`flex-1 py-5 text-center text-xs font-medium tracking-widest transition-soft cursor-pointer ${
                                isLoginTab
                                    ? "text-primary border-b-2 border-primary bg-surface-container-lowest"
                                    : "text-black/55 hover:text-primary bg-surface-container-low/50"
                            }`}
                        >
                            SIGN IN
                        </button>
                        <button
                            onClick={() => {
                                setIsLoginTab(false);
                                setForgotMode(false);
                            }}
                            className={`flex-1 py-5 text-center text-xs font-medium tracking-widest transition-soft cursor-pointer ${
                                !isLoginTab
                                    ? "text-primary border-b-2 border-primary bg-surface-container-lowest"
                                    : "text-black/55 hover:text-primary bg-surface-container-low/50"
                            }`}
                        >
                            SIGN UP
                        </button>
                    </div>
                )}

                {/* Form Content */}
                <form
                    onSubmit={handleSubmit}
                    className="p-6 sm:p-8 space-y-6 flex-1 min-h-0 overflow-y-auto flex flex-col justify-between"
                >
                    <div>
                        <div className="text-center mb-6">
                            <h2 className="font-display text-2xl font-medium text-primary tracking-tight">
                                {forgotMode ? "Reset your password" : "Welcome to SpotDine"}
                            </h2>
                            <p className="text-xs text-black/55 mt-2 leading-relaxed">
                                {forgotMode
                                    ? "Enter your email and we will send you a secure reset link."
                                    : "Access your exclusive reservations and curated dining profile."}
                            </p>
                        </div>

                        <div className="space-y-5">
                            {/* Name Field (Register Only) */}
                            {!isLoginTab && !forgotMode && (
                                <div className="space-y-1">
                                    <label className="block text-left text-[10px] font-medium text-black/55 tracking-wider uppercase">
                                        FULL NAME
                                    </label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pr-3 pointer-events-none text-black/55">
                                            <User size={16} />
                                        </span>
                                        <input
                                            type="text"
                                            required={!isLoginTab}
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="Sarah Jenkins"
                                            className="w-full pl-7 pb-2 pt-1 text-sm bg-transparent border-b border-outline-variant/60 focus:border-secondary focus:outline-none transition-colors"
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Email Field */}
                            <div className="space-y-1">
                                <label className="block text-left text-[10px] font-medium text-black/55 tracking-wider uppercase">
                                    EMAIL ADDRESS
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pr-3 pointer-events-none text-black/55">
                                        <Mail size={16} />
                                    </span>
                                    <input
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="you@example.com"
                                        className="w-full pl-7 pb-2 pt-1 text-sm bg-transparent border-b border-outline-variant/60 focus:border-secondary focus:outline-none transition-colors"
                                    />
                                </div>
                            </div>

                            {/* Phone Field (Register Only) */}
                            {!isLoginTab && !forgotMode && (
                                <div className="space-y-1">
                                    <label className="block text-left text-[10px] font-medium text-black/55 tracking-wider uppercase">
                                        PHONE NUMBER (OPTIONAL)
                                    </label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pr-3 pointer-events-none text-black/55">
                                            <Phone size={16} />
                                        </span>
                                        <input
                                            type="tel"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            placeholder="+1 (555) 000-0000"
                                            className="w-full pl-7 pb-2 pt-1 text-sm bg-transparent border-b border-outline-variant/60 focus:border-secondary focus:outline-none transition-colors"
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Password Field */}
                            {!forgotMode && (
                                <div className="space-y-1">
                                    <label className="block text-left text-[10px] font-medium text-black/55 tracking-wider uppercase">
                                        PASSWORD
                                    </label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pr-3 pointer-events-none text-black/55">
                                            <Lock size={16} />
                                        </span>
                                        <input
                                            type="password"
                                            required={!forgotMode}
                                            minLength={!isLoginTab ? 8 : undefined}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="••••••••"
                                            className="w-full pl-7 pb-2 pt-1 text-sm bg-transparent border-b border-outline-variant/60 focus:border-secondary focus:outline-none transition-colors"
                                        />
                                    </div>
                                </div>
                            )}

                            {isLoginTab && !forgotMode && (
                                <div className="text-right">
                                    <button
                                        type="button"
                                        onClick={() => setForgotMode(true)}
                                        className="text-[11px] text-black/55 hover:text-secondary underline underline-offset-2 transition-colors cursor-pointer"
                                    >
                                        Forgot password?
                                    </button>
                                </div>
                            )}

                            {/* Owner Checkbox (Register Only) */}
                            {!isLoginTab && !forgotMode && (
                                <div className="flex items-center gap-2.5 pt-2">
                                    <input
                                        type="checkbox"
                                        id="isOwner"
                                        checked={isOwner}
                                        onChange={(e) => setIsOwner(e.target.checked)}
                                        className="h-4 w-4 accent-secondary rounded border-outline-variant/60 cursor-pointer"
                                    />
                                    <label
                                        htmlFor="isOwner"
                                        className="text-xs text-black/55 select-none cursor-pointer"
                                    >
                                        I am a Restaurant Owner / Manager
                                    </label>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Submit Buttons */}
                    <div className="mt-8">
                        <button
                            type="submit"
                            disabled={formLoading}
                            className="w-full bg-primary hover:bg-secondary text-white py-3.5 px-4 text-xs font-medium tracking-widest uppercase focus:outline-none transition-colors disabled:opacity-75 cursor-pointer"
                        >
                            {formLoading
                                ? "PROCESSING..."
                                : forgotMode
                                  ? "SEND RESET LINK"
                                  : isLoginTab
                                    ? "LOGIN"
                                    : "CREATE ACCOUNT"}
                        </button>

                        <p className="text-center text-[11px] text-black/55/80 mt-4 leading-relaxed">
                            By signing in, you agree to our{" "}
                            <a href="#" className="underline hover:text-primary">
                                Terms of Service
                            </a>
                            .
                        </p>
                    </div>
                </form>
            </div>
        </div>
    );
}
