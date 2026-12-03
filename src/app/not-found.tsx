import {
    ErrorBrowseAction,
    ErrorHomeAction,
    ErrorPageShell,
    ErrorSuggestions,
} from "@/components/errors/ErrorPageShell";
import { ErrorDocument } from "@/components/errors/ErrorDocument";

/** Last-resort 404 for paths outside the (root) route group. */
export default function GlobalNotFound() {
    return (
        <ErrorDocument>
            <ErrorPageShell
                code="404"
                eyebrow="Page not found"
                title="This page isn’t in the issue"
                description="The link may be mistyped, or the page may have moved. Nothing is broken on your side."
                actions={
                    <>
                        <ErrorHomeAction />
                        <ErrorBrowseAction />
                    </>
                }
                footnote={<ErrorSuggestions />}
            />
        </ErrorDocument>
    );
}
