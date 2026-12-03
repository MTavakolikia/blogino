"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { registerSchema, type RegisterFormData } from "@/lib/validators/auth";
import { messageFromResponse } from "@/lib/auth-errors";
import {
    Field,
    FormAlert,
    PasswordInput,
    PasswordRequirements,
    SubmitButton,
    TextInput,
} from "./fields";

export function RegisterForm() {
    const router = useRouter();
    const [formError, setFormError] = useState<string | null>(null);

    const {
        register,
        handleSubmit,
        watch,
        formState: { errors, isSubmitting },
    } = useForm<RegisterFormData>({
        resolver: zodResolver(registerSchema),
        defaultValues: {
            firstName: "",
            lastName: "",
            email: "",
            password: "",
            confirmPassword: "",
            acceptTerms: false,
        },
    });

    const password = watch("password");

    const onSubmit = async (data: RegisterFormData) => {
        setFormError(null);
        try {
            const response = await fetch("/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    firstName: data.firstName,
                    lastName: data.lastName,
                    email: data.email,
                    password: data.password,
                }),
            });

            const body = await response.json().catch(() => null);

            if (!response.ok) {
                setFormError(messageFromResponse(response.status, body));
                return;
            }

            toast.success("Account created — sign in to start reading and writing.");
            router.push("/login");
        } catch {
            setFormError(messageFromResponse(0, null));
        }
    };

    return (
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {formError && <FormAlert>{formError}</FormAlert>}

            <div className="grid gap-4 sm:grid-cols-2">
                <Field id="firstName" label="First name" error={errors.firstName?.message}>
                    <TextInput
                        id="firstName"
                        autoComplete="given-name"
                        placeholder="Ada"
                        error={Boolean(errors.firstName)}
                        {...register("firstName")}
                    />
                </Field>
                <Field id="lastName" label="Last name" error={errors.lastName?.message}>
                    <TextInput
                        id="lastName"
                        autoComplete="family-name"
                        placeholder="Lovelace"
                        error={Boolean(errors.lastName)}
                        {...register("lastName")}
                    />
                </Field>
            </div>

            <Field
                id="email"
                label="Email"
                error={errors.email?.message}
                hint="We’ll never show this publicly."
            >
                <TextInput
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    error={Boolean(errors.email)}
                    {...register("email")}
                />
            </Field>

            <Field id="password" label="Password" error={errors.password?.message}>
                <PasswordInput
                    id="password"
                    autoComplete="new-password"
                    placeholder="Create a password"
                    error={Boolean(errors.password)}
                    {...register("password")}
                />
                <PasswordRequirements value={password ?? ""} />
            </Field>

            <Field
                id="confirmPassword"
                label="Confirm password"
                error={errors.confirmPassword?.message}
            >
                <PasswordInput
                    id="confirmPassword"
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    error={Boolean(errors.confirmPassword)}
                    {...register("confirmPassword")}
                />
            </Field>

            <div className="grid gap-1.5 pt-1">
                <label
                    htmlFor="acceptTerms"
                    className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
                >
                    <input
                        id="acceptTerms"
                        type="checkbox"
                        aria-invalid={Boolean(errors.acceptTerms) || undefined}
                        aria-describedby={
                            errors.acceptTerms ? "acceptTerms-error" : undefined
                        }
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-sm border-input accent-primary"
                        {...register("acceptTerms")}
                    />
                    <span>
                        I agree to the{" "}
                        <Link
                            href="/terms"
                            className="font-medium text-foreground underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                        >
                            Terms of Use
                        </Link>{" "}
                        and{" "}
                        <Link
                            href="/privacy"
                            className="font-medium text-foreground underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                        >
                            Privacy Policy
                        </Link>
                        .
                    </span>
                </label>
                {errors.acceptTerms && (
                    <p id="acceptTerms-error" role="alert" className="text-xs font-medium text-destructive">
                        {errors.acceptTerms.message}
                    </p>
                )}
            </div>

            <SubmitButton loading={isSubmitting} loadingLabel="Creating account…" className="mt-1">
                Create account
            </SubmitButton>
        </form>
    );
}
