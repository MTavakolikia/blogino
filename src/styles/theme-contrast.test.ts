import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8");

function token(selector: ":root" | ".dark", name: string): string {
    const escaped = selector.replace(".", "\\.");
    const block = css.match(
        new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`),
    );
    const match = block?.[1].match(
        new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`),
    );
    if (!match) throw new Error(`Missing --${name} in ${selector}`);
    return `${match[1]} ${match[2]} ${match[3]}`;
}

function hslToHex(hsl: string): string {
    const [hue, s, l] = hsl.split(" ").map(parseFloat);
    const sat = s / 100;
    const light = l / 100;
    const c = (1 - Math.abs(2 * light - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light - c / 2;
    const [r, g, b] =
        hue < 60 ? [c, x, 0]
        : hue < 120 ? [x, c, 0]
        : hue < 180 ? [0, c, x]
        : hue < 240 ? [0, x, c]
        : hue < 300 ? [x, 0, c]
        : [c, 0, x];
    return `#${[r, g, b]
        .map((value) => Math.round((value + m) * 255).toString(16).padStart(2, "0"))
        .join("")}`;
}

function contrast(a: string, b: string): number {
    const luminance = (hex: string) => {
        const [r, g, blue] = hex
            .replace("#", "")
            .match(/../g)!
            .map((part) => parseInt(part, 16) / 255)
            .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
    };
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
}

const AA = 4.5;

describe("ocean theme contrast", () => {
    it("keeps light-mode ocean accents readable on paper", () => {
        const primary = hslToHex(token(":root", "primary"));
        const foreground = hslToHex(token(":root", "primary-foreground"));
        const background = hslToHex(token(":root", "background"));

        expect(contrast(primary, background)).toBeGreaterThanOrEqual(AA);
        expect(contrast(foreground, primary)).toBeGreaterThanOrEqual(AA);
    });

    it("keeps dark-mode sea-glass accents readable on charcoal", () => {
        const primary = hslToHex(token(".dark", "primary"));
        const foreground = hslToHex(token(".dark", "primary-foreground"));
        const background = hslToHex(token(".dark", "background"));
        const card = hslToHex(token(".dark", "card"));

        expect(contrast(primary, background)).toBeGreaterThanOrEqual(AA);
        expect(contrast(primary, card)).toBeGreaterThanOrEqual(AA);
        expect(contrast(foreground, primary)).toBeGreaterThanOrEqual(AA);
    });
});
