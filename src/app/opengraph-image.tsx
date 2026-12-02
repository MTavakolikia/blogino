import { ImageResponse } from "next/og";

import { getSiteUrl } from "@/lib/seo";

/**
 * Default Open Graph image for pages that don't provide one (home, about,
 * contact, ...). Posts with a cover image set their own `og:image` in
 * metadata, so this only fills the gap.
 */
export const metadataBase = new URL(getSiteUrl());
export const alt = "Blogino — modern articles on technology, programming, design and business";
export const size = {
    width: 1200,
    height: 630,
};
export const contentType = "image/png";

export default async function Image() {
    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    padding: "80px",
                    background: "linear-gradient(135deg, #0a0a0a 0%, #171717 55%, #1e1b4b 100%)",
                    color: "#fafafa",
                    fontFamily: "sans-serif",
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
                    <div
                        style={{
                            width: "56px",
                            height: "56px",
                            borderRadius: "14px",
                            background: "#6366f1",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "30px",
                            fontWeight: 700,
                        }}
                    >
                        B
                    </div>
                    <div style={{ fontSize: "40px", fontWeight: 700, letterSpacing: "-1px" }}>
                        Blogino
                    </div>
                </div>

                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            fontSize: "72px",
                            fontWeight: 800,
                            letterSpacing: "-2px",
                            lineHeight: 1.1,
                        }}
                    >
                        <span>Read the ideas that</span>
                        <span>shape the web.</span>
                    </div>
                    <div
                        style={{
                            marginTop: "24px",
                            fontSize: "32px",
                            color: "#d4d4d8",
                        }}
                    >
                        In-depth articles on technology, programming, design and
                        business.
                    </div>
                </div>

                <div style={{ fontSize: "28px", color: "#a5a5a5" }}>
                    blogino · fresh ideas, every week
                </div>
            </div>
        ),
        {
            ...size,
        },
    );
}
