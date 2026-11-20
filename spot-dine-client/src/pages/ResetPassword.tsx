import { type FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, KeyRound } from "lucide-react";
import Navbar from "../components/Navbar.tsx";
import { useAppContext } from "../context/AppContext.tsx";
import { authApi } from "../lib/api.ts";

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token") ?? "";
    const navigate = useNavigate();
    const { setAuthModalOpen } = useAppContext();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [done, setDone] = useState(false);

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (loading) return;

        if (password.length < 6) {
            setError("Password must be at least 6 characters.");
            return;
        }

        if (password !== confirmPassword) {
            setError("The two passwords do not match.");
            return;
        }

        setError("");
        setLoading(true);

        try {
            await authApi.resetPassword(token, password);
            setDone(true);
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Could not reset your password. Please try again.",
            );
        } finally {
            setLoading(false);
        }
    };

    const goToSignIn = () => {
        navigate("/");
        setAuthModalOpen(true);
    };

    return (
        <div className="min-h-screen bg-[#F9F9F9]">
            <Navbar />
            <main className="max-w-md mx-auto px-6 py-20">
                <div className="bg-white border border-outline-variant/30 rounded-lg p-8 ambient-shadow">
                    {!token ? (
                        <>
                            <h1 className="font-display text-2xl text-primary mb-3">
                                Invalid reset link
                            </h1>
                            <p className="text-sm text-black/55 leading-relaxed mb-6">
                                This link is missing its token. Request a new password reset
                                email from the sign-in dialog.
                            </p>
                            <Link
                                to="/"
                                className="inline-block bg-primary hover:bg-secondary text-white px-5 py-3 text-xs font-medium tracking-widest uppercase transition-colors"
                            >
                                Back to home
                            </Link>
                        </>
                    ) : done ? (
                        <>
                            <CheckCircle2 className="text-secondary mb-4" size={34} />
                            <h1 className="font-display text-2xl text-primary mb-3">
                                Password updated
                            </h1>
                            <p className="text-sm text-black/55 leading-relaxed mb-6">
                                Your password has been reset. Sign in with your new password.
                            </p>
                            <button
                                onClick={goToSignIn}
                                className="w-full bg-primary hover:bg-secondary text-white py-3.5 px-4 text-xs font-medium tracking-widest uppercase transition-colors cursor-pointer"
                            >
                                Sign in
                            </button>
                        </>
                    ) : (
                        <>
                            <KeyRound className="text-secondary mb-4" size={30} />
                            <h1 className="font-display text-2xl text-primary mb-2">
                                Choose a new password
                            </h1>
                            <p className="text-sm text-black/55 leading-relaxed mb-6">
                                Use at least 6 characters. This link expires one hour after it
                                was requested.
                            </p>

                            <form onSubmit={handleSubmit} className="space-y-5">
                                <div className="space-y-1">
                                    <label className="block text-[10px] font-medium text-black/55 tracking-wider uppercase">
                                        New password
                                    </label>
                                    <input
                                        type="password"
                                        required
                                        minLength={6}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        className="w-full pb-2 pt-1 text-sm bg-transparent border-b border-outline-variant/60 focus:border-secondary focus:outline-none transition-colors"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[10px] font-medium text-black/55 tracking-wider uppercase">
                                        Confirm new password
                                    </label>
                                    <input
                                        type="password"
                                        required
                                        minLength={6}
                                        value={confirmPassword}
                                        onChange={(event) =>
                                            setConfirmPassword(event.target.value)
                                        }
                                        className="w-full pb-2 pt-1 text-sm bg-transparent border-b border-outline-variant/60 focus:border-secondary focus:outline-none transition-colors"
                                    />
                                </div>

                                {error && (
                                    <p className="text-xs text-error bg-error-container/30 px-3 py-2 rounded-sm">
                                        {error}
                                    </p>
                                )}

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full bg-primary hover:bg-secondary text-white py-3.5 px-4 text-xs font-medium tracking-widest uppercase transition-colors disabled:opacity-70 cursor-pointer"
                                >
                                    {loading ? "UPDATING..." : "UPDATE PASSWORD"}
                                </button>
                            </form>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}
