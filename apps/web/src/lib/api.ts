// Author: RAUSHAN KUMAR CHAUDHARY
/** Client-side fetch helper for /api/v1 (same-origin, cookies included). */
/** Error from the API — mirrors its RFC 9457 problem+json body. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    cache: 'no-store',
    ...init,
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const body = res.status === 204 ? undefined : await res.json().catch(() => undefined);
  if (!res.ok) {
    const p = body as { detail?: string; code?: string; errors?: { fieldErrors?: Record<string, string[]> } } | undefined;
    throw new ApiError(res.status, p?.detail ?? res.statusText, p?.code, p?.errors?.fieldErrors);
  }
  return body as T;
}
