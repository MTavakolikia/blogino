import type { NextConfig } from "next";

import { staticSecurityHeaders } from "./src/lib/security/headers";

const securityHeaders = Object.entries(staticSecurityHeaders()).map(
    ([key, value]) => ({ key, value }),
);

const nextConfig: NextConfig = {
    // Never advertise the framework version.
    poweredByHeader: false,

    // Native/server-only packages must not be bundled by the server compiler.
    serverExternalPackages: ["argon2", "ioredis", "bcrypt", "pg"],

    images: {
        // Only the domains the app actually renders. `https:` wildcards are
        // intentionally not allowed in the optimizer.
        remotePatterns: [
            {
                protocol: "https",
                hostname: "loremflickr.com",
                pathname: "/**",
            },
            {
                protocol: "https",
                hostname: "*.public.blob.vercel-storage.com",
                pathname: "/**",
            },
        ],
    },

    async headers() {
        return [
            {
                // Defense in depth: the proxy also sets these, but static
                // assets and error pages never pass through it.
                source: "/:path*",
                headers: securityHeaders,
            },
            {
                // Authenticated API responses must never enter a shared cache.
                source: "/api/:path*",
                headers: [
                    {
                        key: "Cache-Control",
                        value: "private, no-store, max-age=0",
                    },
                ],
            },
            {
                // Dashboard HTML is per-user.
                source: "/dashboard/:path*",
                headers: [
                    {
                        key: "Cache-Control",
                        value: "private, no-store, max-age=0",
                    },
                ],
            },
        ];
    },
};

export default nextConfig;
