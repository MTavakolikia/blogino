"use client";

import {
    BarChart3,
    Eye,
    FileText,
    Heart,
    MessageSquare,
} from "lucide-react";

import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import LineChartComponent from "@/components/dashboard/LineChartComponent";
import {
    type ChartConfig as ChartConfigType,
} from "@/components/ui/chart";
import { AnimatedCircularProgressBar } from "@/components/magicui/animated-circular-progress-bar";

export interface AnalyticsData {
    series: {
        day: string;
        label: string;
        views: number;
        likes: number;
        comments: number;
    }[];
    totals: {
        views30: number;
        likes30: number;
        comments30: number;
        allTimeViews: number;
    };
    topPosts: {
        id: string;
        title: string;
        views: number;
        _count: { likes: number; comments: number };
    }[];
    published: number;
    drafts: number;
    totalPosts: number;
}

const chartConfig = {
    views: {
        label: "Views",
        color: "hsl(var(--chart-1))",
    },
    likes: {
        label: "Likes received",
        color: "hsl(var(--chart-2))",
    },
    comments: {
        label: "Comments",
        color: "hsl(var(--chart-3))",
    },
} satisfies ChartConfigType;

function StatCard({
    icon: Icon,
    label,
    value,
    hint,
}: {
    icon: typeof Eye;
    label: string;
    value: number;
    hint: string;
}) {
    return (
        <Card>
            <CardHeader>
                <CardDescription>{label}</CardDescription>
                <CardTitle className="flex items-center gap-2">
                    <Icon className="h-5 w-5 text-primary" />
                    <span className="text-2xl font-semibold tabular-nums">
                        {value.toLocaleString("en-US")}
                    </span>
                </CardTitle>
            </CardHeader>
            <CardContent>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </CardContent>
        </Card>
    );
}

export default function AnalyticsClient({ data }: { data: AnalyticsData }) {
    const { series, totals, topPosts, published, drafts, totalPosts } = data;

    const publishRate =
        totalPosts === 0 ? 0 : Math.round((published / totalPosts) * 100);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight">
                    Analytics
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    How your posts are doing — views are counted per reader
                    (30-day cookie), likes and comments are tracked daily.
                </p>
            </div>

            {/* Stat cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    icon={Eye}
                    label="Views — 30 days"
                    value={totals.views30}
                    hint={`${totals.allTimeViews.toLocaleString("en-US")} views all time`}
                />
                <StatCard
                    icon={Heart}
                    label="Likes received — 30 days"
                    value={totals.likes30}
                    hint="on your published posts"
                />
                <StatCard
                    icon={MessageSquare}
                    label="Comments — 30 days"
                    value={totals.comments30}
                    hint="left on your posts"
                />
                <StatCard
                    icon={FileText}
                    label="Posts"
                    value={totalPosts}
                    hint={`${published} published · ${drafts} draft`}
                />
            </div>

            {/* Engagement line chart */}
            <LineChartComponent
                title="Daily engagement — last 30 days"
                description="Views, likes and comments on your posts, per day"
                data={series}
                config={chartConfig}
                xAxisKey="label"
                lines={[
                    { dataKey: "views", color: "hsl(var(--chart-1))" },
                    { dataKey: "likes", color: "hsl(var(--chart-2))" },
                    { dataKey: "comments", color: "hsl(var(--chart-3))" },
                ]}
                footerText={`${totals.views30.toLocaleString("en-US")} views in the last 30 days`}
                footerSubText="Views, likes and comments on your posts over the last 30 days"
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                {/* Top posts */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <BarChart3 className="h-5 w-5 text-primary" />
                            Most viewed posts
                        </CardTitle>
                        <CardDescription>
                            Your published posts ranked by total views.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {topPosts.length === 0 ? (
                            <p className="py-4 text-center text-sm text-muted-foreground">
                                Publish a post and it will rank here.
                            </p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Post</TableHead>
                                        <TableHead className="text-right">
                                            Views
                                        </TableHead>
                                        <TableHead className="text-right">
                                            Likes
                                        </TableHead>
                                        <TableHead className="text-right">
                                            Comments
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {topPosts.map((post) => (
                                        <TableRow key={post.id}>
                                            <TableCell className="max-w-52">
                                                <p className="truncate font-medium">
                                                    {post.title}
                                                </p>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {post.views.toLocaleString("en-US")}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {post._count.likes}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {post._count.comments}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>

                {/* Publishing progress */}
                <Card>
                    <CardHeader>
                        <CardTitle>Publication rate</CardTitle>
                        <CardDescription>
                            Share of your posts that are live on the blog.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col items-center gap-4 py-2">
                        <AnimatedCircularProgressBar
                            value={publishRate}
                            gaugePrimaryColor="hsl(var(--chart-1))"
                            gaugeSecondaryColor="hsl(var(--chart-5))"
                            className="size-48"
                        />
                        <p className="text-center text-xs text-muted-foreground">
                            {published} of {totalPosts} post
                            {totalPosts === 1 ? "" : "s"} published — {drafts}{" "}
                            {drafts === 1 ? "draft" : "drafts"} still in progress.
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
