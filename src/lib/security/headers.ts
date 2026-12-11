/**
 * Security headers and the Content-Security-Policy builder.
 *
 * CSP uses a per-request nonce with `strict-dynamic` in production. Next.js
 * reads the nonce from the request's CSP header during server rendering and
 * stamps it onto every script it emits, so the app's own hydration bundles are
 * allowed while injected inline scripts are not.
 *
 * Inline *styles* remain allowed (`style-src 'unsafe-inline'`): React inline
 * style props are used throughout the UI (framer-motion, charts) and carry no
 * script-execution risk. `script-src-attr 'none'` still blocks inline event
 * handlers.
 */

import type { NextResponse } from "next/server";

import { securityConfig } from "./config";

export function generateNonce(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    // base64 is required by the CSP grammar.
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

function connectSources(): string[] {
    const sources = [
        "'self'",
        "https://api.worldnewsapi.com",
        "https://*.vercel-insights.com",
        "https://vitals.vercel-insights.com",
    ];

    if (!securityConfig.isProduction) {
        sources.push("ws:", "wss:", "http://localhost:*", "http://127.0.0.1:*");
    }

    return sources;
}

export function buildCsp(nonce?: string): string {
    const directives: string[] = [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        // Images are served through /_next/image (self) or from the two
        // remote hosts the app actually stores/uses. `https:` wildcards would
        // let injected markup beacon to arbitrary hosts.
        "img-src 'self' data: blob: https://loremflickr.com https://*.public.blob.vercel-storage.com",
        "font-src 'self' data:",
        "media-src 'self'",
        "worker-src 'self' blob:",
        "manifest-src 'self'",
        `connect-src ${connectSources().join(" ")}`,
        // Inline style props are safe and required by the animation/chart libs.
        "style-src 'self' 'unsafe-inline'",
        "script-src-attr 'none'",
    ];

    if (nonce) {
        const scriptParts = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
        if (!securityConfig.isProduction) scriptParts.push("'unsafe-eval'");
        directives.push(`script-src ${scriptParts.join(" ")}`);
        directives.push(`script-src-elem ${scriptParts.join(" ")}`);
    } else {
        // Documents should always receive a nonce. This branch is a safe
        // fallback for non-document responses.
        directives.push("script-src 'none'");
    }

    if (securityConfig.isProduction) {
        directives.push("upgrade-insecure-requests");
    }

    if (securityConfig.csp.reportUri) {
        directives.push(`report-uri ${securityConfig.csp.reportUri}`);
        directives.push(`report-to csp-endpoint`);
    }

    return directives.join("; ");
}

/**
 * Applies the static, non-CSP header set. Kept in one place so `next.config.ts`
 * and the proxy cannot drift apart.
 */
export function staticSecurityHeaders(): Record<string, string> {
    const hstsParts = [`max-age=${securityConfig.hsts.maxAge}`];
    if (securityConfig.hsts.includeSubDomains) hstsParts.push("includeSubDomains");
    if (securityConfig.hsts.preload) hstsParts.push("preload");

    return {
        "Strict-Transport-Security": hstsParts.join("; "),
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy":
            "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
        "X-Frame-Options": "DENY",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-DNS-Prefetch-Control": "off",
        "X-Permitted-Cross-Domain-Policies": "none",
    };
}

export function applySecurityHeaders(
    response: NextResponse,
    nonce?: string,
): NextResponse {
    for (const [name, value] of Object.entries(staticSecurityHeaders())) {
        response.headers.set(name, value);
    }

    const csp = buildCsp(nonce);
    response.headers.set(
        securityConfig.csp.reportOnly
            ? "Content-Security-Policy-Report-Only"
            : "Content-Security-Policy",
        csp,
    );

    return response;
}
