import { beforeAll, describe, expect, it } from "vitest";

import {
    passwordFingerprint,
    sessionMatchesPassword,
    signSessionToken,
    verifySessionToken,
    type SessionClaims,
} from "./session";

const USER = {
    id: "clx1a2b3c4d5e6f7g8h9i0j1",
    email: "ada@example.com",
    role: "AUTHOR",
    password: "$argon2id$v=19$m=19456,p=1,t=2$hash$digest",
};

beforeAll(() => {
    process.env.JWT_SECRET ??= "test-only-secret-with-enough-entropy-123456";
});

describe("signSessionToken / verifySessionToken", () => {
    it("round-trips the user claims", () => {
        const token = signSessionToken(USER);
        const claims = verifySessionToken(token);

        expect(claims).not.toBeNull();
        expect(claims?.id).toBe(USER.id);
        expect(claims?.email).toBe(USER.email);
        expect(claims?.role).toBe(USER.role);
        expect(claims?.pwd).toBe(passwordFingerprint(USER.password));
    });

    it("mints a unique jti per token (rotation)", () => {
        const first = verifySessionToken(signSessionToken(USER));
        const second = verifySessionToken(signSessionToken(USER));
        expect(first?.jti).not.toBe(second?.jti);
    });

    it("sets an issuer and audience", () => {
        const claims = verifySessionToken(signSessionToken(USER));
        expect(claims?.iss).toBe("blogino");
        expect(claims?.aud).toBe("blogino-web");
    });

    it("rejects a tampered payload", () => {
        const token = signSessionToken(USER);
        const [header, , signature] = token.split(".");
        const forged = `${header}.${Buffer.from(
            JSON.stringify({ ...USER, id: "someone-else", role: "ADMIN" }),
        ).toString("base64url")}.${signature}`;

        expect(verifySessionToken(forged)).toBeNull();
    });

    it("rejects a token signed with a different secret", () => {
        const token = signSessionToken(USER);
        process.env.JWT_SECRET = "a-different-secret-that-is-long-enough";
        expect(verifySessionToken(token)).toBeNull();
        process.env.JWT_SECRET = "test-only-secret-with-enough-entropy-123456";
    });

    it("rejects malformed tokens", () => {
        expect(verifySessionToken("")).toBeNull();
        expect(verifySessionToken("not-a-jwt")).toBeNull();
        expect(verifySessionToken("a.b.c")).toBeNull();
    });
});

describe("sessionMatchesPassword", () => {
    const claims: SessionClaims = {
        id: USER.id,
        email: USER.email,
        role: USER.role,
        pwd: passwordFingerprint(USER.password),
    };

    it("matches the password hash the token was minted with", () => {
        expect(sessionMatchesPassword(claims, USER.password)).toBe(true);
    });

    it("rejects after the password changes", () => {
        expect(sessionMatchesPassword(claims, `${USER.password}-rotated`)).toBe(false);
    });

    it("accepts legacy tokens without a fingerprint", () => {
        expect(sessionMatchesPassword({ ...claims, pwd: undefined }, "anything")).toBe(true);
    });

    it("rejects a malformed fingerprint", () => {
        expect(sessionMatchesPassword({ ...claims, pwd: "short" }, USER.password)).toBe(false);
    });
});
