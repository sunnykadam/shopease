// Better Auth: email + password accounts with database-backed sessions.
// Its endpoints live under /api/auth/* (sign-up, sign-in, sign-out, get-session,
// list-sessions, revoke-session, change-password, …). Docs: https://www.better-auth.com/docs

import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { fromNodeHeaders } from 'better-auth/node';
import { pool } from './db.js';

const isProd = !process.argv.includes('--dev');

if (isProd && !process.env.BETTER_AUTH_SECRET) {
  console.error('BETTER_AUTH_SECRET is not set. Generate one with: openssl rand -base64 32');
  process.exit(1);
}

const DAY = 60 * 60 * 24;

export const auth = betterAuth({
  appName: 'ShopEase',
  // Public URL of the app, e.g. https://shop.example.com. Used for cookies and the origin (CSRF) check.
  // On Render, RENDER_EXTERNAL_URL (https://<service>.onrender.com) is set automatically.
  baseURL: process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: pool,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true, // signing up also signs you in
  },

  session: {
    expiresIn: 7 * DAY, // sessions last a week…
    updateAge: DAY, // …and are extended at most once a day while you keep using the site
    // freshAge stays at Better Auth's default (1 day): listing sessions requires a sign-in
    // within that window. Left off on purpose: a cookie cache would keep revoked sessions working until it expired.
    cookieCache: { enabled: false },
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    // Slow down password guessing.
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 5 },
      '/change-password': { window: 60, max: 5 },
    },
  },

  // Which request header holds the visitor's IP (for rate limiting and the sessions list).
  // Default: X-Forwarded-For, trusted only when it holds a single address. If the server logs
  // "Rate limiting could not determine a client IP", set IP_ADDRESS_HEADER to the header your
  // host's proxy sets and that visitors can't forge, and/or TRUSTED_PROXIES to its CIDR ranges.
  advanced: {
    ipAddress: {
      ...(process.env.IP_ADDRESS_HEADER && {
        ipAddressHeaders: process.env.IP_ADDRESS_HEADER.split(',').map((h) => h.trim().toLowerCase()),
      }),
      ...(process.env.TRUSTED_PROXIES && {
        trustedProxies: process.env.TRUSTED_PROXIES.split(',').map((p) => p.trim()),
      }),
    },
  },
  // Cookies are marked Secure automatically when baseURL is https.
});

/** Creates or updates Better Auth's tables (user, session, account, verification). */
export async function migrateAuth() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    const tables = [...new Set([...toBeCreated, ...toBeAdded].map((t) => t.table))];
    console.log(`Auth tables migrated: ${tables.join(', ')}`);
  }
}

/** The signed-in user for this request, or null. */
export async function getUser(req) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  return session?.user ?? null;
}
