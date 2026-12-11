import { describe, expect, it } from "vitest";

import { checkRequestOrigin, isTrustedOrigin } from "./origin";

function headers(values: Record<string, string> = {}): Headers {
    const result = new Headers();
    for (const [key, value] of Object.entries(values)) {
        result.set(key, value);
    }
    return result;
}

describe("isTrustedOrigin", () => {
    it("accepts the request's own host", () => {
        expect(
            isTrustedOrigin("https://blogino.example.com", headers({ host: "blogino.example.com" })),
        ).toBe(true);
    });

    it("accepts a matching forwarded host (reverse proxy)", () => {
        expect(
            isTrustedOrigin(
                "https://blogino.example.com",
                headers({ "x-forwarded-host": "blogino.example.com" }),
            ),
        ).toBe(true);
    });

    it("rejects a different origin", () => {
        expect(
            isTrustedOrigin("https://evil.example", headers({ host: "blogino.example.com" })),
        ).toBe(false);
    });

    it("rejects non-http(s) and malformed origins", () => {
        expect(isTrustedOrigin("javascript:alert(1)", headers({ host: "x.test" }))).toBe(false);
        expect(isTrustedOrigin("not a url", headers({ host: "x.test" }))).toBe(false);
        expect(isTrustedOrigin(null, headers({ host: "x.test" }))).toBe(false);
    });

    it("accepts loopback origins while developing", () => {
        expect(
            isTrustedOrigin("http://localhost:3000", headers({ host: "localhost:3000" })),
        ).toBe(true);
        expect(isTrustedOrigin("http://127.0.0.1:3000", headers({ host: "127.0.0.1:3000" }))).toBe(
            true,
        );
    });
});

describe("checkRequestOrigin", () => {
    it("always allows safe methods", () => {
        expect(checkRequestOrigin({ method: "GET", headers: headers() }).ok).toBe(true);
        expect(checkRequestOrigin({ method: "HEAD", headers: headers() }).ok).toBe(true);
    });

    it("rejects cross-site fetch metadata", () => {
        const result = checkRequestOrigin({
            method: "POST",
            headers: headers({ "sec-fetch-site": "cross-site" }),
        });
        expect(result).toEqual({ ok: false, reason: "cross-site" });
    });

    it("accepts same-origin mutations", () => {
        const result = checkRequestOrigin({
            method: "POST",
            headers: headers({
                "sec-fetch-site": "same-origin",
                origin: "https://blogino.example.com",
                host: "blogino.example.com",
            }),
        });
        expect(result.ok).toBe(true);
    });

    it("rejects a foreign Origin even with same-origin fetch metadata", () => {
        const result = checkRequestOrigin({
            method: "POST",
            headers: headers({
                "sec-fetch-site": "same-origin",
                origin: "https://evil.example",
                host: "blogino.example.com",
            }),
        });
        expect(result).toEqual({ ok: false, reason: "bad-origin" });
    });

    it("validates Referer when Origin is absent", () => {
        const result = checkRequestOrigin({
            method: "PUT",
            headers: headers({
                referer: "https://evil.example/page",
                host: "blogino.example.com",
            }),
        });
        expect(result).toEqual({ ok: false, reason: "bad-origin" });
    });

    it("allows anonymous origin-less mutations", () => {
        // No session cookie means a third-party site could not ride a user's
        // credentials; the route's own auth still applies.
        const result = checkRequestOrigin({
            method: "POST",
            headers: headers({ host: "blogino.example.com" }),
        });
        expect(result.ok).toBe(true);
    });
});
