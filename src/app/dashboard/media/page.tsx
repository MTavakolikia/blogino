import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import MediaLibrary from "@/components/dashboard/media/MediaLibrary";
import { storageMode } from "@/lib/media";

export const dynamic = "force-dynamic";
export const metadata = { title: "Media library" };

export default async function MediaPage() {
    const user = await getDashboardUser(["ADMIN", "AUTHOR"]);

    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Management"
                title="Media library"
                description="Images stored by Blogino. Choose one as an article cover or remove it when it's no longer used."
            />
            <MediaLibrary
                canDeleteAny={user.role === "ADMIN"}
                currentUserId={user.id}
                provider={storageMode()}
            />
        </div>
    );
}
