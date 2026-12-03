import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
    title: "Create your account",
    description:
        "Create a Blogino account to follow writers, save articles and publish your own work.",
};

export default function RegisterPage() {
    return (
        <AuthShell
            eyebrow="Join the magazine"
            title="Create your account"
            description="One account to read, save, comment and — when you’re ready — publish your own articles."
            footer={
                <p>
                    Already have an account?{" "}
                    <Link
                        href="/login"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Sign in
                    </Link>
                </p>
            }
        >
            <RegisterForm />
        </AuthShell>
    );
}
