import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/login-form";
import { safeInternalPath } from "@/lib/safe-redirect";

export const metadata: Metadata = {
    title: "Sign in",
    description: "Sign in to your Blogino account to write, publish and read.",
};

export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ next?: string; reason?: string }>;
}) {
    const params = await searchParams;
    const next = safeInternalPath(params.next);

    return (
        <AuthShell
            eyebrow="Welcome back"
            title="Sign in to Blogino"
            description="Pick up where you left off — your drafts, reading list and conversations are waiting."
            footer={
                <p>
                    New to Blogino?{" "}
                    <Link
                        href="/register"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Create an account
                    </Link>
                </p>
            }
        >
            {params.reason === "session" && (
                <p className="mb-4 rounded-sm border border-border bg-muted/50 px-3.5 py-2.5 text-sm text-muted-foreground">
                    Your session ended. Sign in again to continue.
                </p>
            )}
            <LoginForm next={next} />
        </AuthShell>
    );
}
