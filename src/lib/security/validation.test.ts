import { describe, expect, it } from "vitest";
import { z } from "zod";

import { parseJsonBody, parseRouteId, parseSearchParams, readJsonValue } from "./validation";

function jsonRequest(body: string, init: RequestInit = {}): Request {
    return new Request("https://blogino.example/api/test", {
        method: "POST",
        headers: { "content-type": "application/json", ...(init.headers ?? {}) },
        body,
        ...init,
    });
}

const schema = z.object({ name: z.string().min(1).max(10) });

describe("parseJsonBody", () => {
    it("parses a valid JSON body", async () => {
        const result = await parseJsonBody(jsonRequest('{"name":"Ada"}'), schema);
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.data).toEqual({ name: "Ada" });
    });

    it("strips unknown keys (no mass assignment)", async () => {
        const result = await parseJsonBody(
            jsonRequest('{"name":"Ada","role":"ADMIN"}'),
            schema,
        );
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.data).toEqual({ name: "Ada" });
    });

    it("rejects invalid JSON with a 400", async () => {
        const result = await parseJsonBody(jsonRequest("{not json"), schema);
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.response.status).toBe(400);
    });

    it("rejects a non-JSON content type", async () => {
        const result = await parseJsonBody(
            new Request("https://blogino.example/api/test", {
                method: "POST",
                headers: { "content-type": "text/plain" },
                body: '{"name":"Ada"}',
            }),
            schema,
        );
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.response.status).toBe(415);
    });

    it("rejects a declared body above the limit", async () => {
        const result = await parseJsonBody(
            new Request("https://blogino.example/api/test", {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    "content-length": "999999",
                },
                body: '{"name":"Ada"}',
            }),
            schema,
            { maxBytes: 16 },
        );
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.response.status).toBe(413);
    });

    it("returns field errors without echoing input", async () => {
        const result = await parseJsonBody(jsonRequest('{"name":""}'), schema);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            const body = await result.response.json();
            expect(body.code).toBe("VALIDATION");
            expect(JSON.stringify(body)).not.toContain("name\":\"\"");
        }
    });
});

describe("readJsonValue", () => {
    it("reads an arbitrary JSON value within the limit", async () => {
        const result = await readJsonValue(jsonRequest('{"any":"value"}'));
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.value).toEqual({ any: "value" });
    });

    it("rejects a body above the limit", async () => {
        const result = await readJsonValue(jsonRequest("{}"), { maxBytes: 1 });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.response.status).toBe(413);
    });
});

describe("parseSearchParams", () => {
    const querySchema = z.object({ page: z.coerce.number().int().min(1) });

    it("parses and coerces query parameters", () => {
        const result = parseSearchParams(
            { url: "https://blogino.example/api?page=3&ignored=x" },
            querySchema,
        );
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.data).toEqual({ page: 3 });
    });

    it("rejects missing required parameters", () => {
        const result = parseSearchParams({ url: "https://blogino.example/api" }, querySchema);
        expect(result.ok).toBe(false);
    });
});

describe("parseRouteId", () => {
    it("accepts opaque ids", () => {
        expect(parseRouteId("clx1a2b3c4d5e6f7g8h9i0j1")).toBe("clx1a2b3c4d5e6f7g8h9i0j1");
        expect(parseRouteId("a_b-c")).toBe("a_b-c");
    });

    it("rejects traversal, slashes and oversized ids", () => {
        expect(parseRouteId("../../etc/passwd")).toBeNull();
        expect(parseRouteId("a/b")).toBeNull();
        expect(parseRouteId("<script>")).toBeNull();
        expect(parseRouteId("a".repeat(65))).toBeNull();
        expect(parseRouteId(undefined)).toBeNull();
        expect(parseRouteId(42)).toBeNull();
    });
});
