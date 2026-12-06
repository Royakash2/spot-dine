import "./index.css";

import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "@/App.tsx";
import ErrorBoundary from "@/components/ErrorBoundary.tsx";
import { AppContextProvider } from "@/context/AppContext.tsx";

createRoot(document.getElementById("root")!).render(
    <ErrorBoundary>
        <BrowserRouter>
            <AppContextProvider>
                <App />
            </AppContextProvider>
        </BrowserRouter>
    </ErrorBoundary>,
);
