"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { Loader2, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface MyComment {
    id: string;
    content: string;
    approved: boolean;
    createdAt: string;
    post: { id: string; title: string; slug: string | null } | null;
}

export default function MyComments() {
    const [rows, setRows] = React.useState<MyComment[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [editing, setEditing] = React.useState<string | null>(null);
    const [draft, setDraft] = React.useState("");
    const [pending, setPending] = React.useState<string | null>(null);

    React.useEffect(() => {
        axios
            .get("/api/posts/comments", { params: { mine: "1" } })
            .then(({ data }) => setRows(data))
            .catch(() => toast.error("We couldn’t load your comments."))
            .finally(() => setLoading(false));
    }, []);

    const save = async (row: MyComment) => {
        if (!draft.trim()) return;
        setPending(row.id);
        try {
            await axios.patch(`/api/posts/comments/${row.id}`, {
                id: row.id,
                content: draft.trim(),
            });
            setRows((current) =>
                current.map((item) =>
                    item.id === row.id ? { ...item, content: draft.trim() } : item,
                ),
            );
            setEditing(null);
            toast.success("Comment updated");
        } catch {
            toast.error("We couldn’t update that comment.");
        } finally {
            setPending(null);
        }
    };

    const remove = async (row: MyComment) => {
        setPending(row.id);
        try {
            await axios.delete(`/api/posts/comments/${row.id}`, { data: { id: row.id } });
            setRows((current) => current.filter((item) => item.id !== row.id));
            toast.success("Comment deleted");
        } catch {
            toast.error("We couldn’t delete that comment.");
        } finally {
            setPending(null);
        }
    };

    if (loading) {
        return (
            <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="h-28 animate-pulse border border-border bg-muted/40" />
                ))}
            </div>
        );
    }

    if (rows.length === 0) {
        return (
            <div className="border border-dashed border-border bg-card/50 py-16 text-center">
                <MessageSquare className="mx-auto h-10 w-10 text-muted-foreground/50" />
                <p className="mt-3 font-medium">You haven’t commented yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    Join a discussion and your comments will appear here.
                </p>
            </div>
        );
    }

    return (
        <ul className="divide-y divide-border border border-border bg-card">
            {rows.map((row) => (
                <li key={row.id} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                            {row.post ? (
                                <Link href={`/post/${row.post.slug ?? row.post.id}`} className="hover:text-foreground">
                                    {row.post.title}
                                </Link>
                            ) : (
                                "Article removed"
                            )}
                            {" · "}
                            {new Date(row.createdAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                            })}
                        </p>
                        <span className="text-[11px] text-muted-foreground">
                            {row.approved ? "Published" : "Awaiting review"}
                        </span>
                    </div>

                    {editing === row.id ? (
                        <div className="mt-3 space-y-2">
                            <Textarea
                                rows={3}
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                            />
                            <div className="flex gap-2">
                                <Button size="sm" disabled={pending === row.id} onClick={() => save(row)}>
                                    {pending === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <p className="mt-3 max-w-3xl text-sm leading-relaxed">{row.content}</p>
                    )}

                    {editing !== row.id && (
                        <div className="mt-3 flex gap-2">
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                    setEditing(row.id);
                                    setDraft(row.content);
                                }}
                            >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                className="text-muted-foreground hover:text-destructive"
                                disabled={pending === row.id}
                                onClick={() => remove(row)}
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                            </Button>
                        </div>
                    )}
                </li>
            ))}
        </ul>
    );
}
