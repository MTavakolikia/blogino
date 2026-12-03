import Link from "next/link";

import {
    ErrorDashboardAction,
    ErrorPageShell,
} from "@/components/errors/ErrorPageShell";

/**
 * 404 inside the dashboard shell — the sidebar and header stay in place, so
 * the reader can move on without losing context.
 */
export default function DashboardNotFound() {
    return (
        <ErrorPageShell
            code="404"
            eyebrow="Not in the dashboard"
            title="We can’t find that page"
            description="This dashboard route doesn’t exist, or the item it pointed to has been deleted."
            framed={false}
            actions={<ErrorDashboardAction label="Back to overview" />}
            footnote={
                <p>
                    Looking for a specific article?{" "}
                    <Link
                        href="/dashboard/posts"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        Open the article list
                    </Link>
                    .
                </p>
            }
        />
    );
}
