import { z } from "zod";

/**
 * The JSON format accepted by the article editor. It mirrors the fields the
 * editor already owns — no invented data, no hidden server-only fields.
 */
export const postImportSchema = z.object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
    content: z.string().min(10, "Content must be at least 10 characters"),
    categoryId: z.string().optional().default(""),
    image: z.string().optional().default(""),
    slug: z.string().max(100).optional().default(""),
    excerpt: z.string().max(220).optional().default(""),
    metaTitle: z.string().max(120).optional().default(""),
    metaDescription: z.string().max(200).optional().default(""),
});

export type PostImport = z.infer<typeof postImportSchema>;

export function samplePost(categoryId = ""): PostImport {
    return {
        title: "A thoughtful headline for your next article",
        content:
            "<h2>Start with the question</h2><p>Great articles answer a question the reader already has. Open with the problem, then show what you learned.</p><blockquote>Editorial clarity beats cleverness.</blockquote><p>Replace this sample with your own writing — the HTML is preserved exactly as written.</p>",
        categoryId,
        image: "",
        slug: "",
        excerpt: "A short summary that makes the reader want to open the piece.",
        metaTitle: "",
        metaDescription: "",
    };
}

export type PostImportResult =
    | { ok: true; post: PostImport }
    | { ok: false; error: string };

/** Parses and validates an uploaded JSON file for the editor. */
export function parsePostImport(text: string): PostImportResult {
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        return { ok: false, error: "That file isn’t valid JSON." };
    }

    const parsed = postImportSchema.safeParse(raw);
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = issue?.path.join(".") || "post";
        return {
            ok: false,
            error: `Invalid ${field}: ${issue?.message ?? "check the format"}.`,
        };
    }

    const post = parsed.data;
    if (post.image && !/^https?:\/\//.test(post.image) && !post.image.startsWith("/")) {
        return { ok: false, error: "Invalid image: use an http(s) or local URL." };
    }

    return { ok: true, post };
}
