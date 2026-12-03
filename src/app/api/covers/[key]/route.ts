function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function hash(value: string): number {
    let result = 0;
    for (let index = 0; index < value.length; index += 1) {
        result = (result * 31 + value.charCodeAt(index)) >>> 0;
    }
    return result;
}

/**
 * Deterministic, local editorial cover artwork.
 *
 * Seeded articles point at a third-party image host that is not always
 * reachable. This endpoint keeps every story visually represented without
 * introducing another external dependency — the key is derived from the post,
 * so the same article always gets the same cover.
 */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ key: string }> },
) {
    const { key } = await params;
    let label = "Blogino";
    try {
        label = decodeURIComponent(key);
    } catch {
        // Keep the default label for malformed paths.
    }

    const safeLabel = escapeXml(label.slice(0, 60));
    const seed = hash(label);
    const hue = 178 + (seed % 16); // ocean family, never neon
    const light = 26 + (seed % 9);
    const initials = escapeXml(
        label
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((word) => word[0]?.toUpperCase() ?? "")
            .join("") || "B",
    );

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" role="img" aria-label="${safeLabel}">
  <rect width="1200" height="675" fill="#F3F0E8"/>
  <rect x="26" y="26" width="1148" height="623" fill="none" stroke="hsl(${hue} 30% 78%)" stroke-width="2"/>
  <g stroke="hsl(${hue} 28% 84%)" stroke-width="1" opacity="0.9">
    <path d="M0 168 H1200 M0 337 H1200 M0 506 H1200"/>
    <path d="M300 0 V675 M600 0 V675 M900 0 V675"/>
  </g>
  <circle cx="960" cy="180" r="150" fill="hsl(${hue} 40% ${light}%)" opacity="0.10"/>
  <circle cx="240" cy="520" r="190" fill="hsl(${hue} 40% ${light}%)" opacity="0.07"/>
  <text x="78" y="330" font-family="Georgia, 'Times New Roman', serif" font-size="230" font-weight="600" fill="hsl(${hue} 45% ${light}%)" opacity="0.9">${initials}</text>
  <rect x="80" y="410" width="92" height="4" fill="hsl(${hue} 45% ${light}%)"/>
  <text x="80" y="470" font-family="Georgia, 'Times New Roman', serif" font-size="34" fill="#242424">${safeLabel}</text>
  <text x="80" y="590" font-family="Arial, sans-serif" font-size="17" letter-spacing="5" fill="#777777">BLOGINO · EDITORIAL</text>
</svg>`;

    return new Response(svg, {
        headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=31536000, immutable",
        },
    });
}
