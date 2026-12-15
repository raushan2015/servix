// Author: RAUSHAN KUMAR CHAUDHARY
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { passkey } from '@better-auth/passkey';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { bearer, twoFactor } from 'better-auth/plugins';
import type { PrismaClient } from '@servix/database';

export interface AuthOptions {
  prisma: PrismaClient;
  secret: string;
  /** Public origin the browser uses (the web app), e.g. http://localhost:3210 */
  baseURL: string;
  trustedOrigins: string[];
  env?: Record<string, string | undefined>;
  /** Called after every successful sign-in (session created). */
  onSignIn?: (session: { userId: string; ipAddress?: string | null; userAgent?: string | null }) => Promise<void>;
  /** Called when a user turns two-factor authentication on (after confirming a code) or off. */
  onTwoFactorChange?: (change: { userId: string; enabled: boolean }) => Promise<void>;
  /**
   * Wrong passwords counted per account, whatever address they come from (an address can be made up, an account
   * cannot): `locked` is asked before a password is checked, `failed` and `passed` say how the check went.
   */
  signInAttempts?: { locked: (email: string) => Promise<boolean>; failed: (email: string, from: { ipAddress: string | null }) => Promise<void>; passed: (email: string) => Promise<void> };
  /** Called when a user registers or removes a passkey. */
  onPasskeyChange?: (change: { userId: string; added: boolean; name: string | null }) => Promise<void>;
}

/**
 * The Origin the Servix phone apps send. A browser never sends it (a page's origin is http or https), so it is no
 * way into a browser's cookies; the apps need it for the one step of signing in that keeps a cookie: the code of
 * two-factor authentication, asked between the password and the session.
 */
export const APP_ORIGIN = 'servix://app';

/**
 * Domain passkeys are bound to (WebAuthn relying party). Browsers allow
 * passkeys only in a secure context — HTTPS, or http://localhost — and only
 * on this domain or its subdomains.
 */
export function passkeyRpId(env: Record<string, string | undefined>, baseURL: string): string {
  return env.PASSKEY_RP_ID?.trim() || new URL(baseURL).hostname;
}

