import argon2 from "argon2";
import bcrypt from "bcryptjs";

/**
 * Password hashing.
 *
 * New hashes use Argon2id with the OWASP-recommended parameters
 * (19 MiB memory, 2 iterations, 1 lane). Existing bcrypt hashes are still
 * accepted so nobody is locked out; `verifyLoginPassword` reports when a
 * legacy hash should be upgraded and the login route rewrites it transparently.
 */

const ARGON2_OPTIONS = {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
} as const;

/**
 * A real Argon2id hash of a throwaway value. Verifying against it when the
 * account does not exist keeps the "unknown email" and "wrong password"
 * timings comparable.
 */
export const DUMMY_PASSWORD_HASH =
    "$argon2id$v=19$m=19456,p=1,t=2$g2batYerZLv5RwkNnJ+ssw$cmk+Ap1LVoeTVd0PbjJVwTGH1INBotbpPSUkc6Aoj1k";

const ARGON2_PREFIX = "$argon2";
const BCRYPT_PREFIX = /^\$2[aby]\$/;

export const hashPassword = async (password: string): Promise<string> => {
    return argon2.hash(password, ARGON2_OPTIONS);
};

export const verifyPassword = async (
    password: string,
    hashedPassword: string,
): Promise<boolean> => {
    if (!hashedPassword) return false;

    try {
        if (hashedPassword.startsWith(ARGON2_PREFIX)) {
            return await argon2.verify(hashedPassword, password);
        }

        if (BCRYPT_PREFIX.test(hashedPassword)) {
            return await bcrypt.compare(password, hashedPassword);
        }
    } catch {
        // Malformed hash in the database — treat as a failed verification.
        return false;
    }

    return false;
};

/** True when a stored hash should be replaced with a fresh Argon2id hash. */
export function needsPasswordRehash(hashedPassword: string): boolean {
    return !hashedPassword.startsWith("$argon2id$");
}

/**
 * Login-specific verification that also equalises timing for unknown
 * accounts. Returns whether the password matched (only possible for a real
 * account) and whether the stored hash is a legacy algorithm.
 */
export async function verifyLoginPassword(
    password: string,
    hashedPassword: string | null | undefined,
): Promise<{ matches: boolean; needsRehash: boolean }> {
    const target = hashedPassword ?? DUMMY_PASSWORD_HASH;
    const verified = await verifyPassword(password, target);

    if (!hashedPassword) return { matches: false, needsRehash: false };

    return {
        matches: verified,
        needsRehash: verified && needsPasswordRehash(hashedPassword),
    };
}
