/**
 * Article status is derived from two existing columns rather than a new enum,
 * so stored data keeps its original meaning:
 *
 * - `published`            — true once the article is live;
 * - `reviewRequestedAt`    — set when an author submits a draft for review and
 *                            cleared when an editor decides.
 *
 * DRAFT      → never submitted
 * IN_REVIEW  → submitted, waiting for an editor
 * PUBLISHED  → live
 */
export type PostStatus = "DRAFT" | "IN_REVIEW" | "PUBLISHED";

export function postStatus(post: {
    published: boolean;
    reviewRequestedAt: Date | null;
}): PostStatus {
    if (post.published) return "PUBLISHED";
    if (post.reviewRequestedAt) return "IN_REVIEW";
    return "DRAFT";
}

export const POST_STATUS_LABEL: Record<PostStatus, string> = {
    DRAFT: "Draft",
    IN_REVIEW: "In review",
    PUBLISHED: "Published",
};

export const POST_STATUS_DESCRIPTION: Record<PostStatus, string> = {
    DRAFT: "Only you can see this. Submit it for review when it’s ready.",
    IN_REVIEW: "An editor is reviewing this article.",
    PUBLISHED: "Live on the site and readable by everyone.",
};

/** Statuses an author may filter by in the dashboard. */
export const POST_STATUSES: PostStatus[] = ["DRAFT", "IN_REVIEW", "PUBLISHED"];

/** Maps a status filter to a Prisma `where` fragment. */
export function statusFilter(status: PostStatus) {
    switch (status) {
        case "PUBLISHED":
            return { published: true } as const;
        case "IN_REVIEW":
            return { published: false, reviewRequestedAt: { not: null } } as const;
        case "DRAFT":
            return { published: false, reviewRequestedAt: null } as const;
    }
}

export function isPostStatus(value: unknown): value is PostStatus {
    return value === "DRAFT" || value === "IN_REVIEW" || value === "PUBLISHED";
}
