import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
    title: "Forgot password",
    description: "Request a password reset link for your Blogino account.",
};

export default function ForgotPasswordPage() {
    return (
        <AuthShell
            eyebrow="Account access"
            title="Reset your password"
            description="Enter the email you signed up with and we’ll prepare a link to set a new password."
            footer={
                <p>
                    Remembered it?{" "}
                    <Link
                        href="/login"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Back to sign in
                    </Link>
                </p>
            }
        >
            <ForgotPasswordForm />
        </AuthShell>
    );
}
