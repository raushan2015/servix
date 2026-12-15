// Author: RAUSHAN KUMAR CHAUDHARY
import { Platform } from 'react-native';
import { handleDemoRequest, isDemoUrl } from './demo-mode';

let cachedWebProxyBase: string | null = null;

function extractHeadersRecord(headers?: HeadersInit): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    const out: Record<string, string> = {};
    headers.forEach((value, key) => {
      out[key.toLowerCase()] = value;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    const out: Record<string, string> = {};
    for (const [k, v] of headers) {
      out[k.toLowerCase()] = v;
    }
    return out;
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined) {
      out[k.toLowerCase()] = v;
    }
  }
  return out;
}

const READ_TIMEOUT_MS = 15_000;
const WRITE_TIMEOUT_MS = 90_000;

export class RequestTimeoutError extends Error {
  constructor(message = 'Connection Timeout') {
    super(message);
    this.name = 'TimeoutError';
  }
}

async function fetchWithTimeout(
  input: string | Request,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  if (typeof AbortController === 'undefined' || timeoutMs <= 0) {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const externalSignal = init?.signal;
  if (externalSignal?.aborted) {
    controller.abort(externalSignal.reason);
  }
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new RequestTimeoutError());
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new RequestTimeoutError();
    }
    throw err;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Cross-platform fetch wrapper:
 * - On iOS & Android (`Platform.OS !== 'web'`), calls native `fetch` directly with a bounded timeout.
 * - On Web (`Platform.OS === 'web'`), routes cross-origin Servix requests through the dev proxy
 *   so browser CORS does not block requests and `Origin: servix://app` + `set-auth-token` work as on native.
 */
export async function appFetch(
  input: string | Request,
  init?: RequestInit & { timeoutMs?: number },
): Promise<Response> {
  const rawUrl = typeof input === 'string' ? input : input.url;
  if (isDemoUrl(rawUrl)) {
    let demoInit: RequestInit | undefined = init;
    if (typeof input !== 'string' && init?.body === undefined && input.method !== 'GET' && input.method !== 'HEAD') {
      demoInit = { ...init, method: init?.method ?? input.method, body: await input.clone().text() };
    }
    return handleDemoRequest(rawUrl, demoInit);
  }

  const { timeoutMs: customTimeout, ...fetchInit } = init ?? {};
  const rawMethod =
    init?.method ?? (typeof input !== 'string' ? input.method : 'GET');
  const normalizedMethod = rawMethod.toUpperCase();
  const defaultTimeout =
    normalizedMethod === 'GET' || normalizedMethod === 'HEAD'
      ? READ_TIMEOUT_MS
      : WRITE_TIMEOUT_MS;
  const timeoutMs = customTimeout ?? defaultTimeout;
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return fetchWithTimeout(input, fetchInit, timeoutMs);
  }

  let targetUrl: string;
  let method = init?.method;
  let headersRecord = extractHeadersRecord(init?.headers);
  let body: BodyInit | null | undefined = init?.body;

  if (typeof input === 'string') {
    targetUrl = input;
  } else {
    targetUrl = input.url;
    method = method ?? input.method;
    const reqHeaders = extractHeadersRecord(input.headers);
    headersRecord = { ...reqHeaders, ...headersRecord };
    if (body === undefined && input.method !== 'GET' && input.method !== 'HEAD') {
      body = await input.clone().text();
    }
  }

  const forwardHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headersRecord)) {
    if (k === 'origin') {
      continue;
    }
    if (k === 'cookie') {
      forwardHeaders['x-servix-cookie'] = v;
      continue;
    }
    forwardHeaders[k] = v;
  }

  const sameOriginProxy = `${window.location.origin}/__servix_proxy`;
  const candidates = cachedWebProxyBase
    ? [cachedWebProxyBase]
    : window.location.protocol === 'https:'
      ? [sameOriginProxy]
      : [
          sameOriginProxy,
          `${window.location.protocol}//${window.location.hostname}:8089/__servix_proxy`,
        ];

  let lastRes: Response | null = null;
  for (const base of candidates) {
    const proxyUrl = `${base}?url=${encodeURIComponent(targetUrl)}`;
    try {
      const res = await fetchWithTimeout(
        proxyUrl,
        {
          method: method ?? 'GET',
          headers: forwardHeaders,
          body: body ?? undefined,
          signal: init?.signal,
        },
        timeoutMs,
      );

      if (!res.headers.get('x-servix-proxied')) {
        lastRes = res;
        continue;
      }

      cachedWebProxyBase = base;

      if (
        res.headers.get('x-servix-proxy-error') === '1' ||
        (res.status === 502 && res.headers.get('x-servix-proxied'))
      ) {
        const cloned = res.clone();
        const errBody = (await cloned.json().catch(() => null)) as { code?: string } | null;
        if (errBody?.code === 'PROXY_UPSTREAM_UNREACHABLE') {
          throw new TypeError('Network request failed');
        }
      }

      const upstreamStatusRaw = res.headers.get('x-servix-upstream-status');
      if (upstreamStatusRaw) {
        const upstreamStatus = Number(upstreamStatusRaw);
        if (Number.isFinite(upstreamStatus) && upstreamStatus !== res.status) {
          const textBody = await res.text();
          return new Response(textBody, {
            status: upstreamStatus,
            headers: res.headers,
          });
        }
      }

      return res;
    } catch (err) {
      if (init?.signal?.aborted) {
        throw err;
      }
      if (err instanceof TypeError && err.message === 'Network request failed' && cachedWebProxyBase === base) {
        throw err;
      }
      // Try next proxy candidate
    }
  }

  if (lastRes) {
    return lastRes;
  }

  return fetchWithTimeout(input, fetchInit, timeoutMs);
}
