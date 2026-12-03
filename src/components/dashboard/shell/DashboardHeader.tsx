"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import axios from "axios";
import { Bell } from "lucide-react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ThemeToggler } from "@/components/root/navbar/ThemeToggler";
import { breadcrumbsFor } from "@/components/dashboard/shell/nav-config";

export default function DashboardHeader() {
    const pathname = usePathname();
    // Breadcrumbs come from the same information architecture as the sidebar.
    const crumbs = React.useMemo(() => breadcrumbsFor(pathname), [pathname]);

    const [unread, setUnread] = React.useState(0);
    React.useEffect(() => {
        axios
            .get("/api/notifications")
            .then(({ data }) => setUnread(data.unreadCount ?? 0))
            .catch(() => setUnread(0));
    }, [pathname]);

    return (
        <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-border/60 bg-background/85 px-4 backdrop-blur transition-[width,height] group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mx-2 h-4" />
            <Breadcrumb className="min-w-0">
                <BreadcrumbList>
                    {crumbs.map((crumb, index) => (
                        <React.Fragment key={crumb.href}>
                            {index > 0 && <BreadcrumbSeparator />}
                            <BreadcrumbItem>
                                {index === crumbs.length - 1 ? (
                                    <BreadcrumbPage className="capitalize">
                                        {crumb.label}
                                    </BreadcrumbPage>
                                ) : (
                                    <BreadcrumbLink asChild>
                                        <Link href={crumb.href}>{crumb.label}</Link>
                                    </BreadcrumbLink>
                                )}
                            </BreadcrumbItem>
                        </React.Fragment>
                    ))}
                </BreadcrumbList>
            </Breadcrumb>

            <div className="ml-auto flex items-center gap-2">
                <Link
                    href="/dashboard/notifications"
                    className="relative inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
                >
                    <Bell className="h-4 w-4" />
                    {unread > 0 && (
                        <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">
                            {unread > 9 ? "9+" : unread}
                        </span>
                    )}
                </Link>
                <ThemeToggler />
            </div>
        </header>
    );
}
