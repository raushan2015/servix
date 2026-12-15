// Author: RAUSHAN KUMAR CHAUDHARY
import { execSync } from 'node:child_process';
import type { NextConfig } from 'next';

/** App version = latest auto-tag (see .github/workflows/auto-tag.yml). */
function appVersion(): string {
  if (process.env.APP_VERSION) return process.env.APP_VERSION;
  try {
    return execSync("git describe --tags --abbrev=0 --match 'v[0-9]*'", { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'v1.0.0';
  }
}

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3221';

const config: NextConfig = {
  transpilePackages: ['@servix/ui'],
  poweredByHeader: false,
  devIndicators: false,
  // Next 16 blocks dev assets for non-localhost hosts; list LAN/Tailscale hosts in DEV_ORIGINS.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? '').split(',').map((h) => h.trim()).filter(Boolean),
  env: { NEXT_PUBLIC_APP_VERSION: appVersion(), NEXT_PUBLIC_DEV_API_PORT: process.env.DEV_API_PORT ?? '' },
  // The proxy below gives up after 30 s by default and answers a bare "Internal Server Error", while the API
  // goes on: formatting a drive, a restore or an image pull take minutes (the API's own limit is 11).
  experimental: { proxyTimeout: 12 * 60_000 },
  // The browser only talks to this origin; /api/* is proxied to the NestJS API
  // so Better Auth cookies stay first-party.
  // Pages of a panel that can do anything on the server are never shown inside another site's frame, and a
  // browser does not guess file types. (Answers of the API carry their own headers.)
  async headers() {
    return [
      {
        source: '/((?!api/).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }];
  },
};

export default config;
