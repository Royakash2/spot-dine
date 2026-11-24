import { useState } from "react";
import toast from "react-hot-toast";
import { MailWarning, X } from "lucide-react";
import { useAppContext } from "../context/AppContext.tsx";
import { authApi } from "../lib/api.ts";

export default function EmailVerificationBanner() {
    const { user } = useAppContext();
    const [dismissed, setDismissed] = useState(false);
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [notice, setNotice] = useState("");

    if (!user || user.emailVerified || dismissed) {
        return null;
    }

    const resend = async () => {
        if (sending) return;
        setSending(true);

        try {
            const result = await authApi.resendVerification();

            if (result.emailDelivery === "console") {
                setSent(false);
                setNotice(result.message);
                toast(result.message);
                return;
            }

            if (result.emailDelivery === "failed") {
                setSent(false);
                setNotice(result.message);
                toast.error(result.message);
                return;
            }

            setSent(true);
            setNotice("");
            toast.success(result.message);
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Could not send the verification email.",
            );
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="bg-amber-50 border-b border-amber-200/70">
            <div className="max-w-7xl mx-auto px-6 md:px-10 py-2.5 flex items-center gap-3">
                <MailWarning size={17} className="text-amber-700 shrink-0" />
                <p className="text-xs text-amber-900 leading-relaxed flex-1">
                    {notice ||
                        (sent
                            ? "Verification email sent. Check your inbox."
                            : "Please verify your email address to secure your account.")}
                </p>
                {!sent && (
                    <button
                        onClick={resend}
                        disabled={sending}
                        className="text-[10px] font-medium tracking-wider uppercase text-amber-900 underline underline-offset-2 hover:text-amber-700 disabled:opacity-60 cursor-pointer"
                    >
                        {sending ? "SENDING..." : "RESEND EMAIL"}
                    </button>
                )}
                <button
                    onClick={() => setDismissed(true)}
                    aria-label="Dismiss verification reminder"
                    className="text-amber-700 hover:text-amber-900 cursor-pointer"
                >
                    <X size={16} />
                </button>
            </div>
        </div>
    );
}
