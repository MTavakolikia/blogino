import { describe, expect, it } from "vitest";

import {
    getClientIp,
    ipNetwork,
    isIpAddress,
    isIPv4,
    isIPv6,
    normalizeIp,
} from "./ip";

function headers(values: Record<string, string>): Headers {
    const result = new Headers();
    for (const [key, value] of Object.entries(values)) {
        result.set(key, value);
    }
    return result;
}

describe("IP validation", () => {
    it("accepts valid IPv4 and rejects out-of-range octets", () => {
        expect(isIPv4("203.0.113.7")).toBe(true);
        expect(isIPv4("256.0.0.1")).toBe(false);
        expect(isIPv4("1.2.3")).toBe(false);
    });

    it("accepts compressed IPv6 and rejects garbage", () => {
        expect(isIPv6("2001:db8::1")).toBe(true);
        expect(isIPv6("::1")).toBe(true);
        expect(isIPv6("not-an-ip")).toBe(false);
        expect(isIPv6("1:2:3:4:5:6:7:8:9")).toBe(false);
    });

    it("normalises IPv4-mapped addresses and brackets", () => {
        expect(normalizeIp("::ffff:198.51.100.4")).toBe("198.51.100.4");
        expect(normalizeIp("[2001:DB8::1]")).toBe("2001:db8::1");
        expect(normalizeIp("fe80::1%eth0")).toBe("fe80::1");
    });

    it("recognises both families via isIpAddress", () => {
        expect(isIpAddress("198.51.100.4")).toBe(true);
        expect(isIpAddress("2001:db8::1")).toBe(true);
        expect(isIpAddress("<script>")).toBe(false);
    });
});

describe("getClientIp", () => {
    it("ignores forwarded headers in development (no trusted proxy)", () => {
        // Vitest runs as NODE_ENV=test, so TRUST_PROXY_HOPS defaults to 0.
        const result = getClientIp(
            headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }),
        );
        expect(result).toBe("unknown");
    });

    it("never returns an unparseable header value", () => {
        const result = getClientIp(
            headers({ "x-forwarded-for": "evil, <script>, 127.0.0.1" }),
        );
        expect(result).toBe("unknown");
    });
});

describe("ipNetwork", () => {
    it("buckets IPv4 into /24 and IPv6 into /64", () => {
        expect(ipNetwork("203.0.113.200")).toBe("203.0.113.0/24");
        expect(ipNetwork("2001:db8:1234:5678::1")).toBe("2001:db8:1234:5678::/64");
    });

    it("returns a stable bucket for unknown addresses", () => {
        expect(ipNetwork("unknown")).toBe("unknown");
    });
});
