import { describe, expect, it } from "vitest";

import {
    isPostStatus,
    postStatus,
    statusFilter,
    type PostStatus,
} from "./post-status";

describe("postStatus", () => {
    it("derives DRAFT from an untouched unpublished post", () => {
        expect(postStatus({ published: false, reviewRequestedAt: null })).toBe("DRAFT");
    });

    it("derives IN_REVIEW from a submitted draft", () => {
        expect(
            postStatus({ published: false, reviewRequestedAt: new Date() }),
        ).toBe("IN_REVIEW");
    });

    it("derives PUBLISHED even when review metadata is present", () => {
        expect(postStatus({ published: true, reviewRequestedAt: new Date() })).toBe(
            "PUBLISHED",
        );
    });
});

describe("statusFilter", () => {
    const expected: Record<PostStatus, Record<string, unknown>> = {
        PUBLISHED: { published: true },
        IN_REVIEW: { published: false, reviewRequestedAt: { not: null } },
        DRAFT: { published: false, reviewRequestedAt: null },
    };

    for (const status of ["DRAFT", "IN_REVIEW", "PUBLISHED"] as const) {
        it(`maps ${status} to its Prisma where fragment`, () => {
            expect(statusFilter(status)).toEqual(expected[status]);
        });
    }
});

describe("isPostStatus", () => {
    it("accepts only supported statuses", () => {
        expect(isPostStatus("DRAFT")).toBe(true);
        expect(isPostStatus("IN_REVIEW")).toBe(true);
        expect(isPostStatus("PUBLISHED")).toBe(true);
        expect(isPostStatus("ARCHIVED")).toBe(false);
        expect(isPostStatus(undefined)).toBe(false);
    });
});
