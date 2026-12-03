"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { Check, Loader2, MessageSquare, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ModerationRow {
    id: string;
    content: string;
    approved: boolean;
    createdAt: string;
    user: { firstName: string; lastName: string; email: string } | null;
    post: { id: string; title: string; slug: string | null } | null;
}

type Filter = "all" | "pending" | "approved";

export default function CommentModeration() {
    const [rows, setRows] = React.useState<ModerationRow[]>([]);
    const [filter, setFilter] = React.useState<Filter>("pending");
    const [query, setQuery] = React.useState("");
    const [loading, setLoading] = React.useState(true);
    const [pending, setPending] = React.useState<string | null>(null);

    const load = React.useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await axios.get("/api/comments", {
                params: {
                    status: filter === "all" ? undefined : filter,
                    q: query.trim() || undefined,
                },
            });
            setRows(data);
        } catch {
            toast.error("We couldn’t load comments.");
        } finally {
            setLoading(false);
        }
    }, [filter, query]);

    React.useEffect(() => {
        const timer = setTimeout(() => void load(), 250);
        return () => clearTimeout(timer);
    }, [load]);

    const moderate = async (row: ModerationRow, approved: boolean) => {
        setPending(row.id);
        try {
            await axios.patch(`/api/posts/comments/${row.id}`, {
                id: row.id,
                approved,
            });
            if (filter !== "all") {
                setRows((current) => current.filter((item) => item.id !== row.id));
            } else {
                setRows((current) =>
                    current.map((item) =>
                        item.id === row.id ? { ...item, approved } : item,
                    ),
                );
            }
            toast.success(approved ? "Comment approved" : "Comment rejected");
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? error.response?.data?.error
                : undefined;
            toast.error(message ?? "We couldn’t update that comment.");
        } finally {
            setPending(null);
        }
    };

    const remove = async (row: ModerationRow) => {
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

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex border border-border bg-card p-0.5">
                    {(["pending", "approved", "all"] as const).map((f) => (
                        <button
                            key={f}
                            type="button"
                            onClick={() => setFilter(f)}
                            className={cn(
                                "px-3 py-1.5 text-sm font-medium capitalize transition-colors",
                                filter === f
                                    ? "bg-primary/10 text-primary"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {f}
                        </button>
                    ))}
                </div>
                <div className="relative w-full max-w-xs">
                    <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search comments…"
                        className="pl-8"
                    />
                </div>
            </div>

            {loading ? (
                <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <div key={index} className="h-28 animate-pulse border border-border bg-muted/40" />
                    ))}
                </div>
            ) : rows.length === 0 ? (
                <div className="border border-dashed border-border bg-card/50 py-16 text-center">
                    <MessageSquare className="mx-auto h-10 w-10 text-muted-foreground/50" />
                    <p className="mt-3 font-medium">No comments here</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {filter === "pending"
                            ? "The moderation queue is clear."
                            : "Try another filter or search."}
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-border border border-border bg-card">
                    {rows.map((row) => (
                        <li key={row.id} className="p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                                    {row.user
                                        ? `${row.user.firstName} ${row.user.lastName}`.trim()
                                        : "Former member"}
                                    {row.post && (
                                        <>
                                            {" · "}
                                            <Link
                                                href={`/post/${row.post.slug ?? row.post.id}`}
                                                className="hover:text-foreground"
                                            >
                                                {row.post.title}
                                            </Link>
                                        </>
                                    )}
                                    {" · "}
                                    {new Date(row.createdAt).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                    })}
                                </p>
                                <span
                                    className={cn(
                                        "rounded-full px-2 py-0.5 text-[11px] font-medium",
                                        row.approved
                                            ? "bg-primary/10 text-primary"
                                            : "bg-muted text-muted-foreground",
                                    )}
                                >
                                    {row.approved ? "Approved" : "Pending"}
                                </span>
                            </div>
                            <p className="mt-3 max-w-3xl text-sm leading-relaxed">
                                {row.content}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {!row.approved && (
                                    <Button
                                        size="sm"
                                        disabled={pending === row.id}
                                        onClick={() => moderate(row, true)}
                                    >
                                        <Check className="h-4 w-4" />
                                        Approve
                                    </Button>
                                )}
                                {row.approved && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={pending === row.id}
                                        onClick={() => moderate(row, false)}
                                    >
                                        <X className="h-4 w-4" />
                                        Unapprove
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-muted-foreground hover:text-destructive"
                                    disabled={pending === row.id}
                                    onClick={() => remove(row)}
                                >
                                    {pending === row.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Trash2 className="h-4 w-4" />
                                    )}
                                    Delete
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
