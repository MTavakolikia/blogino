import { AuthShell } from "@/components/auth/AuthShell";

export default function AuthLoading() {
    return (
        <AuthShell
            eyebrow="One moment"
            title="Preparing your account"
            description="Loading the secure sign-in form…"
        >
            <div className="space-y-4" aria-hidden>
                <div className="h-3 w-24 animate-pulse bg-muted" />
                <div className="h-11 w-full animate-pulse border border-border bg-muted/60" />
                <div className="h-3 w-20 animate-pulse bg-muted" />
                <div className="h-11 w-full animate-pulse border border-border bg-muted/60" />
                <div className="h-11 w-full animate-pulse bg-primary/20" />
            </div>
        </AuthShell>
    );
}
