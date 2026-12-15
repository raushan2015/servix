// Author: RAUSHAN KUMAR CHAUDHARY
import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3221';

async function call(path: string) {
  const cookieHeader = (await cookies()).toString();
  return fetch(`${API_URL}/api/v1${path}`, { headers: { cookie: cookieHeader }, cache: 'no-store' });
}

/** Like serverApi, but returns null instead of redirecting when signed out. */
export async function serverApiOptional<T>(path: string): Promise<T | null> {
  try {
    const res = await call(path);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Server Component fetch to the API, forwarding the user's session cookie. */
export async function serverApi<T>(path: string): Promise<T> {
  const res = await call(path);
  if (res.status === 401) redirect('/login');
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}
