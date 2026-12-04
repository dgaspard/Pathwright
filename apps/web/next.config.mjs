import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Share the repo-root .env with the web app (Node >= 20.12). Existing env vars win.
try {
  process.loadEnvFile(resolve(dirname(fileURLToPath(import.meta.url)), '../../.env'));
} catch {
  /* no .env: defaults below apply */
}

const apiTarget = process.env.API_INTERNAL_URL || 'http://localhost:4000';

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@pathwright/shared'],
  // The browser calls NEXT_PUBLIC_API_URL + /api/*; Next proxies that to the backend (no CORS needed).
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiTarget}/:path*` }];
  },
};

export default nextConfig;
