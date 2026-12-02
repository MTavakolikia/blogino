import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import { getUnreadCount, listNotifications } from "@/lib/notifications";
import NotificationsCenter from "@/components/dashboard/notifications/NotificationsCenter";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
    const user = await getDashboardUser();
    const [notifications, unreadCount] = await Promise.all([
        listNotifications(user.id),
        getUnreadCount(user.id),
    ]);

    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Account"
                title="Notifications"
                description="Replies, editorial decisions and publishing updates — recorded when they happen."
            />
            <NotificationsCenter
                initialNotifications={notifications.map((item) => ({
                    ...item,
                    createdAt: item.createdAt.toISOString(),
                    readAt: item.readAt?.toISOString() ?? null,
                }))}
                initialUnread={unreadCount}
            />
        </div>
    );
}
