/**
 * Session token creation, verification and password binding.
 *
 * The JWT carries a short fingerprint of the user's current password hash.
 * When the password changes (reset, change-password, admin action) every token
 * minted before that moment stops matching and is rejected — a lightweight
 * session-revocation mechanism that needs no schema change. Tokens issued
 * before this rollout have no fingerprint and are accepted until they expire,
 * which avoids logging every existing user out during deployment.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";

import { securityConfig } from "./config";

export interface SessionClaims {
    id: string;
    email: string;
    role: string;
    /** Password-hash fingerprint; absent on legacy tokens. */
    pwd?: string;
    iss?: string;
    aud?: string | string[];
    jti?: string;
    iat?: number;
    exp?: number;
}

function jwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 16) {
        throw new Error("JWT_SECRET is missing or too short");
    }
    return secret;
}

export function passwordFingerprint(passwordHash: string): string {
    return createHash("sha256").update(passwordHash).digest("hex").slice(0, 32);
}

export function signSessionToken(
    user: { id: string; email: string; role: string; password: string },
    options: { remember?: boolean } = {},
): string {
    const days = options.remember
        ? securityConfig.session.rememberDays
        : securityConfig.session.sessionDays;

    return jwt.sign(
        {
            id: user.id,
            email: user.email,
            role: user.role,
            pwd: passwordFingerprint(user.password),
        },
        jwtSecret(),
        {
            algorithm: securityConfig.session.algorithm,
            expiresIn: Math.max(1, days) * 24 * 60 * 60,
            issuer: securityConfig.session.issuer,
            audience: securityConfig.session.audience,
            jwtid: crypto.randomUUID(),
        },
    );
}

/**
 * Verifies signature, algorithm and expiry. Legacy tokens without issuer /
 * audience are still accepted for the migration window.
 */
export function verifySessionToken(token: string): SessionClaims | null {
    try {
        const payload = jwt.verify(token, jwtSecret(), {
            algorithms: [securityConfig.session.algorithm],
            clockTolerance: securityConfig.session.clockToleranceSeconds,
        });

        if (typeof payload === "string" || !payload) return null;

        const claims = payload as SessionClaims;
        if (typeof claims.id !== "string" || !claims.id) return null;

        // Reject tokens that carry a mismatched issuer/audience. Tokens issued
        // before issuer support have neither and remain valid until expiry.
        if (claims.iss && claims.iss !== securityConfig.session.issuer) return null;
        if (claims.aud) {
            const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
            if (!audiences.includes(securityConfig.session.audience)) return null;
        }

        return claims;
    } catch {
        return null;
    }
}

/** Constant-time comparison of the password fingerprint. */
export function sessionMatchesPassword(
    claims: SessionClaims,
    currentPasswordHash: string,
): boolean {
    if (!claims.pwd) return true; // legacy token — accepted until expiry
    try {
        const expected = Buffer.from(passwordFingerprint(currentPasswordHash), "utf8");
        const actual = Buffer.from(claims.pwd, "utf8");
        return expected.length === actual.length && timingSafeEqual(expected, actual);
    } catch {
        return false;
    }
}

export function sessionCookieOptions(remember: boolean) {
    const maxAge = Math.max(1, securityConfig.session.rememberDays) * 24 * 60 * 60;

    return {
        httpOnly: true,
        secure: securityConfig.isProduction,
        sameSite: "lax" as const,
        path: "/",
        priority: "high" as const,
        ...(remember ? { maxAge } : {}),
    };
}

export function clearSessionCookieOptions() {
    return {
        httpOnly: true,
        secure: securityConfig.isProduction,
        sameSite: "lax" as const,
        path: "/",
    };
}
