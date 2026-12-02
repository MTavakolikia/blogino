"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { BookOpen, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

interface HistoryRow {
    id: string;
    createdAt: string;
    post: { id: string; title: string; slug: string | null } | null;
}

export default function ReadingHistory() {
    const [rows, setRows] = React.useState<HistoryRow[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [pending, setPending] = React.useState(false);

    const load = React.useCallback(() => {
        setLoading(true);
        axios
            .get("/api/reading-history")
            .then(({ data }) => setRows(data))
            .catch(() => setRows([]))
            .finally(() => setLoading(false));
    }, []);

    React.useEffect(load, [load]);

    const clear = async () => {
        setPending(true);
        try {
            await axios.delete("/api/reading-history");
            setRows([]);
        } finally {
            setPending(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading history…
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {rows.length > 0 && (
                <div className="flex justify-end">
                    <Button variant="outline" size="sm" disabled={pending} onClick={clear}>
                        Clear history
                    </Button>
                </div>
            )}
            {rows.length === 0 ? (
                <div className="border border-dashed border-border bg-card/50 py-16 text-center">
                    <BookOpen className="mx-auto h-10 w-10 text-muted-foreground/50" />
                    <p className="mt-3 font-medium">Nothing read yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Articles you open will appear here.
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-border border border-border bg-card">
                    {rows.map((row) => (
                        <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-4">
                            <div className="min-w-0">
                                {row.post ? (
                                    <Link
                                        href={`/post/${row.post.slug ?? row.post.id}`}
                                        className="font-medium hover:text-primary"
                                    >
                                        {row.post.title}
                                    </Link>
                                ) : (
                                    <span className="font-medium text-muted-foreground">
                                        Article removed
                                    </span>
                                )}
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {new Date(row.createdAt).toLocaleString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                        hour: "numeric",
                                        minute: "2-digit",
                                    })}
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
