import { cn } from "@/lib/utils";

/**
 * Layout width wrapper. The whole site shares three measures:
 *  - "wide"    — page shells, grids (max-w-7xl)
 *  - "reading" — article body column (max-w-[720px])
 *  - "narrow"  — forms and focused content (max-w-2xl)
 */
export default function Container({
    size = "wide",
    className,
    children,
}: {
    size?: "wide" | "reading" | "narrow";
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div
            className={cn(
                "mx-auto w-full px-4 md:px-6",
                size === "wide" && "max-w-7xl",
                size === "reading" && "max-w-[720px]",
                size === "narrow" && "max-w-2xl",
                className,
            )}
        >
            {children}
        </div>
    );
}
