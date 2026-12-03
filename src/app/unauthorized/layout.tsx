import type { Metadata } from "next";

import { ErrorDocument } from "@/components/errors/ErrorDocument";

export const metadata: Metadata = {
    title: "Sign in required",
    description: "Sign in to continue to this part of Blogino.",
};

export default function UnauthorizedLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <ErrorDocument>{children}</ErrorDocument>;
}
