import { prisma } from "@/utils/prisma";
import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import ReviewQueue from "@/components/dashboard/review/ReviewQueue";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review queue" };

export default async function ReviewPage() {
    const user = await getDashboardUser(["ADMIN"]);

    const posts = await prisma.post.findMany({
        where: { published: false, reviewRequestedAt: { not: null } },
        orderBy: { reviewRequestedAt: "desc" },
        select: {
            id: true,
            title: true,
            excerpt: true,
            reviewRequestedAt: true,
            reviewNote: true,
            author: { select: { firstName: true, lastName: true } },
            category: { select: { name: true } },
        },
    });

    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Editorial"
                title="Review queue"
                description="Drafts authors have submitted. Your decision is recorded and sent back to the author."
            />
            <ReviewQueue
                currentUserId={user.id}
                posts={posts.map((post) => ({
                    id: post.id,
                    title: post.title,
                    excerpt: post.excerpt,
                    author: `${post.author.firstName} ${post.author.lastName}`.trim(),
                    category: post.category?.name ?? null,
                    submittedAt: post.reviewRequestedAt!.toISOString(),
                    note: post.reviewNote,
                }))}
            />
        </div>
    );
}
