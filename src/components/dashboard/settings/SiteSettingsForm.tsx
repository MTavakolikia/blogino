"use client";

import axios from "axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { SiteSettings } from "@/lib/settings";

const schema = z.object({
    siteName: z.string().trim().min(2, "Use at least 2 characters.").max(60),
    siteTagline: z.string().trim().max(120),
    seoDescription: z.string().trim().max(300),
    articlesPerPage: z.number().int().min(1).max(60),
    commentsRequireApproval: z.boolean(),
    registrationOpen: z.boolean(),
    defaultTheme: z.enum(["light", "dark"]),
});

type Values = z.infer<typeof schema>;

function Group({
    title,
    description,
    children,
}: {
    title: string;
    description: string;
    children: React.ReactNode;
}) {
    return (
        <section className="border-t border-border py-6 first:border-t-0 first:pt-0">
            <h2 className="font-serif text-xl font-medium tracking-tight">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div>
        </section>
    );
}

function Field({
    label,
    hint,
    error,
    children,
}: {
    label: string;
    hint?: string;
    error?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-2">
            <Label>{label}</Label>
            {children}
            {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
            {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
    );
}

export default function SiteSettingsForm({ initial }: { initial: SiteSettings }) {
    const form = useForm<Values>({
        resolver: zodResolver(schema),
        defaultValues: initial,
    });
    const { register, handleSubmit, formState } = form;

    const submit = handleSubmit(async (values) => {
        try {
            await axios.patch("/api/settings", values);
            toast.success("Site settings saved");
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? error.response?.data?.error
                : undefined;
            toast.error(message ?? "We couldn’t save those settings.");
        }
    });

    return (
        <form onSubmit={submit} className="max-w-3xl border border-border bg-card px-6 py-6">
            <Group title="General" description="The publication's name and short description.">
                <Field label="Site name" error={formState.errors.siteName?.message}>
                    <Input {...register("siteName")} />
                </Field>
                <Field label="Tagline" error={formState.errors.siteTagline?.message}>
                    <Input {...register("siteTagline")} />
                </Field>
            </Group>

            <Group title="SEO defaults" description="Used when an article has no custom metadata.">
                <div className="sm:col-span-2">
                    <Field
                        label="Default description"
                        hint="Shown in search results and social previews."
                        error={formState.errors.seoDescription?.message}
                    >
                        <Textarea rows={3} {...register("seoDescription")} />
                    </Field>
                </div>
            </Group>

            <Group title="Content" description="How the archive behaves.">
                <Field
                    label="Articles per page"
                    hint="Between 1 and 60."
                    error={formState.errors.articlesPerPage?.message}
                >
                    <Input
                        type="number"
                        min={1}
                        max={60}
                        {...register("articlesPerPage", { valueAsNumber: true })}
                    />
                </Field>
                <Field label="Default theme" error={formState.errors.defaultTheme?.message}>
                    <select
                        className="flex h-10 w-full border border-input bg-background px-3 text-sm"
                        {...register("defaultTheme")}
                    >
                        <option value="light">Light</option>
                        <option value="dark">Dark</option>
                    </select>
                </Field>
            </Group>

            <Group title="Community & access" description="Comment and registration defaults.">
                <label className="flex items-start gap-3 border border-border p-4">
                    <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-primary"
                        {...register("commentsRequireApproval")}
                    />
                    <span>
                        <span className="block text-sm font-medium">Require comment approval</span>
                        <span className="block text-xs text-muted-foreground">
                            New comments wait for an editor before appearing publicly.
                        </span>
                    </span>
                </label>
                <label className="flex items-start gap-3 border border-border p-4">
                    <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-primary"
                        {...register("registrationOpen")}
                    />
                    <span>
                        <span className="block text-sm font-medium">Open registration</span>
                        <span className="block text-xs text-muted-foreground">
                            Allow new readers to create an account.
                        </span>
                    </span>
                </label>
            </Group>

            <div className="flex justify-end border-t border-border pt-6">
                <Button type="submit" disabled={formState.isSubmitting} className="gap-2">
                    {formState.isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                        <Save className="h-4 w-4" />
                    )}
                    Save settings
                </Button>
            </div>
        </form>
    );
}
