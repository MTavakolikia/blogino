import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import CommentModeration from "@/components/dashboard/comments/CommentModeration";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comments" };

export default async function CommentsPage() {
    await getDashboardUser(["ADMIN"]);

    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Management"
                title="Comment moderation"
                description="Approve or reject comments before they appear in public discussions."
            />
            <CommentModeration />
        </div>
    );
}
