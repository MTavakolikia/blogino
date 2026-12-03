import { describe, expect, it } from "vitest";

import { parsePostImport, samplePost } from "./post-import";

describe("parsePostImport", () => {
    it("accepts the generated sample", () => {
        const result = parsePostImport(JSON.stringify(samplePost("category-1")));
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.post.title).toBe("A thoughtful headline for your next article");
            expect(result.post.categoryId).toBe("category-1");
            expect(result.post.content).toContain("<h2>");
        }
    });

    it("rejects malformed JSON without throwing", () => {
        const result = parsePostImport("{not json");
        expect(result).toEqual({ ok: false, error: "That file isn’t valid JSON." });
    });

    it("reports the first invalid field", () => {
        const result = parsePostImport(JSON.stringify({ title: "No", content: "x" }));
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error).toContain("title");
    });

    it("rejects an unsupported image URL", () => {
        const result = parsePostImport(
            JSON.stringify({ ...samplePost(), image: "ftp://example.com/cover.jpg" }),
        );
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error).toContain("image");
    });
});
