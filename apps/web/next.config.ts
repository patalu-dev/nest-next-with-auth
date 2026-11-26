import type { NextConfig } from 'next';

const apiTarget = process.env.API_PROXY_TARGET || 'http://localhost:4000';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Same-origin /api in dev: browser cookies + CSRF work exactly like the
    // production nginx setup, without CORS.
    return [
      {
        source: '/api/:path*',
        destination: `${apiTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
