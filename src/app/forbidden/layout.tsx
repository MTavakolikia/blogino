import type { Metadata } from "next";

import { ErrorDocument } from "@/components/errors/ErrorDocument";

export const metadata: Metadata = {
    title: "Access denied",
    description: "Your account doesn’t have permission to view this page.",
};

export default function ForbiddenLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <ErrorDocument>{children}</ErrorDocument>;
}
