"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NotificationRow {
    id: string;
    type: string;
    title: string;
    body: string | null;
    href: string | null;
    readAt: string | null;
    createdAt: string;
}

export default function NotificationsCenter({
    initialNotifications,
    initialUnread,
}: {
    initialNotifications: NotificationRow[];
    initialUnread: number;
}) {
    const [items, setItems] = React.useState(initialNotifications);
    const [unread, setUnread] = React.useState(initialUnread);
    const [pending, setPending] = React.useState<string | null>(null);
    const [markingAll, setMarkingAll] = React.useState(false);

    const markOne = async (row: NotificationRow) => {
        if (row.readAt) return;
        setPending(row.id);
        try {
            const { data } = await axios.patch("/api/notifications", { id: row.id });
            if (data.changed) {
                setItems((current) =>
                    current.map((item) =>
                        item.id === row.id ? { ...item, readAt: new Date().toISOString() } : item,
                    ),
                );
                setUnread((count) => Math.max(0, count - 1));
            }
        } catch {
            toast.error("We couldn’t mark that as read.");
        } finally {
            setPending(null);
        }
    };

    const markAll = async () => {
        setMarkingAll(true);
        try {
            await axios.patch("/api/notifications", { all: true });
            setItems((current) =>
                current.map((item) => ({
                    ...item,
                    readAt: item.readAt ?? new Date().toISOString(),
                })),
            );
            setUnread(0);
            toast.success("All notifications marked as read");
        } catch {
            toast.error("We couldn’t update your notifications.");
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                <p className="text-sm text-muted-foreground">
                    {unread > 0 ? `${unread} unread` : "You’re all caught up"}
                </p>
                <Button
                    variant="outline"
                    size="sm"
                    disabled={unread === 0 || markingAll}
                    onClick={markAll}
                >
                    {markingAll ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                        <CheckCheck className="h-4 w-4" />
                    )}
                    Mark all as read
                </Button>
            </div>

            {items.length === 0 ? (
                <div className="border border-dashed border-border bg-card/50 py-16 text-center">
                    <Bell className="mx-auto h-10 w-10 text-muted-foreground/50" />
                    <p className="mt-3 font-medium">No notifications yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Replies and editorial updates will appear here.
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-border border border-border bg-card">
                    {items.map((item) => (
                        <li
                            key={item.id}
                            className={cn(
                                "flex flex-wrap items-start justify-between gap-3 px-5 py-4",
                                !item.readAt && "bg-primary/[0.03]",
                            )}
                        >
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    {!item.readAt && (
                                        <span
                                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                                            aria-label="Unread"
                                        />
                                    )}
                                    <p className="font-medium">{item.title}</p>
                                </div>
                                {item.body && (
                                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                                        {item.body}
                                    </p>
                                )}
                                <p className="mt-1.5 text-xs text-muted-foreground/70">
                                    {new Date(item.createdAt).toLocaleString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                        hour: "numeric",
                                        minute: "2-digit",
                                    })}
                                </p>
                                {item.href && (
                                    <Link
                                        href={item.href}
                                        className="mt-2 inline-block text-sm text-primary underline underline-offset-4"
                                    >
                                        Open
                                    </Link>
                                )}
                            </div>
                            {!item.readAt && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={pending === item.id}
                                    onClick={() => markOne(item)}
                                >
                                    {pending === item.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        "Mark read"
                                    )}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
