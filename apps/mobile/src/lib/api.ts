// Author: RAUSHAN KUMAR CHAUDHARY
import type { paths } from '@servix/api-client';
import * as Crypto from 'expo-crypto';
import createClient, { type Middleware } from 'openapi-fetch';
import { appFetch } from './app-fetch';
import { t } from './i18n';
import { deleteServerToken, getServerById, getServerToken, setServerToken } from './servers';

/**
 * Error from the API — mirrors RFC 9457 `application/problem+json` (MOBILE-SYSTEM-DESIGN §8).
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ServerEventListener = (serverId: string) => void;
const unauthenticatedListeners = new Set<ServerEventListener>();
const unreachableListeners = new Set<ServerEventListener>();
const reachableListeners = new Set<ServerEventListener>();

let isPageUnloading = false;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeunload', () => {
    isPageUnloading = true;
  });
  window.addEventListener('pagehide', () => {
    isPageUnloading = true;
  });
  window.addEventListener('pageshow', () => {
    isPageUnloading = false;
  });
}

function isAbortLikeError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

export function isConnectionTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof ApiError) {
    return (
      err.status === 0 ||
      err.code === 'NETWORK_ERROR' ||
      err.code === 'CONNECTION_TIMEOUT' ||
      err.code === 'PROXY_UPSTREAM_UNREACHABLE' ||
      ((err.status === 502 || err.status === 504) && !err.code)
    );
  }
  if (err instanceof Error) {
    if (err.name === 'TimeoutError' || err.name === 'TypeError') return true;
    const lower = err.message.toLowerCase();
    return (
      lower.includes('connection timeout') ||
      lower.includes('timed out') ||
      lower.includes('network request failed') ||
      lower.includes('failed to fetch') ||
      lower.includes("can't reach")
    );
  }
  return false;
}

export function onServerUnauthenticated(fn: ServerEventListener): () => void {
  unauthenticatedListeners.add(fn);
  return () => {
    unauthenticatedListeners.delete(fn);
  };
}

export function onServerUnreachable(fn: ServerEventListener): () => void {
  unreachableListeners.add(fn);
  return () => {
    unreachableListeners.delete(fn);
  };
}

export function onServerReachable(fn: ServerEventListener): () => void {
  reachableListeners.add(fn);
  return () => {
    reachableListeners.delete(fn);
  };
}

function notifyUnauthenticated(serverId: string): void {
  for (const fn of unauthenticatedListeners) fn(serverId);
}

function notifyUnreachable(serverId: string): void {
  for (const fn of unreachableListeners) fn(serverId);
}

function notifyReachable(serverId: string): void {
  for (const fn of reachableListeners) fn(serverId);
}

/** Generate a random UUIDv4 for Idempotency-Key headers on POST requests. */
export function makeIdempotencyKey(): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      return Crypto.randomUUID();
    }
  } catch {
    // Non-HTTPS web origins do not expose window.crypto.randomUUID
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Renews the stored session token whenever a response includes `set-auth-token` (§3).
 */
export async function updateTokenFromHeaders(serverId: string, headers: Headers): Promise<void> {
  const nextToken = headers.get('set-auth-token');
  if (nextToken && nextToken.trim()) {
    await setServerToken(serverId, nextToken.trim());
  }
}

interface ProblemBody {
  detail?: string;
  title?: string;
  message?: string;
  code?: string;
  errors?: { fieldErrors?: Record<string, string[]> };
}

/**
 * Only a 401 whose problem `code` is `UNAUTHENTICATED` (or a 401 without a problem `code`)
 * means the session ended. Other 401 codes such as `WRONG_PASSWORD` from `/api/v1/me/step-up`
 * must not sign the user out.
 */
function isSessionExpired401(status: number, code: string | undefined): boolean {
  return status === 401 && (!code || code === 'UNAUTHENTICATED');
}

function isServixProblemResponse(body: ProblemBody | undefined, contentType: string | null): boolean {
  if (contentType?.toLowerCase().includes('application/problem+json')) {
    return true;
  }
  if (body && typeof body.code === 'string' && body.code !== 'PROXY_UPSTREAM_UNREACHABLE') {
    return true;
  }
  return false;
}

/**
 * Only treat non-Servix gateway failures (status 0, 502, 504 without an application/problem+json
 * Servix error body) as an unreachable server. A 502/503 with a Servix problem body means the
 * panel IS reachable and only a subsystem (e.g. Docker or KVM) is unavailable — never sign out!
 */
function isGatewayUnreachable(
  status: number,
  body: ProblemBody | undefined,
  contentType: string | null,
): boolean {
  if (body?.code === 'PROXY_UPSTREAM_UNREACHABLE') return true;
  if (status === 0) return true;
  if ((status === 502 || status === 504) && !isServixProblemResponse(body, contentType)) {
    return true;
  }
  return false;
}

function formatProblemError(status: number, body: ProblemBody | undefined, fallbackText: string): ApiError {
  const code = body?.code;
  if (status === 403 && code === 'FORBIDDEN_ORIGIN') {
    return new ApiError(
      status,
      t('Origin rejected by server (app bug: expected servix://app or no Origin).'),
      code,
      body?.errors?.fieldErrors,
    );
  }
  if (status === 403 && (code === 'FORBIDDEN' || code === 'AREA_NOT_ALLOWED')) {
    return new ApiError(status, body?.detail ?? t('Your role does not allow this'), code, body?.errors?.fieldErrors);
  }
  if (status === 429 || code === 'RATE_LIMITED') {
    return new ApiError(
      status,
      body?.detail ?? t('Too many requests. Wait a moment and try again.'),
      code ?? 'RATE_LIMITED',
      body?.errors?.fieldErrors,
    );
  }
  return new ApiError(
    status,
    body?.detail ?? body?.title ?? body?.message ?? (fallbackText || t('Request failed')),
    code,
    body?.errors?.fieldErrors,
  );
}

function isMeEndpoint(urlOrPath: string): boolean {
  const withoutQuery = urlOrPath.split('?')[0]?.replace(/\/+$/, '') ?? '';
  return withoutQuery === '/me' || withoutQuery === '/api/v1/me' || withoutQuery.endsWith('/api/v1/me');
}

const inflightSessionChecks = new Map<string, Promise<boolean>>();
const inflightReachabilityChecks = new Map<string, Promise<boolean>>();

/**
 * Verifies whether a 401 from a non-`/me` feature endpoint actually means the session expired.
 * Coalesced per server so concurrent 401s only probe `/api/v1/me` once.
 * Returns `true` ONLY when `/api/v1/me` itself confirms 401 UNAUTHENTICATED.
 */
async function verifySessionStillExpired(serverId: string, baseAddress: string): Promise<boolean> {
  const existing = inflightSessionChecks.get(serverId);
  if (existing) return existing;

  const task = (async () => {
    const token = await getServerToken(serverId);
    if (!token) return true;
    try {
      const res = await appFetch(`${baseAddress}/api/v1/me`, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json',
        },
        timeoutMs: 8_000,
      });
      await updateTokenFromHeaders(serverId, res.headers);
      if (res.ok) return false;
      if (res.status === 401) {
        let code: string | undefined;
        try {
          const parsed: unknown = await res.json();
          if (parsed && typeof parsed === 'object' && typeof (parsed as ProblemBody).code === 'string') {
            code = (parsed as ProblemBody).code;
          }
        } catch {
          code = undefined;
        }
        return isSessionExpired401(401, code);
      }
      // Transient 5xx / 429 on /me — keep session alive.
      return false;
    } catch {
      // Transient network hiccup / timeout — keep session alive.
      return false;
    }
  })();

  inflightSessionChecks.set(serverId, task);
  try {
    return await task;
  } finally {
    inflightSessionChecks.delete(serverId);
  }
}

