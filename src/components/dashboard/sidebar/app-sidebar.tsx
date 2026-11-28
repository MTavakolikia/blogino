"use client"
import {
    AudioWaveform,
    BarChart3,
    BookmarkCheck,
    Command,
    FilePlus,
    Frame,
    GalleryVerticalEnd,
    Heart,
    LayoutDashboard,
    Map,
    PieChart,
    Rss,
    StickyNote,
    Tag,
    User,
    WandSparkles,
} from "lucide-react"


import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarRail,
} from "@/components/ui/sidebar"
import { NavMain } from "./nav-main"
import { NavUser } from "./nav-user"
import routes from "@/config/routes"
import Link from "next/link"

const data = {
    user: {
        name: "profile",
        email: "mohammad@gmail.com",
        avatar: "/profile.png",
    },
    teams: [
        {
            name: "Acme Inc",
            logo: GalleryVerticalEnd,
            plan: "Enterprise",
        },
        {
            name: "Acme Corp.",
            logo: AudioWaveform,
            plan: "Startup",
        },
        {
            name: "Evil Corp.",
            logo: Command,
            plan: "Free",
        },
    ],
    navMain: [
        {
            title: "Dashboard",
            url: routes.dashboard,
            icon: LayoutDashboard,
            isActive: true,
            // items: [
            //     {
            //         title: "History",
            //         url: "#",
            //     },
            //     {
            //         title: "Starred",
            //         url: "#",
            //     },
            //     {
            //         title: "Settings",
            //         url: "#",
            //     },
            // ],
        },
        {
            title: "My Posts",
            url: routes.posts.root,
            icon: StickyNote,
        },
        {
            title: "Create New Post",
            url: routes.posts.new,
            icon: FilePlus,
        },
        {
            title: "Saved Post",
            url: routes.savedPost,
            icon: BookmarkCheck,
        },
        {
            title: "Categories",
            url: routes.categories,
            icon: Tag,
        },
        {
            title: "Liked Post",
            url: routes.likedPost,
            icon: Heart,
        },
        {
            title: "User Management",
            url: routes.userManagement,
            icon: User,
        },
        {
            title: "Analytics",
            url: routes.analytics,
            icon: BarChart3,
        },
        {
            title: "SEO Tools",
            url: routes.seo,
            icon: WandSparkles,
        },

    ],
    projects: [
        {
            name: "Design Engineering",
            url: "#",
            icon: Frame,
        },
        {
            name: "Sales & Marketing",
            url: "#",
            icon: PieChart,
        },
        {
            name: "Travel",
            url: "#",
            icon: Map,
        },
    ],
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
    return (
        <Sidebar collapsible="icon" {...props}>
            <SidebarHeader>
                <Link href={routes.home} className="mt-1 flex items-center justify-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Rss size={18} />
                    </span>
                    <span className="text-lg font-semibold tracking-tighter text-foreground">
                        Blogino
                    </span>
                </Link>
            </SidebarHeader>
            <SidebarContent>
                <NavMain items={data.navMain} />
            </SidebarContent>
            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    )
}
