"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { resetPasswordSchema, type ResetPasswordFormData } from "@/lib/validators/auth";
import { messageFromResponse } from "@/lib/auth-errors";
import {
    Field,
    FormAlert,
    PasswordInput,
    PasswordRequirements,
    SubmitButton,
} from "./fields";

export function ResetPasswordForm({ token }: { token: string }) {
    const router = useRouter();
    const [formError, setFormError] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    const {
        register,
        handleSubmit,
        watch,
        formState: { errors, isSubmitting },
    } = useForm<ResetPasswordFormData>({
        resolver: zodResolver(resetPasswordSchema),
        defaultValues: { password: "", confirmPassword: "" },
    });

    const password = watch("password");

    const onSubmit = async (data: ResetPasswordFormData) => {
        setFormError(null);
        try {
            const response = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, password: data.password }),
            });

            const body = await response.json().catch(() => null);

            if (!response.ok) {
                setFormError(messageFromResponse(response.status, body));
                return;
            }

            setDone(true);
            toast.success("Password updated. You can sign in now.");
            router.push("/login");
        } catch {
            setFormError(messageFromResponse(0, null));
        }
    };

    if (done) {
        return (
            <div className="space-y-4">
                <FormAlert tone="success">
                    Your password has been updated. You can now sign in with the
                    new password.
                </FormAlert>
                <Link
                    href="/login"
                    className="inline-block text-sm font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                >
                    Go to sign in
                </Link>
            </div>
        );
    }

    return (
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {formError && <FormAlert>{formError}</FormAlert>}

            <Field id="password" label="New password" error={errors.password?.message}>
                <PasswordInput
                    id="password"
                    autoComplete="new-password"
                    autoFocus
                    placeholder="New password"
                    error={Boolean(errors.password)}
                    {...register("password")}
                />
                <PasswordRequirements value={password ?? ""} />
            </Field>

            <Field
                id="confirmPassword"
                label="Confirm new password"
                error={errors.confirmPassword?.message}
            >
                <PasswordInput
                    id="confirmPassword"
                    autoComplete="new-password"
                    placeholder="Repeat the new password"
                    error={Boolean(errors.confirmPassword)}
                    {...register("confirmPassword")}
                />
            </Field>

            <SubmitButton loading={isSubmitting} loadingLabel="Updating…">
                Update password
            </SubmitButton>
        </form>
    );
}
