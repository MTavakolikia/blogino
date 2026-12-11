/**
 * Secure client-IP extraction and validation.
 *
 * `X-Forwarded-For` is a comma-separated chain that any client can prepend to.
 * Trusting the left-most value is the classic spoofing bug, so we only read
 * forwarded headers when the deployment declares how many trusted proxies sit
 * in front of the app (`TRUST_PROXY_HOPS`), and we take the address inserted by
 * the closest trusted proxy (right-most), never the client-supplied prefix.
 */

import { securityConfig } from "./config";

const IPV4 =
    /^(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)$/;

/** Pragmatic IPv6 check — enough to reject header injection, not a full parser. */
const IPV6 = /^(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;

const UNKNOWN_IP = "unknown";

export function isIPv4(value: string): boolean {
    return IPV4.test(value);
}

export function isIPv6(value: string): boolean {
    if (!IPV6.test(value)) return false;
    // A bare "::" is valid, but repeated empty groups beyond 2 are not.
    return (value.match(/::/g) ?? []).length <= 1;
}

export function isIpAddress(value: string): boolean {
    return isIPv4(value) || isIPv6(value);
}

/** Normalises IPv4-mapped IPv6 (`::ffff:1.2.3.4`) and brackets. */
export function normalizeIp(value: string): string {
    let ip = value.trim();

    if (ip.startsWith("[") && ip.endsWith("]")) {
        ip = ip.slice(1, -1);
    }

    const zoneIndex = ip.indexOf("%");
    if (zoneIndex !== -1) ip = ip.slice(0, zoneIndex);

    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
    if (mapped) return mapped[1];

    return ip.toLowerCase();
}

function parseForwardedChain(header: string): string[] {
    return header
        .split(",")
        .map((part) => normalizeIp(part))
        .filter((part) => part.length > 0 && isIpAddress(part));
}

/**
 * Returns the best-effort client IP for rate limiting and logging.
 *
 * When `TRUST_PROXY_HOPS` is `0` (the safe default outside production) any
 * forwarded header is ignored and `"unknown"` is returned, so callers still get
 * a stable bucket instead of an attacker-controlled key.
 */
export function getClientIp(headers: Headers): string {
    const hops = securityConfig.trustProxyHops;

    if (hops > 0) {
        const forwarded = headers.get("x-forwarded-for");
        if (forwarded) {
            const chain = parseForwardedChain(forwarded);
            if (chain.length > 0) {
                // The right-most entry is the address appended by the closest
                // trusted proxy; walking left by `hops` skips every proxy.
                const index = Math.max(0, chain.length - hops);
                return chain[index];
            }
        }

        const realIp = headers.get("x-real-ip");
        if (realIp) {
            const normalized = normalizeIp(realIp);
            if (isIpAddress(normalized)) return normalized;
        }

        const vercelIp = headers.get("x-vercel-forwarded-for");
        if (vercelIp) {
            const chain = parseForwardedChain(vercelIp);
            const last = chain[chain.length - 1];
            if (last) return last;
        }
    }

    return UNKNOWN_IP;
}

export function isUnknownIp(ip: string): boolean {
    return ip === UNKNOWN_IP;
}

/**
 * A coarse, privacy-preserving network bucket (`/24` for IPv4, `/64` for
 * IPv6) used as a second dimension so rotating a single address inside a
 * subnet does not reset every limit.
 */
export function ipNetwork(ip: string): string {
    if (isIPv4(ip)) {
        const parts = ip.split(".");
        return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }

    if (isIPv6(ip)) {
        const parts = ip.split(":");
        return `${parts.slice(0, 4).join(":")}::/64`;
    }

    return UNKNOWN_IP;
}
