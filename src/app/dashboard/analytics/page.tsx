import { prisma } from "@/utils/prisma";
import { getDashboardUser } from "@/utils/dashboardAuth";
import AnalyticsClient, {
    type AnalyticsData,
} from "@/components/dashboard/AnalyticsClient";

export const dynamic = "force-dynamic";

export const metadata = { title: "Analytics" };

const DAY_MS = 86_400_000;
const DAYS = 30;

export default async function AnalyticsPage() {
    const user = await getDashboardUser(["ADMIN", "AUTHOR"]);

    const since = new Date();
    since.setDate(since.getDate() - (DAYS - 1));
    since.setHours(0, 0, 0, 0);

    // Fetch the author's posts first — the view queries below are scoped
    // to their post ids, so they can't run in the same Promise.all.
    const ownPosts = await prisma.post.findMany({
        where: { authorId: user.id },
        select: { id: true, published: true },
    });
    const ownPostIds = ownPosts.map((p) => p.id);

    const [viewRows, likeRows, commentRows, topPosts, allTimeViews] =
        await Promise.all([
            prisma.postView.findMany({
                where: {
                    postId: { in: ownPostIds },
                    createdAt: { gte: since },
                },
                select: { createdAt: true },
            }),
            prisma.like.findMany({
                where: { post: { authorId: user.id }, createdAt: { gte: since } },
                select: { createdAt: true },
            }),
            prisma.comment.findMany({
                where: { post: { authorId: user.id }, createdAt: { gte: since } },
                select: { createdAt: true },
            }),
            prisma.post.findMany({
                where: { authorId: user.id, published: true },
                orderBy: { views: "desc" },
                take: 5,
                select: {
                    id: true,
                    title: true,
                    views: true,
                    _count: { select: { likes: true, comments: true } },
                },
            }),
            prisma.postView.count({
                where: { postId: { in: ownPostIds } },
            }),
        ]);

    // Bucket the last 30 days into per-day counts (missing days stay zero).
    const series: AnalyticsData["series"] = [];
    for (let i = 0; i < DAYS; i++) {
        const day = new Date(since.getTime() + i * DAY_MS);
        series.push({
            day: day.toISOString().slice(0, 10),
            label: String(day.getDate()),
            views: 0,
            likes: 0,
            comments: 0,
        });
    }
    const byDay = new Map(series.map((bucket) => [bucket.day, bucket]));
    const bump = (
        rows: { createdAt: Date }[],
        key: "views" | "likes" | "comments",
    ) => {
        for (const row of rows) {
            const bucket = byDay.get(
                new Date(row.createdAt).toISOString().slice(0, 10),
            );
            if (bucket) bucket[key] += 1;
        }
    };
    bump(viewRows, "views");
    bump(likeRows, "likes");
    bump(commentRows, "comments");

    const published = ownPosts.filter((post) => post.published).length;

    const data: AnalyticsData = {
        series,
        totals: {
            views30: viewRows.length,
            likes30: likeRows.length,
            comments30: commentRows.length,
            allTimeViews,
        },
        topPosts: topPosts,
        published,
        drafts: ownPosts.length - published,
        totalPosts: ownPosts.length,
    };

    return <AnalyticsClient data={data} />;
}
