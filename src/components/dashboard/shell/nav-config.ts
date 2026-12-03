import {
    Bell,
    Bookmark,
    BookOpen,
    ClipboardCheck,
    FileText,
    Heart,
    Image as ImageIcon,
    LayoutDashboard,
    MessageSquare,
    PenLine,
    Settings,
    Tag,
    UserRound,
    Users,
} from "lucide-react";

export type DashboardRole = "ADMIN" | "AUTHOR" | "USER";

export interface NavItem {
    title: string;
    href: string;
    icon: typeof LayoutDashboard;
    roles: DashboardRole[];
    /** Short description used by the mobile sheet and tooltips. */
    description?: string;
    badge?: "review" | "notifications";
}

export interface NavGroup {
    label: string;
    items: NavItem[];
}

/**
 * The dashboard's information architecture, in one place so the sidebar, the
 * mobile drawer and the breadcrumb trail can never disagree.
 *
 * Visibility is declared per item (not per page) because the same route can be
 * meaningful to several roles: authors manage their own articles, admins
 * manage everyone's.
 */
const NAV: NavGroup[] = [
    {
        label: "Overview",
        items: [
            {
                title: "Dashboard",
                href: "/dashboard",
                icon: LayoutDashboard,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Your activity at a glance",
            },
        ],
    },
    {
        label: "Writing",
        items: [
            {
                title: "Articles",
                href: "/dashboard/posts",
                icon: FileText,
                roles: ["ADMIN", "AUTHOR"],
                description: "Everything you’ve written",
            },
            {
                title: "New article",
                href: "/dashboard/posts/create",
                icon: PenLine,
                roles: ["ADMIN", "AUTHOR"],
                description: "Open the editor",
            },
            {
                title: "Review queue",
                href: "/dashboard/review",
                icon: ClipboardCheck,
                roles: ["ADMIN"],
                description: "Drafts submitted for review",
                badge: "review",
            },
        ],
    },
    {
        label: "Reading",
        items: [
            {
                title: "Reading list",
                href: "/dashboard/saved-post",
                icon: Bookmark,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Articles you saved",
            },
            {
                title: "Likes",
                href: "/dashboard/liked-post",
                icon: Heart,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Articles you liked",
            },
            {
                title: "My comments",
                href: "/dashboard/my-comments",
                icon: MessageSquare,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Your comment history",
            },
            {
                title: "Reading history",
                href: "/dashboard/history",
                icon: BookOpen,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Articles you’ve opened",
            },
        ],
    },
    {
        label: "Management",
        items: [
            {
                title: "Categories",
                href: "/dashboard/manage-categories",
                icon: Tag,
                roles: ["ADMIN", "AUTHOR"],
                description: "Sections of the magazine",
            },
            {
                title: "Comments",
                href: "/dashboard/comments",
                icon: MessageSquare,
                roles: ["ADMIN"],
                description: "Moderate the discussion",
            },
            {
                title: "Users",
                href: "/dashboard/user-management",
                icon: Users,
                roles: ["ADMIN"],
                description: "Roles and access",
            },
            {
                title: "Media",
                href: "/dashboard/media",
                icon: ImageIcon,
                roles: ["ADMIN", "AUTHOR"],
                description: "Images available to articles",
            },
            {
                title: "Analytics",
                href: "/dashboard/analytics",
                icon: ClipboardCheck,
                roles: ["ADMIN", "AUTHOR"],
                description: "Views and engagement",
            },
            {
                title: "SEO tools",
                href: "/dashboard/seo",
                icon: PenLine,
                roles: ["ADMIN", "AUTHOR"],
                description: "Find and fix article metadata",
            },
            {
                title: "Site settings",
                href: "/dashboard/site-settings",
                icon: Settings,
                roles: ["ADMIN"],
                description: "Site configuration",
            },
            {
                title: "Audit log",
                href: "/dashboard/audit",
                icon: ClipboardCheck,
                roles: ["ADMIN"],
                description: "Sensitive changes and their authors",
            },
        ],
    },
    {
        label: "Account",
        items: [
            {
                title: "Notifications",
                href: "/dashboard/notifications",
                icon: Bell,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Replies, reviews and updates",
                badge: "notifications",
            },
            {
                title: "Profile",
                href: "/dashboard/profile",
                icon: UserRound,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Your public identity",
            },
            {
                title: "Account settings",
                href: "/dashboard/settings",
                icon: Settings,
                roles: ["ADMIN", "AUTHOR", "USER"],
                description: "Password and account details",
            },
        ],
    },
];

export function navGroupsForRole(role: DashboardRole): NavGroup[] {
    return NAV.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.roles.includes(role)),
    })).filter((group) => group.items.length > 0);
}

/** Flat list, handy for breadcrumbs and the mobile drawer. */
export function navItemsForRole(role: DashboardRole): NavItem[] {
    return navGroupsForRole(role).flatMap((group) => group.items);
}

/**
 * Dashboard routes that are not primary navigation entries but still deserve
 * a readable breadcrumb.
 */
const EXTRA_TRAIL: Record<string, string> = {
    "/dashboard/posts/create": "New article",
    "/dashboard/notifications": "Notifications",
    "/dashboard/profile": "Profile",
    "/dashboard/review": "Review queue",
};

export interface Crumb {
    href: string;
    label: string;
}

export function breadcrumbsFor(pathname: string): Crumb[] {
    const crumbs: Crumb[] = [{ href: "/dashboard", label: "Dashboard" }];

    if (pathname === "/dashboard") return crumbs;

    const match = navItemsForRole("ADMIN").find(
        (item) => item.href === pathname && item.href !== "/dashboard",
    );

    if (match) {
        crumbs.push({ href: match.href, label: match.title });
        return crumbs;
    }

    if (EXTRA_TRAIL[pathname]) {
        crumbs.push({ href: pathname, label: EXTRA_TRAIL[pathname] });
        return crumbs;
    }

    // Detail pages: /dashboard/posts/<id>
    const segments = pathname.split("/").filter(Boolean); // ["dashboard", "posts", "<id>"]
    let href = "";
    for (const [index, segment] of segments.entries()) {
        href += `/${segment}`;
        if (index === 0) continue;

        const known = navItemsForRole("ADMIN").find((item) => item.href === href);
        const label =
            known?.title ??
            (index === segments.length - 1
                ? "Detail"
                : segment.charAt(0).toUpperCase() + segment.slice(1));

        crumbs.push({ href, label });
    }

    return crumbs;
}