/**
 * Confirms whether the panel itself is unreachable by probing `GET /api/v1/panel` (short 6s timeout).
 * Returns `false` if the panel answers (meaning only one slow request timed out/failed — never sign out!).
 */
async function confirmServerUnreachable(serverId: string, baseAddress: string): Promise<boolean> {
  const existing = inflightReachabilityChecks.get(serverId);
  if (existing) return existing;

  const task = (async () => {
    if (!baseAddress) return true;
    try {
      const res = await appFetch(`${baseAddress}/api/v1/panel`, {
        method: 'GET',
        credentials: 'omit',
        headers: { accept: 'application/json' },
        timeoutMs: 6_000,
      });
      if (res.status === 502 || res.status === 504 || res.status === 0) {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  })();

  inflightReachabilityChecks.set(serverId, task);
  try {
    return await task;
  } finally {
    inflightReachabilityChecks.delete(serverId);
  }
}

/**
 * Checks whether a saved server's panel is currently reachable (`GET /api/v1/panel`).
 * Emits `onServerReachable` if it responds, or `onServerUnreachable` if unreachable.
 */
export async function checkServerReachable(serverId: string): Promise<boolean> {
  const server = getServerById(serverId);
  const baseAddress = (server?.address ?? '').replace(/\/+$/, '');
  if (!baseAddress) return false;
  const unreachable = await confirmServerUnreachable(serverId, baseAddress);
  if (!unreachable) {
    notifyReachable(serverId);
    return true;
  }
  return false;
}

/**
 * Typed `openapi-fetch` client for one saved server (`client.GET('/api/v1/server/docker/containers')`).
 */
export function createServerOpenApiClient(serverId: string, baseAddress?: string) {
  const server = getServerById(serverId);
  const baseUrl = (baseAddress ?? server?.address ?? '').replace(/\/+$/, '');
  const client = createClient<paths>({
    baseUrl,
    credentials: 'omit',
    fetch: async (req) => {
      try {
        return await appFetch(req);
      } catch (err) {
        if (!isPageUnloading && !isAbortLikeError(err)) {
          if (isMeEndpoint(req.url) && (await confirmServerUnreachable(serverId, baseUrl))) {
            notifyUnreachable(serverId);
          }
        }
        throw err;
      }
    },
  });

  const middleware: Middleware = {
    async onRequest({ request }) {
      const token = await getServerToken(serverId);
      if (token) {
        request.headers.set('authorization', `Bearer ${token}`);
      }
      if (request.method.toUpperCase() === 'POST' && !request.headers.has('idempotency-key')) {
        request.headers.set('idempotency-key', makeIdempotencyKey());
      }
      return request;
    },
    async onResponse({ request, response }) {
      await updateTokenFromHeaders(serverId, response.headers);
      const isMe = isMeEndpoint(request.url);
      if (response.ok) {
        notifyReachable(serverId);
      } else if (response.status === 401) {
        let code: string | undefined;
        try {
          const cloned = response.clone();
          const body: unknown = await cloned.json();
          if (body && typeof body === 'object' && typeof (body as ProblemBody).code === 'string') {
            code = (body as ProblemBody).code;
          }
        } catch {
          code = undefined;
        }
        if (isSessionExpired401(response.status, code)) {
          const confirmed = isMe || (await verifySessionStillExpired(serverId, baseUrl));
          if (confirmed) {
            await deleteServerToken(serverId);
            notifyUnauthenticated(serverId);
          }
        }
      } else if (response.status === 502 || response.status === 504) {
        let problemBody: ProblemBody | undefined;
        try {
          const cloned = response.clone();
          const parsed: unknown = await cloned.json();
          if (parsed && typeof parsed === 'object') {
            problemBody = parsed as ProblemBody;
          }
        } catch {
          problemBody = undefined;
        }
        if (
          isMe &&
          isGatewayUnreachable(response.status, problemBody, response.headers.get('content-type')) &&
          (await confirmServerUnreachable(serverId, baseUrl))
        ) {
          notifyUnreachable(serverId);
        }
      }
      return response;
    },
  };

  client.use(middleware);
  return client;
}

/**
 * Fetch helper for `/api/v1<path>` on a saved server, with Bearer token, `credentials: 'omit'`,
 * `Idempotency-Key` on POST (preserved across retries), `set-auth-token` renewal, and `ApiError`.
 */
export async function serverApi<T>(
  serverId: string,
  path: string,
  init?: RequestInit & { baseAddress?: string; idempotencyKey?: string },
): Promise<T> {
  const server = getServerById(serverId);
  const baseAddress = (init?.baseAddress ?? server?.address ?? '').replace(/\/+$/, '');
  if (!baseAddress) {
    throw new ApiError(0, t('Server not found'), 'SERVER_NOT_FOUND');
  }

  const method = (init?.method ?? 'GET').toUpperCase();
  const idempotencyKey =
    init?.idempotencyKey ?? (method === 'POST' ? makeIdempotencyKey() : undefined);
  const token = await getServerToken(serverId);

  const headers: Record<string, string> = {};
  if (init?.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['idempotency-key'] = idempotencyKey;
  }
  if (init?.headers) {
    const extra =
      init.headers instanceof Headers
        ? Object.fromEntries(init.headers.entries())
        : Array.isArray(init.headers)
          ? Object.fromEntries(init.headers)
          : (init.headers as Record<string, string>);
    Object.assign(headers, extra);
  }

  const normalizedPath = path.startsWith('/api/')
    ? path
    : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
  const url = `${baseAddress}${normalizedPath}`;

  const isMe = isMeEndpoint(normalizedPath);

  let res: Response;
  try {
    res = await appFetch(url, {
      ...init,
      method,
      credentials: 'omit',
      headers,
    });
  } catch (err) {
    if (!isPageUnloading && !isAbortLikeError(err)) {
      if (isMe && (await confirmServerUnreachable(serverId, baseAddress))) {
        notifyUnreachable(serverId);
      }
    }
    throw new ApiError(
      0,
      t('Connection Timeout — unable to connect to {server}. Check that the server is online and you are on the same network or VPN.', {
        server: server?.name ?? baseAddress,
      }),
      'NETWORK_ERROR',
    );
  }

  await updateTokenFromHeaders(serverId, res.headers);

  const text = res.status === 204 ? '' : await res.text().catch(() => '');
  let body: unknown;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }

  if (!res.ok) {
    const problem = (body && typeof body === 'object' ? (body as ProblemBody) : undefined);
    const err = formatProblemError(res.status, problem, res.statusText);
    if (isSessionExpired401(res.status, err.code) || err.code === 'UNAUTHENTICATED') {
      const confirmed = isMe || (await verifySessionStillExpired(serverId, baseAddress));
      if (confirmed) {
        await deleteServerToken(serverId);
        notifyUnauthenticated(serverId);
      }
    } else if (
      isMe &&
      isGatewayUnreachable(res.status, problem, res.headers.get('content-type')) &&
      (await confirmServerUnreachable(serverId, baseAddress))
    ) {
      notifyUnreachable(serverId);
    }
    throw err;
  }

  notifyReachable(serverId);
  return body as T;
}
