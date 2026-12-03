import {
    ErrorBrowseAction,
    ErrorHomeAction,
    ErrorPageShell,
    ErrorSuggestions,
} from "@/components/errors/ErrorPageShell";

export default function NotFound() {
    return (
        <ErrorPageShell
            code="404"
            eyebrow="Page not found"
            title="This page isn’t in the issue"
            description="The link may be mistyped, or the article may have been unpublished or moved. Nothing is broken on your side."
            actions={
                <>
                    <ErrorHomeAction />
                    <ErrorBrowseAction />
                </>
            }
            footnote={<ErrorSuggestions />}
        />
    );
}
