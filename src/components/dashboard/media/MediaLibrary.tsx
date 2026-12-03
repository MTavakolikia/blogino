"use client";

import * as React from "react";
import axios from "axios";
import { Copy, ImagePlus, Loader2, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Asset {
    id: string;
    url: string;
    name: string;
    mimeType: string;
    size: number;
    provider: string;
    uploadedById: string | null;
    uploadedBy: { firstName: string; lastName: string } | null;
    createdAt: string;
}

export default function MediaLibrary({
    canDeleteAny,
    currentUserId,
    provider,
}: {
    canDeleteAny: boolean;
    currentUserId: string;
    provider: string;
}) {
    const [assets, setAssets] = React.useState<Asset[]>([]);
    const [query, setQuery] = React.useState("");
    const [loading, setLoading] = React.useState(true);
    const [uploading, setUploading] = React.useState(false);
    const [deleting, setDeleting] = React.useState<Asset | null>(null);
    const fileInput = React.useRef<HTMLInputElement>(null);

    const load = React.useCallback(async (q = "") => {
        setLoading(true);
        try {
            const { data } = await axios.get("/api/media", { params: q ? { q } : undefined });
            setAssets(data.assets);
        } catch {
            toast.error("We couldn’t load the media library.");
        } finally {
            setLoading(false);
        }
    }, []);

    React.useEffect(() => {
        const timer = setTimeout(() => void load(query.trim()), 250);
        return () => clearTimeout(timer);
    }, [query, load]);

    const upload = async (file: File) => {
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);
            await axios.post("/api/upload", formData);
            toast.success("Image added to the library");
            await load(query.trim());
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? error.response?.data?.error
                : undefined;
            toast.error(message ?? "Upload failed");
        } finally {
            setUploading(false);
            if (fileInput.current) fileInput.current.value = "";
        }
    };

    const remove = async () => {
        if (!deleting) return;
        try {
            await axios.delete(`/api/media/${deleting.id}`);
            setAssets((current) => current.filter((asset) => asset.id !== deleting.id));
            toast.success("Image removed");
            setDeleting(null);
        } catch (error) {
            if (axios.isAxiosError(error) && error.response?.status === 409) {
                toast.error(error.response.data.error ?? "This image is still in use.");
            } else {
                toast.error("We couldn’t remove that image.");
            }
            setDeleting(null);
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-xs">
                    <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search images…"
                        className="pl-8"
                    />
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">
                        Storage: {provider}
                    </span>
                    <input
                        ref={fileInput}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        className="hidden"
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void upload(file);
                        }}
                    />
                    <Button
                        onClick={() => fileInput.current?.click()}
                        disabled={uploading}
                        className="gap-2"
                    >
                        {uploading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <ImagePlus className="h-4 w-4" />
                        )}
                        Upload image
                    </Button>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, index) => (
                        <div key={index} className="h-44 animate-pulse border border-border bg-muted/40" />
                    ))}
                </div>
            ) : assets.length === 0 ? (
                <div className="border border-dashed border-border bg-card/50 py-16 text-center">
                    <ImagePlus className="mx-auto h-10 w-10 text-muted-foreground/50" />
                    <p className="mt-3 font-medium">
                        {query ? "No images match that search" : "The library is empty"}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Upload an image to use it as an article cover.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {assets.map((asset) => (
                        <article key={asset.id} className="border border-border bg-card">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={asset.url}
                                alt={asset.name}
                                className="aspect-[4/3] w-full object-cover"
                            />
                            <div className="space-y-1 p-3">
                                <p className="truncate text-sm font-medium" title={asset.name}>
                                    {asset.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {(asset.size / 1024).toFixed(0)} KB · {asset.provider}
                                </p>
                                <div className="flex flex-wrap gap-2 pt-1">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={async () => {
                                            try {
                                                await navigator.clipboard.writeText(asset.url);
                                                toast.success("Image URL copied");
                                            } catch {
                                                toast.error("Couldn’t copy the URL");
                                            }
                                        }}
                                    >
                                        <Copy className="h-3.5 w-3.5" />
                                        Copy URL
                                    </Button>
                                    {(canDeleteAny || asset.uploadedById === currentUserId) && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-muted-foreground hover:text-destructive"
                                            onClick={() => setDeleting(asset)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            Delete
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove this image?</AlertDialogTitle>
                        <AlertDialogDescription>
                            &ldquo;{deleting?.name}&rdquo; will be deleted from storage.
                            Images still referenced by an article can’t be removed.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={remove}
                        >
                            Remove image
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
