import { createHash, randomBytes } from "node:crypto";

/**
 * Reset tokens are only ever stored hashed (SHA-256). The raw token exists in
 * the reset link and nowhere else, so a leaked database row cannot be used.
 */
export function createResetToken(): { token: string; hash: string } {
    const token = randomBytes(32).toString("base64url");
    return { token, hash: hashResetToken(token) };
}

export function hashResetToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // one hour
