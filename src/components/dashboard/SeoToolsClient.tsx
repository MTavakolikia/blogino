"use client";

import * as React from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import {
    FileSearch,
    Loader2,
    Rss,
    Search,
    WandSparkles,
} from "lucide-react";
import { toast } from "sonner";

import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import type { PostAudit, SeoIssue } from "@/lib/seo";
import { cn } from "@/lib/utils";

function scoreClasses(score: number) {
    if (score >= 90) return "text-emerald-500";
    if (score >= 70) return "text-amber-500";
    return "text-red-500";
}

function scoreBarClasses(score: number) {
    if (score >= 90) return "bg-emerald-500";
    if (score >= 70) return "bg-amber-500";
    return "bg-red-500";
}

const SEVERITY_DOT: Record<SeoIssue["severity"], string> = {
    error: "bg-red-500",
    warning: "bg-amber-500",
    info: "bg-muted-foreground/50",
};

export default function SeoToolsClient({
    audits,
    subscribers,
    needsFixes,
}: {
    audits: PostAudit[];
    subscribers: number;
    needsFixes: number;
}) {
    const router = useRouter();
    const [bulkRunning, setBulkRunning] = React.useState(false);
    const [postRunning, setPostRunning] = React.useState<string | null>(null);

    const average = audits.length
        ? Math.round(audits.reduce((sum, audit) => sum + audit.score, 0) / audits.length)
        : 0;

    const optimizeAll = async () => {
        setBulkRunning(true);
        try {
            const { data } = await axios.post("/api/seo/optimize", {});
            toast.success(
                `Optimized ${data.updated} of ${data.scanned} post${
                    data.scanned === 1 ? "" : "s"
                }.`,
            );
            router.refresh();
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Optimization failed");
            } else {
                toast.error("Optimization failed");
            }
        } finally {
            setBulkRunning(false);
        }
    };

    const optimizePost = async (postId: string) => {
        setPostRunning(postId);
        try {
            const { data } = await axios.post("/api/seo/optimize", { postId });
            const result = data.results?.[0];
            if (result && result.fields.length > 0) {
                toast.success(`Fixed ${result.fields.join(", ")} on that post.`);
            } else {
                toast.success("That post is already in good shape.");
            }
            router.refresh();
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.error ?? "Could not fix this post");
            } else {
                toast.error("Could not fix this post");
            }
        } finally {
            setPostRunning(null);
        }
    };

    return (
        <div className="space-y-4">
            {/* Summary */}
            <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                    <CardHeader>
                        <CardDescription>Site health</CardDescription>
                        <CardTitle className="flex items-center gap-2">
                            <Search className="h-5 w-5 text-primary" />
                            SEO
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-3xl font-semibold tabular-nums">
                            {average}
                            <span className="text-base text-muted-foreground">
                                /100 avg
                            </span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Across {audits.length} post
                            {audits.length === 1 ? "" : "s"}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardDescription>Needs attention</CardDescription>
                        <CardTitle className="flex items-center gap-2">
                            <WandSparkles className="h-5 w-5 text-primary" />
                            Fixes
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-3xl font-semibold tabular-nums">
                            {needsFixes}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            post{needsFixes === 1 ? "" : "s"} with fixable issues
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardDescription>Newsletter</CardDescription>
                        <CardTitle className="flex items-center gap-2">
                            <Rss className="h-5 w-5 text-primary" />
                            Subscribers
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-3xl font-semibold tabular-nums">
                            {subscribers}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            joined via the footer signup
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Audit table */}
            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <CardTitle className="flex items-center gap-2">
                                <FileSearch className="h-5 w-5 text-primary" />
                                On-page audit
                            </CardTitle>
                            <CardDescription>
                                Every post is scored automatically. “Fix” applies the
                                safe fixes — slug, meta description, excerpt — without
                                touching your words.
                            </CardDescription>
                        </div>
                        <Button
                            onClick={() => void optimizeAll()}
                            disabled={bulkRunning || audits.length === 0}
                        >
                            {bulkRunning ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <WandSparkles className="h-4 w-4" />
                            )}
                            Optimize all
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {audits.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            No posts yet — write one and the audit fills in.
                        </p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Post</TableHead>
                                    <TableHead>
                                        <span className="sr-only">Score</span>
                                    </TableHead>
                                    <TableHead>Issues</TableHead>
                                    <TableHead className="w-20 text-right">
                                        <span className="sr-only">Fix</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {audits.map((audit) => {
                                    const topIssues = audit.issues.filter(
                                        (issue) => issue.severity !== "info",
                                    );
                                    const fixable = topIssues.some(
                                        (issue) => issue.fixable,
                                    );
                                    return (
                                        <TableRow key={audit.postId}>
                                            <TableCell className="max-w-56">
                                                <p className="truncate font-medium">
                                                    {audit.title}
                                                </p>
                                                {!audit.published && (
                                                    <p className="text-xs text-muted-foreground">
                                                        draft
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell className="w-32">
                                                <div className="flex items-center gap-2">
                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                                        <div
                                                            className={cn(
                                                                "h-full rounded-full",
                                                                scoreBarClasses(
                                                                    audit.score,
                                                                ),
                                                            )}
                                                            style={{
                                                                width: `${audit.score}%`,
                                                            }}
                                                        />
                                                    </div>
                                                    <span
                                                        className={cn(
                                                            "text-sm font-semibold tabular-nums",
                                                            scoreClasses(
                                                                audit.score,
                                                            ),
                                                        )}
                                                    >
                                                        {audit.score}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                {topIssues.length === 0 ? (
                                                    <span className="text-xs text-emerald-500">
                                                        All good ✓
                                                    </span>
                                                ) : (
                                                    <ul className="space-y-0.5">
                                                        {topIssues.slice(0, 3).map(
                                                            (issue) => (
                                                                <li
                                                                    key={issue.id}
                                                                    className="flex items-start gap-1.5 text-xs text-muted-foreground"
                                                                >
                                                                    <span
                                                                        className={cn(
                                                                            "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                                                                            SEVERITY_DOT[issue.severity],
                                                                        )}
                                                                    />
                                                                    {issue.message}
                                                                </li>
                                                            ),
                                                        )}
                                                        {topIssues.length > 3 && (
                                                            <li className="pl-3 text-xs text-muted-foreground/70">
                                                                +{topIssues.length - 3} more
                                                            </li>
                                                        )}
                                                    </ul>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {fixable ? (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            void optimizePost(
                                                                audit.postId,
                                                            )
                                                        }
                                                        disabled={
                                                            postRunning !== null
                                                        }
                                                    >
                                                        {postRunning ===
                                                        audit.postId ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : null}
                                                        Fix
                                                    </Button>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">
                                                        —
                                                    </span>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            {/* Auto-generated search assets */}
            <Card>
                <CardHeader>
                    <CardTitle>Auto-generated search assets</CardTitle>
                    <CardDescription>
                        These are built live from the database on every request —
                        nothing to maintain by hand.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <ul className="grid gap-3 text-sm sm:grid-cols-3">
                        <li className="rounded-lg border border-border/60 bg-muted/20 p-3">
                            <p className="font-medium">/sitemap.xml</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Every published post, with readable slug URLs and
                                last-modified dates.
                            </p>
                        </li>
                        <li className="rounded-lg border border-border/60 bg-muted/20 p-3">
                            <p className="font-medium">/robots.txt</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Crawlers pointed at the sitemap; private areas
                                disallowed.
                            </p>
                        </li>
                        <li className="rounded-lg border border-border/60 bg-muted/20 p-3">
                            <p className="font-medium">/feed.xml</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                RSS 2.0 feed of the 50 latest articles for
                                readers and aggregators.
                            </p>
                        </li>
                    </ul>
                    <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                        Posts also ship with Open Graph / Twitter card metadata,
                        canonical URLs and JSON-LD (Article + Breadcrumb) on every
                        page — generated automatically from the fields above.
                    </p>
                </CardContent>
            </Card>
        </div>
    );
}
