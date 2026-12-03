import { ShieldX } from "lucide-react";

import {
    ErrorBackAction,
    ErrorDashboardAction,
    ErrorPageShell,
} from "@/components/errors/ErrorPageShell";

export default async function ForbiddenPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string }>;
}) {
    const { from } = await searchParams;

    return (
        <ErrorPageShell
            code="403"
            eyebrow="Access denied"
            title="This area is for editors and authors"
            description={
                from
                    ? `Your account doesn’t have permission to open ${from}. Roles are managed by an administrator — if you need access, ask them to review it.`
                    : "Your account doesn’t have permission to open this page. Roles are managed by an administrator — if you need access, ask them to review it."
            }
            icon={ShieldX}
            actions={
                <>
                    <ErrorDashboardAction />
                    <ErrorBackAction />
                </>
            }
            footnote={
                <p>
                    Reading an article doesn’t need any special role —{" "}
                    <a
                        href="/post"
                        className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    >
                        the archive is open to everyone
                    </a>
                    .
                </p>
            }
        />
    );
}
