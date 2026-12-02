"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { useRouter } from "next/navigation";
import { Check, ClipboardCheck, Loader2, MessageSquareX, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface QueueItem {
    id: string;
    title: string;
    excerpt: string | null;
    author: string;
    category: string | null;
    submittedAt: string;
    note: string | null;
}

type Action = "approve" | "request-changes" | "reject";

export default function ReviewQueue({
    posts: initial,
}: {
    currentUserId: string;
    posts: QueueItem[];
}) {
    const router = useRouter();
    const [posts, setPosts] = React.useState(initial);
    const [notes, setNotes] = React.useState<Record<string, string>>({});
    const [pending, setPending] = React.useState<string | null>(null);

    const decide = async (post: QueueItem, action: Action) => {
        setPending(post.id);
        try {
            await axios.patch(`/api/posts/${post.id}`, {
                action,
                note: notes[post.id]?.trim() || undefined,
            });
            setPosts((current) => current.filter((item) => item.id !== post.id));
            toast.success(
                action === "approve"
                    ? "Article approved and published"
                    : action === "reject"
                        ? "Article returned to the author"
                        : "Change request sent",
            );
            router.refresh();
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? error.response?.data?.error
                : undefined;
            toast.error(message ?? "We couldn’t record that decision.");
        } finally {
            setPending(null);
        }
    };

    if (posts.length === 0) {
        return (
            <div className="border border-dashed border-border bg-card/50 py-16 text-center">
                <ClipboardCheck className="mx-auto h-10 w-10 text-muted-foreground/50" />
                <p className="mt-3 font-medium">Nothing waiting for review</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    Submitted drafts will appear here with their author’s note.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {posts.map((post) => (
                <article key={post.id} className="border border-border bg-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="eyebrow-muted">
                                {post.author}
                                {post.category ? ` · ${post.category}` : ""}
                                {" · "}
                                {new Date(post.submittedAt).toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                })}
                            </p>
                            <h2 className="mt-1.5 font-serif text-xl font-medium tracking-tight">
                                <Link
                                    href={`/dashboard/posts/${post.id}`}
                                    className="hover:text-primary"
                                >
                                    {post.title}
                                </Link>
                            </h2>
                            {post.excerpt && (
                                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                                    {post.excerpt}
                                </p>
                            )}
                            {post.note && (
                                <p className="mt-3 border-l-2 border-primary/40 pl-3 text-sm text-muted-foreground">
                                    {post.note}
                                </p>
                            )}
                        </div>
                    </div>

                    <Textarea
                        value={notes[post.id] ?? ""}
                        onChange={(event) =>
                            setNotes((current) => ({
                                ...current,
                                [post.id]: event.target.value,
                            }))
                        }
                        placeholder="Optional note for the author…"
                        rows={2}
                        className="mt-4 max-w-2xl resize-y"
                    />

                    <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            disabled={pending === post.id}
                            onClick={() => decide(post, "approve")}
                        >
                            {pending === post.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Check className="h-4 w-4" />
                            )}
                            Approve & publish
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending === post.id}
                            onClick={() => decide(post, "request-changes")}
                        >
                            <MessageSquareX className="h-4 w-4" />
                            Request changes
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive"
                            disabled={pending === post.id}
                            onClick={() => decide(post, "reject")}
                        >
                            <X className="h-4 w-4" />
                            Reject
                        </Button>
                    </div>
                </article>
            ))}
        </div>
    );
}
