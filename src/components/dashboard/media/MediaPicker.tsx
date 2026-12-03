"use client";

import * as React from "react";
import axios from "axios";
import { ImageIcon, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";

interface Asset {
    id: string;
    url: string;
    name: string;
    mimeType: string;
}

/** Picks a URL from assets the application actually stored. */
export default function MediaPicker({
    onSelect,
}: {
    onSelect: (url: string) => void;
}) {
    const [open, setOpen] = React.useState(false);
    const [assets, setAssets] = React.useState<Asset[]>([]);
    const [loading, setLoading] = React.useState(false);

    React.useEffect(() => {
        if (!open) return;
        let active = true;
        setLoading(true);
        axios
            .get("/api/media")
            .then(({ data }) => {
                if (active) setAssets(data.assets);
            })
            .catch(() => {
                if (active) setAssets([]);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [open]);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="w-full">
                    <ImageIcon className="h-4 w-4" />
                    Choose from media library
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Media library</DialogTitle>
                    <DialogDescription>
                        Select an uploaded image to use as the cover.
                    </DialogDescription>
                </DialogHeader>
                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading images…
                    </div>
                ) : assets.length === 0 ? (
                    <p className="py-12 text-center text-sm text-muted-foreground">
                        No images yet. Upload one from the media library first.
                    </p>
                ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {assets.map((asset) => (
                            <button
                                key={asset.id}
                                type="button"
                                onClick={() => {
                                    onSelect(asset.url);
                                    setOpen(false);
                                }}
                                className="overflow-hidden border border-border text-left transition-colors hover:border-primary"
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={asset.url}
                                    alt={asset.name}
                                    className="aspect-[4/3] w-full object-cover"
                                />
                                <span className="block truncate px-2 py-1.5 text-xs text-muted-foreground">
                                    {asset.name}
                                </span>
                            </button>
                        ))}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
