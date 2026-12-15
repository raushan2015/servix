// Author: RAUSHAN KUMAR CHAUDHARY
import type { PanelInfo } from '@servix/types';
import { ApiError, updateTokenFromHeaders } from './api';
import { appFetch } from './app-fetch';
import { t } from './i18n';
import { deleteServerToken, getServerById, getServerToken, removeServerRecord, setServerToken } from './servers';

/**
 * Phone app authentication (MOBILE-SYSTEM-DESIGN §2.1, §3 and apps/api/test/phone-apps.e2e.ts):
 * - GET /api/v1/panel without signing in
 * - POST /api/auth/sign-in/email with Origin: servix://app and credentials: 'omit'
 * - POST /api/auth/two-factor/verify-totp (or verify-backup-code) with Origin: servix://app, credentials: 'omit', and Cookie sent by hand
 * - Session token read from `set-auth-token` header and kept in expo-secure-store
 * - POST /api/auth/sign-out with Origin: servix://app, credentials: 'omit', and Authorization: Bearer <token>
 */

export const APP_ORIGIN = 'servix://app';

export type ProbeErrorKind = 'NOT_SERVIX_PANEL' | 'UNREACHABLE';

export class PanelProbeError extends Error {
  constructor(
    public kind: ProbeErrorKind,
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = 'PanelProbeError';
  }
}

/**
 * Checks whether an address is a Servix panel (`GET /api/v1/panel`, no sign-in).
 */
