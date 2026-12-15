// Author: RAUSHAN KUMAR CHAUDHARY
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { setActiveServerId, upsertServer, type SavedServer } from './servers';

export const TECHSHAN_DEFAULT_URL = 'https://techshan.app';

const storage = createMMKV({ id: 'servix-techshan' });
const ACCOUNT_KEY = 'techshan.account';
const TOKEN_KEY = 'servix.techshan.token';

export interface TechshanUser {
  id: string;
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
}

export interface TechshanSessionState {
  baseUrl: string;
  user: TechshanUser;
  lastSyncedAt: string | null;
}

export interface TechshanRemoteServer {
  serverId: string;
  name: string;
  panelUrl: string;
  version?: string;
  hostname?: string;
  os?: string;
  state?: string;
}

export interface TechshanSyncResult {
  imported: SavedServer[];
  skippedCount: number;
  totalRemote: number;
}

export type TechshanSignInResult =
  | { status: 'two_factor'; token: string; baseUrl: string }
  | { status: 'signed_in'; account: TechshanSessionState; sync: TechshanSyncResult };

export class TechshanApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'TechshanApiError';
  }
}

const listeners = new Set<() => void>();
function notify() {
  for (const fn of listeners) fn();
}

export function normalizeTechshanUrl(raw?: string): string {
  const input = String(raw ?? '').trim() || TECHSHAN_DEFAULT_URL;
  const parsed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new TechshanApiError('Invalid techshan.app address.', 'INVALID_URL', 400);
  }
  return `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname}`.replace(/\/+$/, '');
}

async function isSecureStoreSupported(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (typeof SecureStore.isAvailableAsync === 'function') {
      return await SecureStore.isAvailableAsync();
    }
    return typeof SecureStore.getItemAsync === 'function';
  } catch {
    return false;
  }
}

async function readToken(): Promise<string | null> {
  if (await isSecureStoreSupported()) {
    try {
      const val = await SecureStore.getItemAsync(TOKEN_KEY, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      if (val) return val;
    } catch {
      // Fallback to MMKV when SecureStore is unavailable.
    }
  }
  return storage.getString(TOKEN_KEY) ?? null;
}

async function writeToken(token: string): Promise<void> {
  let saved = false;
  if (await isSecureStoreSupported()) {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, token, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      saved = true;
    } catch {
      // Fallback to MMKV when SecureStore is unavailable.
    }
  }
  if (!saved) storage.set(TOKEN_KEY, token);
}

async function deleteToken(): Promise<void> {
  if (await isSecureStoreSupported()) {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } catch {
      // Ignore if SecureStore unavailable.
    }
  }
  storage.remove(TOKEN_KEY);
}

export function getTechshanAccount(): TechshanSessionState | null {
  const raw = storage.getString(ACCOUNT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TechshanSessionState>;
    if (!parsed?.baseUrl || !parsed?.user?.email) return null;
    return {
      baseUrl: parsed.baseUrl,
      user: parsed.user,
      lastSyncedAt: parsed.lastSyncedAt ?? null,
    };
  } catch {
    return null;
  }
}

function saveAccountState(state: TechshanSessionState | null): void {
  if (!state) storage.remove(ACCOUNT_KEY);
  else storage.set(ACCOUNT_KEY, JSON.stringify(state));
  notify();
}

export function useTechshanAccount(): TechshanSessionState | null {
  const [account, setAccount] = useState<TechshanSessionState | null>(() => getTechshanAccount());
  useEffect(() => {
    const fn = () => setAccount(getTechshanAccount());
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return account;
}

async function callJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 12_000) : null;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      signal: controller?.signal,
    });
  } catch {
    throw new TechshanApiError('Could not reach techshan.app. Check your connection and try again.', 'UNREACHABLE', 0);
  } finally {
    if (timer) clearTimeout(timer);
  }

  const data = (await res.json().catch(() => null)) as { code?: string; message?: string } | T | null;
  if (!res.ok) {
    const err = data as { code?: string; message?: string } | null;
    throw new TechshanApiError(
      err?.message || `techshan.app error (${res.status})`,
      err?.code || 'REQUEST_FAILED',
      res.status,
    );
  }
  return data as T;
}

function validPanelUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return `${url.origin}${url.pathname === '/' ? '' : url.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

async function importRemoteServers(items: TechshanRemoteServer[]): Promise<TechshanSyncResult> {
  const imported: SavedServer[] = [];
  let skippedCount = 0;

  for (const item of items) {
    const url = validPanelUrl(item.panelUrl);
    if (!url) {
      skippedCount += 1;
      continue;
    }
    const saved = upsertServer({
      remoteServerId: item.serverId,
      name: item.name || item.hostname || item.serverId,
      address: url,
      version: item.version ?? '',
      allowPublicHttp: url.startsWith('http://'),
      setActive: false,
    });
    imported.push(saved);
  }

  if (imported.length === 1) {
    setActiveServerId(imported[0]!.id);
  }

  return { imported, skippedCount, totalRemote: items.length };
}

export async function signInTechshan(input: {
  email: string;
  password: string;
  baseUrl?: string;
}): Promise<TechshanSignInResult> {
  const baseUrl = normalizeTechshanUrl(input.baseUrl);
  const res = await callJson<
    | { status: 'two_factor'; token: string }
    | { status: 'signed_in'; token: string; user: TechshanUser }
  >(`${baseUrl}/api/mobile/sign-in`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: input.email.trim(),
      password: input.password,
    }),
  });

  if (res.status === 'two_factor') {
    return { status: 'two_factor', token: res.token, baseUrl };
  }

  await writeToken(res.token);
  const initial: TechshanSessionState = { baseUrl, user: res.user, lastSyncedAt: null };
  saveAccountState(initial);
  const sync = await syncTechshanServers();
  return { status: 'signed_in', account: getTechshanAccount() ?? initial, sync };
}

export async function verifyTechshanTwoFactor(input: {
  token: string;
  code: string;
  baseUrl?: string;
}): Promise<{ account: TechshanSessionState; sync: TechshanSyncResult }> {
  const baseUrl = normalizeTechshanUrl(input.baseUrl);
  const res = await callJson<{ status: 'signed_in'; token: string; user: TechshanUser }>(
    `${baseUrl}/api/mobile/two-factor`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: input.token, code: input.code.trim() }),
    },
  );
  await writeToken(res.token);
  const initial: TechshanSessionState = { baseUrl, user: res.user, lastSyncedAt: null };
  saveAccountState(initial);
  const sync = await syncTechshanServers();
  return { account: getTechshanAccount() ?? initial, sync };
}

export async function syncTechshanServers(): Promise<TechshanSyncResult> {
  const current = getTechshanAccount();
  const token = await readToken();
  if (!current || !token) {
    throw new TechshanApiError('Sign in to techshan.app first.', 'UNAUTHENTICATED', 401);
  }

  let data: { items: TechshanRemoteServer[] };
  try {
    data = await callJson<{ items: TechshanRemoteServer[] }>(`${current.baseUrl}/api/mobile/servers`, {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch (err) {
    if (err instanceof TechshanApiError && err.status === 401) {
      await deleteToken();
      saveAccountState(null);
      throw new TechshanApiError('Your techshan.app session expired. Please sign in again.', 'UNAUTHENTICATED', 401);
    }
    throw err;
  }

  const sync = await importRemoteServers(data.items ?? []);
  saveAccountState({
    ...current,
    lastSyncedAt: new Date().toISOString(),
  });
  return sync;
}

export async function signOutTechshan(): Promise<void> {
  const current = getTechshanAccount();
  const token = await readToken();
  if (current && token) {
    await fetch(`${current.baseUrl}/api/mobile/session`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}` },
    }).catch(() => null);
  }
  await deleteToken();
  saveAccountState(null);
}

export function clearTechshanForTest(): void {
  storage.clearAll();
  notify();
}
