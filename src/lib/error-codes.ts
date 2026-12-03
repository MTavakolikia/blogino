/**
 * Client-safe error markers.
 *
 * The App Router only forwards an error's `message` and `digest` to an error
 * boundary, so a server-side outage is signalled with a sentinel message
 * instead of a class name. Nothing here reveals anything technical to a reader.
 */
export const SERVICE_UNAVAILABLE_MESSAGE = "SERVICE_UNAVAILABLE";

export function isServiceUnavailable(error: { message?: string } | null | undefined): boolean {
    return error?.message === SERVICE_UNAVAILABLE_MESSAGE;
}
