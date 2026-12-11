/**
 * SSRF-safe outbound fetch.
 *
 * The application ships with a fixed external API today, but any future
 * feature that fetches a user-supplied URL (link previews, image imports,
 * webhooks) must go through this module. It blocks loopback/private/link-local
 * destinations, cloud metadata endpoints, credential-bearing URLs and redirect
 * chains that hop to an internal address.
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const ALLOWED_PROTOCOLS = new Set(["https:", "http:"]);

function ipv4ToInt(ip: string): number | null {
    const parts = ip.split(".");
    if (parts.length !== 4) return null;
    let value = 0;
    for (const part of parts) {
        const octet = Number(part);
        if (!Number.isInteger(octet) || octet < 0 || octet > 255) return null;
        value = (value << 8) + octet;
    }
    return value >>> 0;
}

function inCidr(ip: string, base: string, bits: number): boolean {
    const ipInt = ipv4ToInt(ip);
    const baseInt = ipv4ToInt(base);
    if (ipInt === null || baseInt === null) return false;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (ipInt & mask) === (baseInt & mask);
}

const PRIVATE_IPV4_RANGES: Array<[string, number, string]> = [
    ["0.0.0.0", 8, "this-network"],
    ["10.0.0.0", 8, "private"],
    ["100.64.0.0", 10, "carrier-grade NAT"],
    ["127.0.0.0", 8, "loopback"],
    ["169.254.0.0", 16, "link-local / cloud metadata"],
    ["172.16.0.0", 12, "private"],
    ["192.0.0.0", 24, "IETF protocol assignments"],
    ["192.168.0.0", 16, "private"],
    ["198.18.0.0", 15, "benchmarking"],
    ["224.0.0.0", 4, "multicast"],
    ["240.0.0.0", 4, "reserved"],
];

/** Returns a human-readable reason when the address must not be fetched. */
export function privateAddressReason(ip: string): string | null {
    const family = isIP(ip);

    if (family === 4) {
        for (const [base, bits, reason] of PRIVATE_IPV4_RANGES) {
            if (inCidr(ip, base, bits)) return reason;
        }
        return null;
    }

    if (family === 6) {
        const normalized = ip.toLowerCase();

        // IPv4-mapped addresses are checked against the IPv4 table.
        const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(normalized);
        if (mapped) return privateAddressReason(mapped[1]);

        if (normalized === "::1") return "loopback";
        if (normalized === "::") return "unspecified";
        if (/^f[cd][0-9a-f]{2}:/.test(normalized)) return "unique-local";
        if (/^fe[89ab][0-9a-f]:/.test(normalized)) return "link-local";
        if (/^ff[0-9a-f]{2}:/.test(normalized)) return "multicast";
        return null;
    }

    return "not-an-ip";
}

function hostAllowed(hostname: string, allowedHosts?: readonly string[]): boolean {
    if (!allowedHosts || allowedHosts.length === 0) return true;
    const host = hostname.toLowerCase();
    return allowedHosts.some((allowed) => {
        const candidate = allowed.toLowerCase();
        return host === candidate || host.endsWith(`.${candidate}`);
    });
}

/**
 * Validates a URL without performing DNS. Throws on anything unsafe so a
 * caller cannot accidentally proceed.
 */
export function assertSafeExternalUrl(
    raw: string,
    options: { allowedHosts?: readonly string[]; allowHttp?: boolean } = {},
): URL {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        throw new Error("Invalid URL");
    }

    if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
        throw new Error("Only http(s) URLs are allowed");
    }

    if (url.protocol === "http:" && options.allowHttp === false) {
        throw new Error("Only HTTPS is allowed");
    }

    if (url.username || url.password) {
        throw new Error("URLs with embedded credentials are not allowed");
    }

    if (!hostAllowed(url.hostname, options.allowedHosts)) {
        throw new Error("Host is not in the allow-list");
    }

    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(hostname)) {
        const reason = privateAddressReason(hostname);
        if (reason) throw new Error(`Destination is not allowed (${reason})`);
    } else if (
        hostname === "localhost" ||
        hostname.endsWith(".localhost") ||
        hostname.endsWith(".internal") ||
        hostname.endsWith(".local")
    ) {
        throw new Error("Destination is not allowed");
    }

    return url;
}

/**
 * Resolves every address for the host and rejects the request if *any* answer
 * is private. Checking all answers defeats the common DNS-rebinding trick of
 * returning a public address first and a private one second.
 */
export async function assertPublicDns(hostname: string): Promise<void> {
    if (isIP(hostname)) {
        const reason = privateAddressReason(hostname);
        if (reason) throw new Error(`Destination is not allowed (${reason})`);
        return;
    }

    const addresses = await lookup(hostname, { all: true, verbatim: true });
    if (addresses.length === 0) throw new Error("Host did not resolve");

    for (const entry of addresses) {
        const reason = privateAddressReason(entry.address);
        if (reason) throw new Error(`Destination is not allowed (${reason})`);
    }
}

export interface SafeFetchOptions {
    allowedHosts?: readonly string[];
    allowHttp?: boolean;
    maxRedirects?: number;
    timeoutMs?: number;
    init?: RequestInit;
}

export async function safeFetch(
    raw: string,
    options: SafeFetchOptions = {},
): Promise<Response> {
    const maxRedirects = options.maxRedirects ?? 2;
    const timeoutMs = options.timeoutMs ?? 10_000;

    let current = assertSafeExternalUrl(raw, options);

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
        await assertPublicDns(current.hostname);

        const response = await fetch(current, {
            ...options.init,
            redirect: "manual",
            signal: AbortSignal.timeout(timeoutMs),
        });

        if (response.status >= 300 && response.status < 400) {
            const location = response.headers.get("location");
            if (!location) return response;
            current = assertSafeExternalUrl(new URL(location, current).toString(), options);
            continue;
        }

        return response;
    }

    throw new Error("Too many redirects");
}
