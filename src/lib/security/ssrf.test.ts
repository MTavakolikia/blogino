import { describe, expect, it } from "vitest";

import { assertSafeExternalUrl, privateAddressReason } from "./ssrf";

describe("privateAddressReason", () => {
    it("blocks loopback, private, link-local and metadata ranges", () => {
        expect(privateAddressReason("127.0.0.1")).toBe("loopback");
        expect(privateAddressReason("10.0.0.5")).toBe("private");
        expect(privateAddressReason("172.16.5.4")).toBe("private");
        expect(privateAddressReason("192.168.1.1")).toBe("private");
        expect(privateAddressReason("169.254.169.254")).toBe("link-local / cloud metadata");
        expect(privateAddressReason("0.0.0.0")).toBe("this-network");
        expect(privateAddressReason("100.64.0.1")).toBe("carrier-grade NAT");
    });

    it("blocks IPv6 loopback, unique-local and link-local", () => {
        expect(privateAddressReason("::1")).toBe("loopback");
        expect(privateAddressReason("::")).toBe("unspecified");
        expect(privateAddressReason("fc00::1")).toBe("unique-local");
        expect(privateAddressReason("fd12:3456::1")).toBe("unique-local");
        expect(privateAddressReason("fe80::1")).toBe("link-local");
    });

    it("blocks IPv4-mapped private addresses", () => {
        expect(privateAddressReason("::ffff:127.0.0.1")).toBe("loopback");
        expect(privateAddressReason("::ffff:192.168.0.1")).toBe("private");
    });

    it("allows public addresses", () => {
        expect(privateAddressReason("8.8.8.8")).toBeNull();
        expect(privateAddressReason("1.1.1.1")).toBeNull();
        expect(privateAddressReason("2001:4860:4860::8888")).toBeNull();
    });

    it("flags non-IP strings", () => {
        expect(privateAddressReason("example.com")).toBe("not-an-ip");
    });
});

describe("assertSafeExternalUrl", () => {
    it("accepts a normal HTTPS URL", () => {
        const url = assertSafeExternalUrl("https://newsapi.org/v2/top-headlines");
        expect(url.hostname).toBe("newsapi.org");
    });

    it("rejects non-http protocols", () => {
        expect(() => assertSafeExternalUrl("file:///etc/passwd")).toThrow();
        expect(() => assertSafeExternalUrl("gopher://example.com")).toThrow();
        expect(() => assertSafeExternalUrl("javascript:alert(1)")).toThrow();
    });

    it("rejects embedded credentials", () => {
        expect(() =>
            assertSafeExternalUrl("https://user:pass@example.com"),
        ).toThrow(/credentials/);
    });

    it("rejects loopback and metadata IPs", () => {
        expect(() => assertSafeExternalUrl("http://127.0.0.1/admin")).toThrow();
        expect(() => assertSafeExternalUrl("http://169.254.169.254/latest/meta-data")).toThrow();
        expect(() => assertSafeExternalUrl("http://[::1]/")).toThrow();
    });

    it("rejects internal hostnames", () => {
        expect(() => assertSafeExternalUrl("http://localhost:3000")).toThrow();
        expect(() => assertSafeExternalUrl("http://service.internal")).toThrow();
        expect(() => assertSafeExternalUrl("http://printer.local")).toThrow();
    });

    it("enforces an explicit host allow-list", () => {
        const options = { allowedHosts: ["newsapi.org"] };
        expect(() => assertSafeExternalUrl("https://newsapi.org/v2", options)).not.toThrow();
        expect(() =>
            assertSafeExternalUrl("https://evil.example/newsapi.org", options),
        ).toThrow(/allow-list/);
    });

    it("can require HTTPS", () => {
        expect(() =>
            assertSafeExternalUrl("http://newsapi.org", { allowHttp: false }),
        ).toThrow(/HTTPS/);
    });
});
