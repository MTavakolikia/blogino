import Link from "next/link";
import { LockKeyhole } from "lucide-react";

import {
    ErrorHomeAction,
    ErrorPageShell,
    ErrorSignInAction,
} from "@/components/errors/ErrorPageShell";

export default async function UnauthorizedPage({
    searchParams,
}: {
    searchParams: Promise<{ next?: string; reason?: string }>;
}) {
    const { next, reason } = await searchParams;
    const expired = reason === "expired" || reason === "session";

    return (
        <ErrorPageShell
            code="401"
            eyebrow={expired ? "Session expired" : "Sign in required"}
            title={expired ? "Your session has ended" : "Sign in to keep going"}
            description={
                expired
                    ? "For your security we sign you out after a period of inactivity. Sign in again and we'll take you straight back to where you were."
                    : "This page needs a Blogino account. Sign in and we'll return you to exactly where you were heading."
            }
            icon={LockKeyhole}
            actions={
                <>
                    <ErrorSignInAction next={next} />
                    <ErrorHomeAction primary={false} />
                </>
            }
            footnote={
                <p>
                    Don’t have an account?{" "}
                    <Link
                        href="/register"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Create one in a minute
                    </Link>
                    .
                </p>
            }
        />
    );
}
