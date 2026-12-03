"use client";

import { useEffect } from "react";
import { AlertTriangle, CloudOff, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ErrorPageShell } from "@/components/errors/ErrorPageShell";
import { isServiceUnavailable } from "@/lib/error-codes";
import "@/styles/globals.css";

/**
 * Root-level error boundary. Like the built-in 500 page it renders its own
 * document, so the light theme class is applied directly here (the docs note
 * that global-error does not inherit the app's theme).
 */
export default function GlobalError({
    error,
    retry,
}: {
    error: Error & { digest?: string };
    retry: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    const unavailable = isServiceUnavailable(error);

    return (
        <html lang="en" className="light">
            <body className="bg-background text-foreground antialiased">
                <ErrorPageShell
                    code={unavailable ? "503" : "500"}
                    eyebrow={unavailable ? "Temporarily unavailable" : "Something went wrong"}
                    title={
                        unavailable
                            ? "Blogino is briefly offline"
                            : "Blogino couldn’t load"
                    }
                    description={
                        unavailable
                            ? "We can’t reach the database that holds the articles. Nothing has been lost — try again in a moment."
                            : "An unexpected error stopped the application from loading. It has been logged so it can be traced."
                    }
                    icon={unavailable ? CloudOff : AlertTriangle}
                    reference={error.digest}
                    actions={
                        <Button size="lg" onClick={() => retry()}>
                            <RefreshCw className="h-4 w-4" />
                            Try again
                        </Button>
                    }
                />
            </body>
        </html>
    );
}
