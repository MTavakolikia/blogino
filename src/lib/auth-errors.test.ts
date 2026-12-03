import { describe, expect, it } from "vitest";

import { authErrorMessage, classifyAuthError } from "./auth-errors";

describe("classifyAuthError", () => {
    it("uses machine-readable codes before status codes", () => {
        expect(classifyAuthError({ status: 401, code: "INACTIVE" })).toBe("inactive");
        expect(classifyAuthError({ status: 401, code: "USER_EXISTS" })).toBe("exists");
        expect(classifyAuthError({ code: "EXPIRED_TOKEN" })).toBe("expired-token");
        expect(classifyAuthError({ code: "RATE_LIMITED" })).toBe("rate-limited");
    });

    it("maps common HTTP statuses to friendly categories", () => {
        expect(classifyAuthError({ status: 400 })).toBe("validation");
        expect(classifyAuthError({ status: 404 })).toBe("credentials");
        expect(classifyAuthError({ status: 429 })).toBe("rate-limited");
        expect(classifyAuthError({ status: 503 })).toBe("server");
    });

    it("never exposes raw error text", () => {
        const raw = new Error("PrismaClientKnownRequestError: unique constraint");
        expect(classifyAuthError(raw)).toBe("network");
        expect(authErrorMessage("server")).not.toContain("Prisma");
    });
});
