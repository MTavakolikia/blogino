"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Confetti,
    type ConfettiRef,
} from "@/components/magicui/confetti";
import { cn } from "@/lib/utils";

type Status = "idle" | "pending" | "done" | "error";

/**
 * Newsletter signup with a confetti moment on success.
 * Talks to /api/newsletter, which is idempotent per email.
 */
export default function NewsletterSignup({
    className,
}: {
    className?: string;
}) {
    const [email, setEmail] = useState("");
    const [status, setStatus] = useState<Status>("idle");
    const confettiRef = useRef<ConfettiRef>(null);

    const subscribe = async () => {
        if (status === "pending" || status === "done") return;
        setStatus("pending");
        try {
            const { data } = await axios.post("/api/newsletter", { email });
            setStatus("done");
            toast.success(data.message ?? "Subscribed");
            confettiRef.current?.fire({
                particleCount: 90,
                spread: 60,
                origin: { y: 0.9 },
                scalar: 0.9,
            });
        } catch (error) {
            setStatus("error");
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Subscription failed");
            } else {
                toast.error("Subscription failed — please try again.");
            }
        }
    };

    return (
        <Confetti
            ref={confettiRef}
            manualstart
            className="pointer-events-none fixed inset-0 z-50 h-full w-full"
        >
            <div
                className={cn(
                    "rounded-2xl border border-border/70 bg-card p-5 shadow-sm",
                    className,
                )}
            >
                <Label
                    htmlFor="newsletter-email"
                    className="text-sm font-semibold text-foreground"
                >
                    The weekly dispatch
                </Label>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    One email when the next post ships. No noise, unsubscribe
                    any time.
                </p>

                {status === "done" ? (
                    <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm font-medium text-primary">
                        <Check className="h-4 w-4" />
                        You're on the list.
                    </div>
                ) : (
                    <form
                        className="mt-4 space-y-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void subscribe();
                        }}
                    >
                        <div className="flex gap-2">
                            <Input
                                id="newsletter-email"
                                type="email"
                                required
                                placeholder="you@example.com"
                                value={email}
                                onChange={(event) =>
                                    setEmail(event.target.value)
                                }
                                disabled={status === "pending"}
                                className="h-9 flex-1"
                            />
                            <button
                                type="submit"
                                disabled={status === "pending"}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                            >
                                {status === "pending" ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : null}
                                Join
                            </button>
                        </div>
                        {status === "error" && (
                            <p className="text-xs text-destructive">
                                Couldn't subscribe — check the address and try
                                again.
                            </p>
                        )}
                    </form>
                )}
            </div>
        </Confetti>
    );
}
