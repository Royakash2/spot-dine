import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";
import Navbar from "../components/Navbar.tsx";
import { useAppContext } from "../context/AppContext.tsx";
import { authApi, getToken } from "../lib/api.ts";

type VerifyState = "verifying" | "success" | "error";

export default function VerifyEmail() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token") ?? "";
    const { updateUser } = useAppContext();
    const [state, setState] = useState<VerifyState>(token ? "verifying" : "error");
    const [message, setMessage] = useState(
        token ? "" : "This verification link is missing its token.",
    );

    useEffect(() => {
        if (!token) return;

        let cancelled = false;

        const verify = async () => {
            try {
                const result = await authApi.verifyEmail(token);
                if (cancelled) return;

                // A visitor may open the link in a different browser or while
                // signed in as someone else, so refresh the existing session
                // instead of replacing it with the token's user.
                if (getToken()) {
                    try {
                        updateUser(await authApi.me());
                    } catch {
                        // Verification succeeded; a failed refresh should not
                        // turn the page into an error state.
                    }
                }

                setMessage(result.message);
                setState("success");
            } catch (error) {
                if (cancelled) return;
                setMessage(
                    error instanceof Error
                        ? error.message
                        : "We could not verify this email address.",
                );
                setState("error");
            }
        };

        void verify();

        return () => {
            cancelled = true;
        };
    }, [token, updateUser]);

    return (
        <div className="min-h-screen bg-[#F9F9F9]">
            <Navbar />
            <main className="max-w-md mx-auto px-6 py-20">
                <div className="bg-white border border-outline-variant/30 rounded-lg p-8 ambient-shadow text-center">
                    {state === "verifying" && (
                        <>
                            <div className="w-10 h-10 border-2 border-outline-variant/30 border-t-secondary rounded-full animate-spin mx-auto mb-5" />
                            <h1 className="font-display text-2xl text-primary mb-2">
                                Verifying your email
                            </h1>
                            <p className="text-sm text-black/55">This will only take a moment.</p>
                        </>
                    )}

                    {state === "success" && (
                        <>
                            <CheckCircle2 className="text-secondary mx-auto mb-4" size={38} />
                            <h1 className="font-display text-2xl text-primary mb-2">
                                Email verified
                            </h1>
                            <p className="text-sm text-black/55 leading-relaxed mb-6">
                                {message}
                            </p>
                            <Link
                                to={getToken() ? "/dashboard" : "/"}
                                className="inline-block bg-primary hover:bg-secondary text-white px-6 py-3 text-xs font-medium tracking-widest uppercase transition-colors"
                            >
                                {getToken() ? "Go to my bookings" : "Back to home"}
                            </Link>
                        </>
                    )}

                    {state === "error" && (
                        <>
                            <XCircle className="text-error mx-auto mb-4" size={38} />
                            <h1 className="font-display text-2xl text-primary mb-2">
                                Link not valid
                            </h1>
                            <p className="text-sm text-black/55 leading-relaxed mb-6">
                                {message}
                            </p>
                            <Link
                                to="/"
                                className="inline-block bg-primary hover:bg-secondary text-white px-6 py-3 text-xs font-medium tracking-widest uppercase transition-colors"
                            >
                                Back to home
                            </Link>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}
