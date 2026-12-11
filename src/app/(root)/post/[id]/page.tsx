import { prisma } from "@/utils/prisma";
import { withDatabaseFallback } from "@/utils/db-errors";
import { readingTime } from "@/utils/posts";
import DatabaseUnavailable from "@/components/root/DatabaseUnavailable";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, Eye } from "lucide-react";

import PostContent from "@/components/posts/PostContent";
import PostCover from "@/components/posts/PostCover";
import LikeButton from "@/components/posts/LikeButton";
import SavePostButton from "@/components/posts/SavePostButton";
import ShareButtons from "@/components/posts/ShareButtons";
import CommentsSection from "@/components/posts/CommentsSection";
import { AuthorCard } from "@/components/posts/AuthorCard";
import { ReadMoreSection } from "@/components/posts/ReadMoreSection";
import ReadMoreSkeleton from "@/components/skeletons/ReadMoreSkeleton";
import ViewTracker from "@/components/posts/ViewTracker";
import {
    articleJsonLd,
    buildPostMetadata,
    breadcrumbJsonLd,
    getSiteUrl,
    postPath,
    type JsonLdPost,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

interface PostPageProps {
    params: Promise<{ id: string }>;
}

function authorName(post: { author: { firstName: string; lastName: string } }) {
    return `${post.author.firstName} ${post.author.lastName}`;
}

/**
 * Serialises JSON-LD for an inline script. Escaping `<` prevents a title or
 * excerpt containing `</script>` from terminating the element early (XSS).
 */
function safeJsonLd(value: unknown): string {
    return JSON.stringify(value).replace(/</g, "\\u003c");
}

export async function generateMetadata({ params }: PostPageProps) {
    const { id } = await params;

    const post = await withDatabaseFallback("post:meta", null, () =>
        prisma.post.findFirst({
            where: { OR: [{ id }, { slug: id }], published: true },
            include: { author: { select: { firstName: true, lastName: true } } },
        }),
    );

    if (!post) return { title: "Post not found" };

    return buildPostMetadata(
        {
            ...post,
            authorName: authorName(post),
        },
        getSiteUrl(),
    );
}

export default async function SinglePostPage({ params }: PostPageProps) {
    const { id } = await params;

    const loadPost = () =>
        prisma.post.findFirst({
            where: { OR: [{ id }, { slug: id }], published: true },
            include: {
                author: {
                    select: { firstName: true, lastName: true, profilePic: true },
                },
                category: { select: { id: true, name: true } },
                _count: { select: { likes: true } },
            },
        });

    const post = await withDatabaseFallback<
        "unavailable" | Awaited<ReturnType<typeof loadPost>>
    >("post:findFirst", "unavailable", loadPost);

    if (post === "unavailable") {
        return (
            <div className="mx-auto max-w-3xl px-4 py-16">
                <DatabaseUnavailable />
            </div>
        );
    }

    if (!post) notFound();

    const date = new Date(post.createdAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
    const minutes = readingTime(post.content);
    const cover = post.images[0];
    const name = authorName(post);
    const baseUrl = getSiteUrl();

    const jsonLd = [
        articleJsonLd(
            {
                id: post.id,
                title: post.title,
                content: post.content,
                slug: post.slug,
                excerpt: post.excerpt,
                metaTitle: post.metaTitle,
                metaDescription: post.metaDescription,
                images: post.images,
                published: post.published,
                categoryId: post.categoryId,
                createdAt: post.createdAt,
                authorName: name,
            } satisfies JsonLdPost,
            baseUrl,
        ),
        breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Articles", path: "/post" },
            { name: post.metaTitle ?? post.title, path: postPath(post) },
        ]),
    ];

    return (
        <article>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd[0]) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd[1]) }}
            />

            <ViewTracker postId={post.id} />

            {/* Editorial header */}
            <div className="border-b border-border/60">
                <div className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
                    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm text-muted-foreground">
                        <Link
                            href="/post"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground/70 transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                            aria-label="Back to articles"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        {post.category && (
                            <Link
                                href={`/post?category=${post.category.id}`}
                                className="inline-flex h-7 items-center rounded-sm border border-border bg-muted/60 px-3 text-xs font-semibold uppercase tracking-wide text-foreground/80 transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                {post.category.name}
                            </Link>
                        )}
                        <span className="flex items-center gap-1.5 font-medium">
                            <Calendar className="h-4 w-4" />
                            {date}
                        </span>
                        <span aria-hidden="true" className="text-border">
                            ·
                        </span>
                        <span>{minutes} min read</span>
                    </div>

                    <h1 className="font-serif text-3xl font-medium leading-[1.12] tracking-tight md:text-5xl">
                        {post.title}
                    </h1>

                    <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
                        <AuthorCard
                            name={name}
                            profilePic={post.author.profilePic}
                        />
                        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Eye className="h-4 w-4" />
                            {post.views.toLocaleString("en-US")} views
                        </div>
                    </div>
                </div>
            </div>

            {/* Body */}
            <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-10 md:px-6 lg:grid-cols-[1fr_320px] lg:py-14">
                <div className="min-w-0 max-w-3xl">
                    <div className="relative mb-8 aspect-[16/10] w-full overflow-hidden rounded-lg border border-border/70 bg-muted">
                        <PostCover
                            src={cover}
                            alt={post.title}
                            label={post.category?.name}
                            priority
                            sizes="(max-width: 1024px) 100vw, 70vw"
                            className="object-cover"
                        />
                    </div>

                    <div className="prose prose-base max-w-none dark:prose-invert lg:prose-lg prose-headings:font-semibold prose-headings:tracking-tight prose-p:leading-relaxed prose-strong:text-foreground prose-li:marker:text-muted-foreground">
                        <PostContent content={post.content} />
                    </div>

                    {/* Actions */}
                    <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-8">
                        <div className="flex items-center gap-2">
                            <LikeButton
                                postId={post.id}
                                initialLikeCount={post._count.likes}
                            />
                            <SavePostButton postId={post.id} />
                        </div>
                        <ShareButtons url={postPath(post)} title={post.title} />
                    </div>

                    <CommentsSection postId={post.id} />

                    <Suspense fallback={<ReadMoreSkeleton />}>
                        <ReadMoreSection
                            currentPostId={post.id}
                            currentCategoryId={post.categoryId}
                        />
                    </Suspense>
                </div>

                {/* Desktop sidebar */}
                <aside className="hidden lg:block">
                    <div className="sticky top-24 space-y-5">
                        <div className="rounded-lg border border-border/70 bg-card p-6">
                            <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                                Written by
                            </h3>
                            <div className="mt-4">
                                <AuthorCard
                                    name={name}
                                    profilePic={post.author.profilePic}
                                    position="Blogino Author"
                                />
                            </div>
                        </div>

                        <div className="rounded-lg border border-border/70 bg-muted/30 p-6">
                            <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                                At a glance
                            </h3>
                            <dl className="mt-4 divide-y divide-border/70 text-sm">
                                {post.category && (
                                    <div className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
                                        <dt className="text-muted-foreground">Topic</dt>
                                        <dd className="font-medium text-foreground">
                                            {post.category.name}
                                        </dd>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-4 py-2.5">
                                    <dt className="text-muted-foreground">Reading time</dt>
                                    <dd className="font-medium text-foreground">
                                        {minutes} min
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-2.5">
                                    <dt className="text-muted-foreground">Views</dt>
                                    <dd className="font-medium text-foreground">
                                        {post.views.toLocaleString("en-US")}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-2.5 last:pb-0">
                                    <dt className="text-muted-foreground">Likes</dt>
                                    <dd className="font-medium text-foreground">
                                        {post._count.likes}
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    </div>
                </aside>
            </div>
        </article>
    );
}
