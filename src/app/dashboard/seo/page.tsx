import { prisma } from "@/utils/prisma";
import { getDashboardUser } from "@/utils/dashboardAuth";
import { auditPost, type PostAudit } from "@/lib/seo";
import SeoToolsClient from "@/components/dashboard/SeoToolsClient";

export const dynamic = "force-dynamic";

export const metadata = { title: "SEO tools" };

export default async function SeoToolsPage() {
    const user = await getDashboardUser(["ADMIN", "AUTHOR"]);

    const posts = await prisma.post.findMany({
        where: user.role === "ADMIN" ? {} : { authorId: user.id },
        orderBy: { updatedAt: "desc" },
    });

    const audits: PostAudit[] = posts.map((post) => auditPost(post));
    const subscribers = await prisma.newsletterSubscriber.count();

    const needsFixes = audits.filter(
        (audit) =>
            audit.issues.some((issue) => issue.fixable && issue.severity !== "info"),
    ).length;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight">
                    SEO tools
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Automated audit of{" "}
                    <span className="font-medium text-foreground">
                        {user.role === "ADMIN" ? "every post" : "your posts"}
                    </span>{" "}
                    — slugs, meta tags, excerpts. One click fixes everything
                    that's safely fixable.
                </p>
            </div>

            <SeoToolsClient
                audits={audits}
                subscribers={subscribers}
                needsFixes={needsFixes}
            />
        </div>
    );
}
