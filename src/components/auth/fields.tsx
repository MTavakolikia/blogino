"use client";

import * as React from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Shared authentication form primitives.
 *
 * All of them are accessible by construction: labels are tied to inputs with
 * `htmlFor`/`id`, help and error text are wired through `aria-describedby`,
 * invalid fields carry `aria-invalid`, and the server-error region is a live
 * alert so screen readers announce it.
 */

export function Field({
    id,
    label,
    error,
    hint,
    action,
    children,
    className,
}: {
    id: string;
    label: string;
    error?: string;
    hint?: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn("grid gap-1.5", className)}>
            <div className="flex items-baseline justify-between gap-3">
                <Label htmlFor={id} className="text-[0.8125rem] font-medium">
                    {label}
                </Label>
                {action}
            </div>
            {children}
            {hint && !error && (
                <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}

export function PasswordInput({
    id,
    error,
    hint,
    autoComplete = "current-password",
    ...props
}: React.ComponentProps<"input"> & {
    id: string;
    error?: boolean;
    hint?: boolean;
}) {
    const [visible, setVisible] = React.useState(false);

    return (
        <div className="relative">
            <Input
                id={id}
                type={visible ? "text" : "password"}
                autoComplete={autoComplete}
                aria-invalid={error || undefined}
                aria-describedby={
                    error ? `${id}-error` : hint ? `${id}-hint` : undefined
                }
                className={cn("h-10 bg-card pr-11", error && "border-destructive/70")}
                {...props}
            />
            <button
                type="button"
                onClick={() => setVisible((value) => !value)}
                aria-label={visible ? "Hide password" : "Show password"}
                aria-pressed={visible}
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:bg-muted"
            >
                {visible ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                )}
            </button>
        </div>
    );
}

export function TextInput({
    id,
    error,
    hint,
    className,
    ...props
}: React.ComponentProps<"input"> & {
    id: string;
    error?: boolean;
    hint?: boolean;
}) {
    return (
        <Input
            id={id}
            aria-invalid={error || undefined}
            aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
            className={cn(
                "h-10 bg-card",
                error && "border-destructive/70",
                className,
            )}
            {...props}
        />
    );
}

export function FormAlert({
    children,
    tone = "error",
}: {
    children: React.ReactNode;
    tone?: "error" | "success" | "info";
}) {
    return (
        <div
            role="alert"
            aria-live="polite"
            className={cn(
                "rounded-sm border px-3.5 py-2.5 text-sm leading-relaxed",
                tone === "error" &&
                    "border-destructive/30 bg-destructive/[0.06] text-destructive",
                tone === "success" &&
                    "border-success/30 bg-success/[0.07] text-success",
                tone === "info" && "border-border bg-muted/50 text-muted-foreground",
            )}
        >
            {children}
        </div>
    );
}

export function SubmitButton({
    loading,
    loadingLabel,
    children,
    className,
    ...props
}: React.ComponentProps<typeof Button> & {
    loading?: boolean;
    loadingLabel: string;
}) {
    return (
        <Button
            type="submit"
            size="lg"
            disabled={loading}
            aria-busy={loading || undefined}
            className={cn("h-10 w-full", className)}
            {...props}
        >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {loading ? loadingLabel : children}
        </Button>
    );
}

export function PasswordRequirements({ value }: { value: string }) {
    const checks = [
        { label: "At least 8 characters", ok: value.length >= 8 },
        { label: "One letter and one number", ok: /[a-zA-Z]/.test(value) && /\d/.test(value) },
    ];

    return (
        <ul className="mt-2 space-y-1" aria-label="Password requirements">
            {checks.map((check) => (
                <li
                    key={check.label}
                    className={cn(
                        "flex items-center gap-1.5 text-xs transition-colors",
                        check.ok ? "text-success" : "text-muted-foreground",
                    )}
                >
                    <span
                        aria-hidden
                        className={cn(
                            "inline-block h-1 w-1 rounded-full",
                            check.ok ? "bg-success" : "bg-muted-foreground/50",
                        )}
                    />
                    {check.label}
                    <span className="sr-only">{check.ok ? "met" : "not met yet"}</span>
                </li>
            ))}
        </ul>
    );
}
