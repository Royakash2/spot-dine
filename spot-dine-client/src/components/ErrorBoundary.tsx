import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
    children: ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error("[ui] unhandled render error", error, info.componentStack);
    }

    render(): ReactNode {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <main className="flex min-h-screen items-center justify-center bg-surface px-6 py-16 text-center">
                <div className="max-w-md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-secondary">
                        Something went wrong
                    </p>
                    <h1 className="mt-4 font-display text-3xl text-primary">A momentary interruption</h1>
                    <p className="mt-4 text-sm leading-relaxed text-black/55">
                        We could not finish loading this page. Reloading usually fixes it.
                    </p>
                    <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="cursor-pointer bg-primary px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.18em] text-white transition-colors hover:bg-primary-container hover:text-secondary"
                        >
                            Reload page
                        </button>
                        <a
                            href="/"
                            className="border border-primary/15 px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.18em] text-primary transition-colors hover:border-primary/40"
                        >
                            Back to home
                        </a>
                    </div>
                </div>
            </main>
        );
    }
}
