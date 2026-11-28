// Better Auth client. Same origin as the API, so it talks to /api/auth by default
// and the session lives in an httpOnly cookie that JavaScript can't read.
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient();
export const { useSession, signIn, signUp, signOut } = authClient;

/** Only allow redirects to paths on this site (blocks `?next=https://evil.example`). */
export function safeNext(next, fallback = '/') {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
    ? next
    : fallback;
}
