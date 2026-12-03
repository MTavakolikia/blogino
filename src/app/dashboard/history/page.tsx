import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import ReadingHistory from "@/components/dashboard/activity/ReadingHistory";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reading history" };

export default async function HistoryPage() {
    await getDashboardUser();
    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Reading"
                title="Reading history"
                description="Articles you’ve opened while signed in, newest first."
            />
            <ReadingHistory />
        </div>
    );
}
