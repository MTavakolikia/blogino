"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { loginSchema, type LoginFormData } from "@/lib/validators/auth";
import { messageFromResponse } from "@/lib/auth-errors";
import { Field, FormAlert, PasswordInput, SubmitButton, TextInput } from "./fields";
import useUserStore from "@/store/userStore";

export function LoginForm({ next }: { next: string }) {
    const router = useRouter();
    const { setUser } = useUserStore();
    const [formError, setFormError] = useState<string | null>(null);
    const [remember, setRemember] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
        defaultValues: { email: "", password: "" },
    });

    const onSubmit = async (data: LoginFormData) => {
        setFormError(null);
        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...data, remember }),
            });

            const body = await response.json().catch(() => null);

            if (!response.ok) {
                setFormError(messageFromResponse(response.status, body));
                return;
            }

            setUser(body);
            toast.success("Signed in. Welcome back.");
            router.replace(next);
            router.refresh();
        } catch {
            setFormError(messageFromResponse(0, null));
        }
    };

    return (
        <form
            noValidate
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
        >
            {formError && <FormAlert>{formError}</FormAlert>}

            <Field id="email" label="Email" error={errors.email?.message}>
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

            <Field
                id="password"
                label="Password"
                error={errors.password?.message}
                action={
                    <Link
                        href="/forget-password"
                        className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                        Forgot password?
                    </Link>
                }
            >
                <PasswordInput
                    id="password"
                    placeholder="Your password"
                    autoComplete="current-password"
                    error={Boolean(errors.password)}
                    {...register("password")}
                />
            </Field>

            <div className="flex items-center justify-between gap-3 pt-0.5">
                <label
                    htmlFor="remember"
                    className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground"
                >
                    <input
                        id="remember"
                        name="remember"
                        type="checkbox"
                        checked={remember}
                        onChange={(event) => setRemember(event.target.checked)}
                        className="h-3.5 w-3.5 rounded-sm border-input accent-primary"
                    />
                    Keep me signed in for 30 days
                </label>
            </div>

            <SubmitButton loading={isSubmitting} loadingLabel="Signing in…" className="mt-1">
                Sign in
            </SubmitButton>
        </form>
    );
}
