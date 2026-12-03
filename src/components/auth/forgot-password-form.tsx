"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { forgotPasswordSchema, type ForgotPasswordFormData } from "@/lib/validators/auth";
import { messageFromResponse } from "@/lib/auth-errors";
import { Field, FormAlert, SubmitButton, TextInput } from "./fields";

export function ForgotPasswordForm() {
    const [formError, setFormError] = useState<string | null>(null);
    const [sent, setSent] = useState<{ message: string; devResetUrl?: string } | null>(
        null,
    );

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<ForgotPasswordFormData>({
        resolver: zodResolver(forgotPasswordSchema),
        defaultValues: { email: "" },
    });

    const onSubmit = async (data: ForgotPasswordFormData) => {
        setFormError(null);
        try {
            const response = await fetch("/api/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            });

            const body = await response.json().catch(() => null);

            if (!response.ok) {
                setFormError(messageFromResponse(response.status, body));
                return;
            }

            setSent(body);
        } catch {
            setFormError(messageFromResponse(0, null));
        }
    };

    if (sent) {
        return (
            <div className="space-y-4">
                <FormAlert tone="success">
                    {sent.message} The link expires in one hour.
                </FormAlert>

                {sent.devResetUrl && (
                    <div className="rounded-sm border border-border bg-muted/40 px-3.5 py-3 text-sm">
                        <p className="font-medium text-foreground">
                            No email provider is configured
                        </p>
                        <p className="mt-1 text-muted-foreground">
                            This environment prints the reset link to the server
                            log instead. You can continue here:
                        </p>
                        <Link
                            href={sent.devResetUrl}
                            className="mt-2 inline-block break-all font-medium text-primary underline underline-offset-4"
                        >
                            Continue to reset password
                        </Link>
                    </div>
                )}

                <p className="text-sm text-muted-foreground">
                    Didn’t get anything?{" "}
                    <button
                        type="button"
                        onClick={() => setSent(null)}
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Try another email
                    </button>
                </p>
            </div>
        );
    }

    return (
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {formError && <FormAlert>{formError}</FormAlert>}

            <Field
                id="email"
                label="Email"
                error={errors.email?.message}
                hint="Use the address you signed up with."
            >
                <TextInput
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoFocus
                    placeholder="you@example.com"
                    error={Boolean(errors.email)}
                    {...register("email")}
                />
            </Field>

            <SubmitButton loading={isSubmitting} loadingLabel="Preparing link…">
                Send reset link
            </SubmitButton>
        </form>
    );
}
