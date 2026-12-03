/**
 * Signals "the database is unreachable" to the nearest error boundary.
 *
 * Server code calls `serviceUnavailable()` instead of throwing a driver error:
 * the App Router only forwards an error's message to the boundary, and a
 * Prisma error message must never reach a reader. The boundary turns this
 * sentinel into the 503 design, while the original error is logged server-side.
 */
export const SERVICE_UNAVAILABLE_MESSAGE = "SERVICE_UNAVAILABLE";

export class ServiceUnavailableError extends Error {
    constructor() {
        super(SERVICE_UNAVAILABLE_MESSAGE);
        this.name = "ServiceUnavailableError";
    }
}

export function serviceUnavailable(): never {
    throw new ServiceUnavailableError();
}
