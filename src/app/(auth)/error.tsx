"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";

export default function AuthError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <AuthShell
            eyebrow="Sign-in interrupted"
            title="We couldn’t load this form"
            description="A temporary problem stopped the authentication page from opening. Your account is safe — please try again."
            footer={
                <>
                    Need help? <Link href="/contact-me" className="underline underline-offset-4">Contact us</Link>.
                </>
            }
        >
            <div className="flex flex-wrap gap-3">
                <Button onClick={reset} className="gap-2">
                    <AlertCircle className="h-4 w-4" aria-hidden />
                    Try again
                </Button>
                <Button asChild variant="outline">
                    <Link href="/login">Back to sign in</Link>
                </Button>
            </div>
            {error.digest && (
                <p className="mt-6 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground/70">
                    Reference {error.digest}
                </p>
            )}
        </AuthShell>
    );
}