function social(env: Record<string, string | undefined>, prefix: string) {
  const clientId = env[`${prefix}_CLIENT_ID`];
  const clientSecret = env[`${prefix}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

/** SSO buttons on the Login page are enabled only for providers configured here. */
export function enabledSocialProviders(env: Record<string, string | undefined> = process.env) {
  return {
    google: !!social(env, 'GOOGLE'),
    microsoft: !!social(env, 'MICROSOFT'),
    github: !!social(env, 'GITHUB'),
  };
}

const signInEmail = (body: unknown): string | null => {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email.length <= 320 ? email.trim().toLowerCase() : null;
};

export function createAuth({ prisma, secret, baseURL, trustedOrigins, env = process.env, onSignIn, onTwoFactorChange, onPasskeyChange, signInAttempts }: AuthOptions) {
  const google = social(env, 'GOOGLE');
  const microsoft = social(env, 'MICROSOFT');
  const github = social(env, 'GITHUB');

  return betterAuth({
    appName: 'Servix',
    secret,
    baseURL,
    basePath: '/api/auth',
    trustedOrigins: [...trustedOrigins, APP_ORIGIN],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // Accounts are created through POST /api/v1/onboarding/register (user + organization).
      disableSignUp: false,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    socialProviders: {
      ...(google && { google }),
      ...(microsoft && { microsoft: { ...microsoft, tenantId: 'common' } }),
      ...(github && { github }),
    },
    // Authenticator app (TOTP) + one-time backup codes; enrolment from Profile › Security,
    // a second step on the Login page once enabled.
    plugins: [
      twoFactor({ issuer: 'Servix', backupCodeOptions: { amount: 10, length: 10 } }),
      // Passwordless sign-in with a passkey (security key, phone, Touch ID, Windows Hello…).
      passkey({ rpID: passkeyRpId(env, baseURL), rpName: 'Servix', origin: [...new Set([baseURL, ...trustedOrigins])] }),
      // The phone apps: a sign-in answers with the session in the header `set-auth-token` (taken away again for
      // browsers, see sessionTokenForApps), and the app sends it as `Authorization: Bearer …`. Only that signed
      // form is taken: the bare token a session's own JSON shows is no key.
      bearer({ requireSignature: true }),
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email' || !signInAttempts) return;
        const email = signInEmail(ctx.body);
        if (email && (await signInAttempts.locked(email).catch(() => false))) throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many wrong passwords. Try again in 10 minutes.' });
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-in/email' && signInAttempts) {
          const email = signInEmail(ctx.body);
          const r = ctx.context.returned;
          const failed = r instanceof Error || (!!r && typeof r === 'object' && 'statusCode' in r);
          // The address as the request names it: written down beside the try, and no more trusted than that.
          const ipAddress = ctx.headers?.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 64) || null;
          if (email) await (failed ? signInAttempts.failed(email, { ipAddress }) : signInAttempts.passed(email)).catch(() => undefined);
          return;
        }
        const added = ctx.path === '/passkey/verify-registration';
        if (!added && ctx.path !== '/passkey/delete-passkey') return;
        const userId = ctx.context.session?.user.id ?? ctx.context.newSession?.user.id;
        // Failures come back as an APIError (an Error with a statusCode); success is the endpoint's JSON.
        const r = ctx.context.returned;
        const ok = !(r instanceof Error) && !(r && typeof r === 'object' && 'statusCode' in r);
        if (userId && ok) await onPasskeyChange?.({ userId, added, name: added ? ((ctx.body as { name?: string } | undefined)?.name ?? null) : null }).catch(() => undefined);
      }),
    },
    rateLimit: { enabled: true, window: 60, max: 100 },
    // The API is only reachable through the web app's proxy, which sets X-Forwarded-For.
    advanced: {
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
      // Ids come from the database like every other table's (UUIDv7, schema.prisma), not from Better Auth's own generator.
      database: { generateId: false },
    },
    databaseHooks: {
      user: {
        update: {
          // Only writes that set the flag (enrolment confirmed / disabled) — not every sign-in check.
          before: async (data, ctx) => {
            if (typeof data.twoFactorEnabled === 'boolean' && ctx) (ctx as unknown as { servixTwoFactor?: boolean }).servixTwoFactor = data.twoFactorEnabled;
          },
          after: async (user, ctx) => {
            const enabled = (ctx as unknown as { servixTwoFactor?: boolean } | null)?.servixTwoFactor;
            if (typeof enabled === 'boolean') await onTwoFactorChange?.({ userId: user.id, enabled }).catch(() => undefined);
          },
        },
      },
      session: {
        create: {
          after: async (session) => {
            await onSignIn?.(session).catch(() => undefined);
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Sign-in's answer without the session token in a header, unless it goes to a phone app. A browser keeps its
 * session in a cookie that its pages cannot read; the same token in a header would be theirs to read. A browser
 * says where a request comes from (Sec-Fetch-Site, which a page cannot leave out, and Origin); an app sends
 * neither, or APP_ORIGIN.
 */
export function sessionTokenForApps(request: Request, response: Response): Response {
  const origin = request.headers.get('origin');
  const browser = request.headers.has('sec-fetch-site') || (!!origin && origin !== APP_ORIGIN);
  if (!browser || !response.headers.has('set-auth-token')) return response;
  const headers = new Headers(response.headers);
  headers.delete('set-auth-token');
  const exposed = (headers.get('access-control-expose-headers') ?? '').split(',').map((h) => h.trim()).filter((h) => h && h.toLowerCase() !== 'set-auth-token');
  if (exposed.length) headers.set('access-control-expose-headers', exposed.join(', '));
  else headers.delete('access-control-expose-headers');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
