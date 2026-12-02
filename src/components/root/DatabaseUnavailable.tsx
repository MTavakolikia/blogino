import { CloudOff } from "lucide-react";

/**
 * Inline fallback shown when a public page cannot reach the database. The
 * server has already logged the driver error; readers only get a calm notice.
 */
export default function DatabaseUnavailable({ compact = false }: { compact?: boolean }) {
    const showDevHint = process.env.NODE_ENV !== "production";

    return (
        <div
            role="alert"
            data-testid="database-unavailable"
            className={`border border-border bg-card ${compact ? "p-5" : "p-8"}`}
        >
            <div className="flex items-start gap-3">
                <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-primary/70" aria-hidden />
                <div>
                    <h3 className="font-serif text-lg font-medium text-foreground">
                        Articles are temporarily unavailable
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        We can’t reach the archive right now, so this section couldn’t
                        be loaded. Nothing has been lost — please try again in a moment.
                    </p>
                    {showDevHint && (
                        <p className="mt-2 text-xs text-muted-foreground/70">
                            Local development: start the bundled database with{" "}
                            <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                                npm run db
                            </code>
                            .
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
