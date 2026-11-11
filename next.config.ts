import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    devIndicators: false,
    reactStrictMode: true,
    experimental: {
        // In development the page waits for React's debug data, which arrives
        // only on the first hot-reload connection. A fresh tab can drop that
        // connection while it opens, and then the page never starts: it stays
        // on "Loading audio…" and nothing responds. Without the channel, the
        // page starts as usual and only loses some extra dev-time detail.
        reactDebugChannel: false,
    },
};

export default nextConfig;
