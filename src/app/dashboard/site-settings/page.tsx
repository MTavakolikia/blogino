import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import SiteSettingsForm from "@/components/dashboard/settings/SiteSettingsForm";
import { getSettingsSafe } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Site settings" };

export default async function SiteSettingsPage() {
    await getDashboardUser(["ADMIN"]);
    const settings = await getSettingsSafe();

    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Administration"
                title="Site settings"
                description="These values are stored in the database and read by the application. Nothing here is decorative."
            />
            <SiteSettingsForm initial={settings} />
        </div>
    );
}
