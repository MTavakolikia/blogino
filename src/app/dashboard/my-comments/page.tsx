import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import MyComments from "@/components/dashboard/comments/MyComments";

export const dynamic = "force-dynamic";
export const metadata = { title: "My comments" };

export default async function MyCommentsPage() {
    await getDashboardUser();
    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Reading"
                title="My comments"
                description="Your contributions to the conversation, with a link back to each article."
            />
            <MyComments />
        </div>
    );
}
