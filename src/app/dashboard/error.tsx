"use client";

import { useEffect } from "react";
import { AlertTriangle, CloudOff } from "lucide-react";

import {
    ErrorDashboardAction,
    ErrorPageShell,
    RetryAction,
} from "@/components/errors/ErrorPageShell";
import { isServiceUnavailable } from "@/lib/error-codes";

export default function DashboardError({
    error,
    retry,
}: {
    error: Error & { digest?: string };
    retry: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    if (isServiceUnavailable(error)) {
        return (
            <ErrorPageShell
                code="503"
                eyebrow="Temporarily unavailable"
                title="We can’t reach the database"
                description="Dashboard data loads live from PostgreSQL, which isn’t responding right now. Your content is safe — retry once the connection recovers."
                icon={CloudOff}
                framed={false}
                actions={
                    <>
                        <RetryAction onRetry={retry} />
                        <ErrorDashboardAction label="Back to overview" />
                    </>
                }
            />
        );
    }

    return (
        <ErrorPageShell
            code="500"
            eyebrow="Something went wrong"
            title="This dashboard page failed to load"
            description="An unexpected error stopped this view from rendering. It has been logged with a reference so it can be traced."
            icon={AlertTriangle}
            reference={error.digest}
            framed={false}
            actions={
                <>
                    <RetryAction onRetry={retry} />
                    <ErrorDashboardAction label="Back to overview" />
                </>
            }
        />
    );
}