export async function probePanel(
  baseAddress: string,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<PanelInfo> {
  const cleanUrl = baseAddress.replace(/\/+$/, '');
  let res: Response;
  try {
    res = await appFetch(`${cleanUrl}/api/v1/panel`, {
      method: 'GET',
      credentials: 'omit',
      headers: { accept: 'application/json' },
      signal: options?.signal,
      timeoutMs: options?.timeoutMs ?? 10_000,
    });
  } catch (err) {
    if (options?.signal?.aborted) {
      throw new PanelProbeError('UNREACHABLE', t('Connection check cancelled.'));
    }
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    throw new PanelProbeError(
      'UNREACHABLE',
      isTimeout
        ? t('Connection to {server} timed out. Check the address and try again.', {
            server: cleanUrl,
          })
        : t("Can't reach {server}. Check that the server is on, you are on the same network or VPN, and the address is right.", {
            server: cleanUrl,
          }),
    );
  }

  if (!res.ok) {
    throw new PanelProbeError(
      'NOT_SERVIX_PANEL',
      t('This is not a Servix panel, or its Servix is older than this app. Update it with servix update.'),
      res.status,
    );
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new PanelProbeError(
      'NOT_SERVIX_PANEL',
      t('This is not a Servix panel, or its Servix is older than this app. Update it with servix update.'),
      res.status,
    );
  }

  const info = body as Partial<PanelInfo> | null;
  if (!info || info.product !== 'servix' || typeof info.version !== 'string') {
    throw new PanelProbeError(
      'NOT_SERVIX_PANEL',
      t('This is not a Servix panel, or its Servix is older than this app. Update it with servix update.'),
      res.status,
    );
  }

  return {
    product: 'servix',
    version: info.version,
    firstRun: Boolean(info.firstRun),
    sso: {
      google: Boolean(info.sso?.google),
      microsoft: Boolean(info.sso?.microsoft),
      github: Boolean(info.sso?.github),
    },
  };
}

/**
 * Extracts `name=value` pairs from `Set-Cookie` headers so the two-factor step can send them back once by hand.
 */
export function extractCookieHeader(headers: Headers): string {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const rawList =
    typeof getSetCookie === 'function' ? getSetCookie.call(headers) : [];
  const combined =
    Array.isArray(rawList) && rawList.length > 0
      ? rawList
      : headers.get('set-cookie')
        ? [headers.get('set-cookie')!]
        : headers.get('x-servix-set-cookie')
          ? [headers.get('x-servix-set-cookie')!]
          : [];
  if (combined.length === 0) return '';
  return combined
    .flatMap((entry) => entry.split(/,(?=\s*[!#$%&'*+\-.^_`|~0-9A-Za-z]+=)/))
    .map((c) => (c.split(';')[0] ?? '').trim())
    .filter(Boolean)
    .join('; ');
}

export type SignInResult =
  | { status: 'signed_in'; token: string }
  | { status: 'two_factor'; twoFactorCookie: string };

/** Keep pending two-factor cookies in memory only for the duration of the sign-in step. */
const pendingTwoFactorCookies = new Map<string, string>();

export function getPendingTwoFactorCookie(serverId: string): string | null {
  return pendingTwoFactorCookies.get(serverId) ?? null;
}

export function setPendingTwoFactorCookie(serverId: string, cookie: string | null): void {
  if (!cookie) pendingTwoFactorCookies.delete(serverId);
  else pendingTwoFactorCookies.set(serverId, cookie);
}

/**
 * First sign-in step: `POST /api/auth/sign-in/email` with `Origin: servix://app` and `credentials: 'omit'`.
 */
export async function signInWithEmail(
  serverId: string,
  credentials: { email: string; password: string; rememberMe?: boolean },
  baseAddressOverride?: string,
): Promise<SignInResult> {
  const server = getServerById(serverId);
  const baseAddress = (baseAddressOverride ?? server?.address ?? '').replace(/\/+$/, '');
  if (!baseAddress) {
    throw new ApiError(0, t('Server not found'), 'SERVER_NOT_FOUND');
  }

  let res: Response;
  try {
    res = await appFetch(`${baseAddress}/api/auth/sign-in/email`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
      },
      body: JSON.stringify({
        email: credentials.email.trim(),
        password: credentials.password,
        rememberMe: credentials.rememberMe ?? true,
      }),
    });
  } catch {
    throw new ApiError(
      0,
      t("Can't reach {server}. Check that the server is on, you are on the same network or VPN, and the address is right.", {
        server: server?.name ?? baseAddress,
      }),
      'NETWORK_ERROR',
    );
  }

  const text = await res.text().catch(() => '');
  let body: Record<string, unknown> | undefined;
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = undefined;
    }
  }

  if (!res.ok) {
    const serverMessage =
      typeof body?.message === 'string' && body.message.trim()
        ? body.message.trim()
        : typeof body?.detail === 'string' && body.detail.trim()
          ? body.detail.trim()
          : undefined;
    const message =
      res.status === 401
        ? t('Invalid email or password.')
        : res.status === 429
          ? t('Too many attempts. Try again in a minute.')
          : (serverMessage ?? t('Sign-in failed ({status})', { status: res.status }));
    throw new ApiError(res.status, message, typeof body?.code === 'string' ? body.code : undefined);
  }

  if (body?.twoFactorRedirect) {
    const twoFactorCookie = extractCookieHeader(res.headers);
    setPendingTwoFactorCookie(serverId, twoFactorCookie);
    return { status: 'two_factor', twoFactorCookie };
  }

  const token = res.headers.get('set-auth-token')?.trim();
  if (!token) {
    throw new ApiError(500, t('The server did not return a session token.'), 'MISSING_AUTH_TOKEN');
  }

  await setServerToken(serverId, token);
  setPendingTwoFactorCookie(serverId, null);
  return { status: 'signed_in', token };
}

/**
 * Second sign-in step when two-factor is enabled:
 * `POST /api/auth/two-factor/verify-totp` or `/api/auth/two-factor/verify-backup-code`
 * with `Cookie: <twoFactorCookie>` and `Origin: servix://app`.
 */
export async function verifyTwoFactor(
  serverId: string,
  options: {
    code: string;
    backup?: boolean;
    trustDevice?: boolean;
    twoFactorCookie?: string;
    baseAddressOverride?: string;
  },
): Promise<{ status: 'signed_in'; token: string }> {
  const server = getServerById(serverId);
  const baseAddress = (options.baseAddressOverride ?? server?.address ?? '').replace(/\/+$/, '');
  if (!baseAddress) {
    throw new ApiError(0, t('Server not found'), 'SERVER_NOT_FOUND');
  }

  const cookie = options.twoFactorCookie ?? getPendingTwoFactorCookie(serverId) ?? '';
  const endpoint = options.backup
    ? '/api/auth/two-factor/verify-backup-code'
    : '/api/auth/two-factor/verify-totp';

  let res: Response;
  try {
    res = await appFetch(`${baseAddress}${endpoint}`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({
        code: options.code.replace(/\s/g, ''),
        trustDevice: options.trustDevice ?? false,
      }),
    });
  } catch {
    throw new ApiError(
      0,
      t("Can't reach {server}. Check that the server is on, you are on the same network or VPN, and the address is right.", {
        server: server?.name ?? baseAddress,
      }),
      'NETWORK_ERROR',
    );
  }

  if (!res.ok) {
    const message =
      res.status === 429
        ? t('Too many attempts. Wait a minute and try again.')
        : options.backup
          ? t('That backup code is not valid (each works once).')
          : t('That code is not valid — check the time on your phone.');
    throw new ApiError(res.status, message);
  }

  await updateTokenFromHeaders(serverId, res.headers);
  const token = res.headers.get('set-auth-token')?.trim() ?? (await getServerToken(serverId));
  if (!token) {
    throw new ApiError(500, t('The server did not return a session token.'), 'MISSING_AUTH_TOKEN');
  }

  await setServerToken(serverId, token);
  setPendingTwoFactorCookie(serverId, null);
  return { status: 'signed_in', token };
}

/**
 * Ends the session on the server (`POST /api/auth/sign-out`) and deletes the stored token.
 */
export async function signOutServer(serverId: string, onClearCache?: (serverId: string) => void): Promise<void> {
  const server = getServerById(serverId);
  const token = await getServerToken(serverId);

  if (server && token) {
    try {
      await appFetch(`${server.address.replace(/\/+$/, '')}/api/auth/sign-out`, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'content-type': 'application/json',
          origin: APP_ORIGIN,
          authorization: `Bearer ${token}`,
        },
        body: '{}',
        timeoutMs: 2_500,
      });
    } catch {
      // Even if the server is offline, delete the local token and cache.
    }
  }

  await deleteServerToken(serverId);
  setPendingTwoFactorCookie(serverId, null);
  onClearCache?.(serverId);
}

/**
 * Removing a server from the list signs out first (§3), then deletes its stored record and cache.
 */
export async function removeServerAndSignOut(
  serverId: string,
  onClearCache?: (serverId: string) => void,
): Promise<void> {
  await signOutServer(serverId, onClearCache);
  await removeServerRecord(serverId);
}
