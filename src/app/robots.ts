import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
    const baseUrl = getSiteUrl();
    return {
        rules: {
            userAgent: "*",
            allow: "/",
            disallow: ["/dashboard", "/api/", "/login", "/register", "/reset-password"],
        },
        sitemap: `${baseUrl}/sitemap.xml`,
    };
}
