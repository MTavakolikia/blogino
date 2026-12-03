import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";

/**
 * Typed site settings backed by the `SiteSetting` table.
 *
 * Every key here is read by real code — there are no decorative switches. The
 * dashboard writes them, and the surfaces that depend on them (metadata,
 * registration, comments, pagination, the theme default) read them.
 */

export const SETTING_DEFAULTS = {
    siteName: "Blogino",
    siteTagline: "An independent magazine",
    seoDescription:
        "In-depth articles on technology, programming, design, business and science — written to be read, not skimmed.",
    articlesPerPage: 12,
    commentsRequireApproval: true,
    registrationOpen: true,
    defaultTheme: "light",
} as const;

export type SiteSettings = {
    siteName: string;
    siteTagline: string;
    seoDescription: string;
    articlesPerPage: number;
    commentsRequireApproval: boolean;
    registrationOpen: boolean;
    defaultTheme: "light" | "dark";
};

type SettingKey = keyof SiteSettings;

const DEFAULTS: SiteSettings = { ...SETTING_DEFAULTS };

function parse<K extends SettingKey>(key: K, raw: string): SiteSettings[K] {
    switch (key) {
        case "articlesPerPage": {
            const parsed = Number.parseInt(raw, 10);
            return (Number.isFinite(parsed) && parsed >= 1 && parsed <= 60
                ? parsed
                : DEFAULTS.articlesPerPage) as SiteSettings[K];
        }
        case "commentsRequireApproval":
        case "registrationOpen":
            return (raw === "true") as SiteSettings[K];
        case "defaultTheme":
            return ((raw === "dark" ? "dark" : "light") as SiteSettings[K]);
        default:
            return raw as SiteSettings[K];
    }
}

/** Reads all settings, falling back to defaults for missing keys. */
export async function getSettings(): Promise<SiteSettings> {
    const rows = await prisma.siteSetting.findMany();
    const settings: SiteSettings = { ...DEFAULTS };

    for (const row of rows) {
        const key = row.key as SettingKey;
        if (key in DEFAULTS) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (settings as any)[key] = parse(key, row.value);
        }
    }

    return settings;
}

/**
 * Settings lookup that never throws: layouts use this so a database outage
 * degrades to defaults instead of taking down every page.
 */
export async function getSettingsSafe(): Promise<SiteSettings> {
    try {
        return await getSettings();
    } catch (error) {
        if (isDatabaseUnavailableError(error)) {
            console.error("[settings] database unavailable, using defaults");
        } else {
            console.error("[settings] failed to load settings", error);
        }
        return { ...DEFAULTS };
    }
}

export const SETTING_KEYS = Object.keys(DEFAULTS) as SettingKey[];

export type SettingsPatch = Partial<Record<SettingKey, string | number | boolean>>;

/**
 * Persists a validated subset of settings and records who changed what.
 * Returns the full settings after the update.
 */
export async function updateSettings(
    patch: SettingsPatch,
    updatedById: string,
): Promise<SiteSettings> {
    const entries = Object.entries(patch).filter(([key]) =>
        (SETTING_KEYS as string[]).includes(key),
    );

    await prisma.$transaction(
        entries.map(([key, value]) =>
            prisma.siteSetting.upsert({
                where: { key },
                create: {
                    key,
                    value: String(value),
                    updatedById,
                },
                update: {
                    value: String(value),
                    updatedById,
                },
            }),
        ),
    );

    return getSettings();
}
