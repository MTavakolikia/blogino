"use client";

import { useEffect } from "react";
import { AlertTriangle, CloudOff } from "lucide-react";

import {
    ErrorBrowseAction,
    ErrorHomeAction,
    ErrorPageShell,
    RetryAction,
} from "@/components/errors/ErrorPageShell";
import { isServiceUnavailable } from "@/lib/error-codes";

export default function RootError({
    error,
    retry,
}: {
    error: Error & { digest?: string };
    retry: () => void;
}) {
    useEffect(() => {
        // The server keeps the full stack trace; the browser only logs the
        // digested error so the two can be matched in the logs.
        console.error(error);
    }, [error]);

    // A database outage is a 503, not a bug — say so instead of blaming the
    // page. The server has already logged the driver error.
    if (isServiceUnavailable(error)) {
        return (
            <ErrorPageShell
                code="503"
                eyebrow="Temporarily unavailable"
                title="The archive is briefly offline"
                description="We can’t reach the article database right now, so this page can’t be rendered. Nothing has been lost — try again in a moment."
                icon={CloudOff}
                actions={
                    <>
                        <RetryAction onRetry={retry} />
                        <ErrorHomeAction primary={false} />
                    </>
                }
            />
        );
    }

    return (
        <ErrorPageShell
            code="500"
            eyebrow="Something went wrong"
            title="We couldn’t render this page"
            description="An unexpected error stopped this page from loading. It has been logged with a reference so it can be traced."
            icon={AlertTriangle}
            reference={error.digest}
            actions={
                <>
                    <RetryAction onRetry={retry} />
                    <ErrorHomeAction primary={false} />
                    <ErrorBrowseAction />
                </>
            }
        />
    );
}
