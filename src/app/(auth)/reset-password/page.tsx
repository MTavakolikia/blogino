import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { FormAlert } from "@/components/auth/fields";

export const metadata: Metadata = {
    title: "Set a new password",
    description: "Choose a new password for your Blogino account.",
};

export default async function ResetPasswordPage({
    searchParams,
}: {
    searchParams: Promise<{ token?: string }>;
}) {
    const { token } = await searchParams;
    const validToken = typeof token === "string" && token.length >= 10;

    if (!validToken) {
        return (
            <AuthShell
                eyebrow="Account access"
                title="This link isn’t valid"
                description="Password reset links are single-use and expire after one hour. Request a new one to continue."
                footer={
                    <p>
                        <Link
                            href="/login"
                            className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                        >
                            Back to sign in
                        </Link>
                    </p>
                }
            >
                <div className="space-y-4">
                    <FormAlert>
                        The reset link is missing its token — it may have been
                        truncated when copied.
                    </FormAlert>
                    <Link
                        href="/forget-password"
                        className="inline-block text-sm font-medium text-primary underline underline-offset-4"
                    >
                        Request a new reset link
                    </Link>
                </div>
            </AuthShell>
        );
    }

    return (
        <AuthShell
            eyebrow="Account access"
            title="Choose a new password"
            description="Pick something you haven’t used before. You’ll be signed out of other sessions on this device."
            footer={
                <p>
                    Changed your mind?{" "}
                    <Link
                        href="/login"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Back to sign in
                    </Link>
                </p>
            }
        >
            <ResetPasswordForm token={token} />
        </AuthShell>
    );
}
