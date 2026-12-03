"use client";

import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarRail,
} from "@/components/ui/sidebar";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { SiteLogo } from "@/components/brand/SiteLogo";
import {
    navGroupsForRole,
    type DashboardRole,
} from "@/components/dashboard/shell/nav-config";
import routes from "@/config/routes";

export function AppSidebar({
    role,
    ...props
}: React.ComponentProps<typeof Sidebar> & { role: DashboardRole }) {
    const groups = navGroupsForRole(role as DashboardRole);

    return (
        <Sidebar collapsible="icon" {...props}>
            <SidebarHeader>
                <SiteLogo
                    size="sm"
                    href={routes.home}
                    className="justify-center py-2"
                    wordmarkClassName="block text-base group-data-[collapsible=icon]:hidden"
                />
            </SidebarHeader>
            <SidebarContent>
                {groups.map((group) => (
                    <NavMain
                        key={group.label}
                        label={group.label}
                        items={group.items.map((item) => ({
                            title: item.title,
                            url: item.href,
                            icon: item.icon,
                        }))}
                    />
                ))}
            </SidebarContent>
            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
}
