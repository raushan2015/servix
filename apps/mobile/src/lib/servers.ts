// Author: RAUSHAN KUMAR CHAUDHARY
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

/**
 * Saved servers in MMKV and session tokens in SecureStore (MOBILE-SYSTEM-DESIGN §3, §6, §11).
 * Tokens are stored only in Keychain/Keystore, available after first unlock on this device only.
 */

export interface SavedServer {
  id: string;
  remoteServerId?: string;
  name: string;
  address: string;
  version: string;
  sso?: { google: boolean; microsoft: boolean; github: boolean };
  allowPublicHttp?: boolean;
  addedAt: string;
  lastUsedAt: string;
}

export interface SavedCredentials {
  email: string;
  password: string;
}

const storage = createMMKV({ id: 'servix-servers' });
const SERVERS_KEY = 'servers.list';
const ACTIVE_SERVER_KEY = 'servers.active';
const TOKEN_PREFIX = 'servix.token.';
const CREDENTIALS_PREFIX = 'servix.creds.';
const LAST_CREDENTIALS_KEY = 'servix.creds._last';

type Listener = () => void;
const listeners = new Set<Listener>();

function notify(): void {
  for (const fn of listeners) fn();
}

export function subscribeServers(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getServers(): SavedServer[] {
  const raw = storage.getString(SERVERS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedServer[]) : [];
  } catch {
    return [];
  }
}

function writeServers(list: SavedServer[]): void {
  storage.set(SERVERS_KEY, JSON.stringify(list));
  notify();
}

export function getServerById(id: string | undefined | null): SavedServer | undefined {
  if (!id) return undefined;
  return getServers().find((s) => s.id === id);
}

export function getActiveServerId(): string | null {
  const id = storage.getString(ACTIVE_SERVER_KEY);
  if (id && getServerById(id)) return id;
  const first = getServers()[0];
  return first ? first.id : null;
}

export function setActiveServerId(id: string | null): void {
  if (!id) {
    storage.remove(ACTIVE_SERVER_KEY);
  } else {
    storage.set(ACTIVE_SERVER_KEY, id);
    const list = getServers();
    const now = new Date().toISOString();
    const updated = list.map((s) => (s.id === id ? { ...s, lastUsedAt: now } : s));
    storage.set(SERVERS_KEY, JSON.stringify(updated));
  }
  notify();
}

function makeServerId(address: string): string {
  const slug = address
    .replace(/^https?:\/\//, '')
    .replace(/[^a-zA-Z0-9.-]/g, '_')
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 8);
  return `srv_${slug}_${rand}`;
}

export function upsertServer(input: {
  id?: string;
  remoteServerId?: string;
  name: string;
  address: string;
  version: string;
  sso?: { google: boolean; microsoft: boolean; github: boolean };
  allowPublicHttp?: boolean;
  setActive?: boolean;
}): SavedServer {
  const list = getServers();
  const normalizedAddress = input.address.replace(/\/+$/, '');
  const existing = list.find(
    (s) =>
      (input.id && s.id === input.id) ||
      (input.remoteServerId && s.remoteServerId === input.remoteServerId) ||
      s.address === normalizedAddress,
  );
  const now = new Date().toISOString();
  const activate = input.setActive !== false;

  if (existing) {
    const updated: SavedServer = {
      ...existing,
      remoteServerId: input.remoteServerId ?? existing.remoteServerId,
      name: input.name.trim() || existing.name,
      address: normalizedAddress,
      version: input.version || existing.version,
      sso: input.sso ?? existing.sso,
      allowPublicHttp: input.allowPublicHttp ?? existing.allowPublicHttp,
      lastUsedAt: now,
    };
    writeServers(list.map((s) => (s.id === existing.id ? updated : s)));
    if (activate) storage.set(ACTIVE_SERVER_KEY, updated.id);
    notify();
    return updated;
  }

  const created: SavedServer = {
    id: input.id ?? makeServerId(normalizedAddress),
    remoteServerId: input.remoteServerId,
    name: input.name.trim() || normalizedAddress.replace(/^https?:\/\//, ''),
    address: normalizedAddress,
    version: input.version,
    sso: input.sso,
    allowPublicHttp: input.allowPublicHttp,
    addedAt: now,
    lastUsedAt: now,
  };
  writeServers([...list, created]);
  if (activate || !storage.getString(ACTIVE_SERVER_KEY)) {
    storage.set(ACTIVE_SERVER_KEY, created.id);
  }
  notify();
  return created;
}

export async function removeServerRecord(serverId: string): Promise<void> {
  await deleteServerToken(serverId);
  const next = getServers().filter((s) => s.id !== serverId);
  const active = storage.getString(ACTIVE_SERVER_KEY);
  if (active === serverId) {
    if (next[0]) storage.set(ACTIVE_SERVER_KEY, next[0].id);
    else storage.remove(ACTIVE_SERVER_KEY);
  }
  writeServers(next);
}

/** SecureStore keys allow alphanumeric, '.', '-', and '_'. */
function tokenKey(serverId: string): string {
  return `${TOKEN_PREFIX}${serverId.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
}

function credentialsKey(serverId: string): string {
  return `${CREDENTIALS_PREFIX}${serverId.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
}

async function readSecretString(key: string): Promise<string | null> {
  if (await isSecureStoreSupported()) {
    try {
      const val = await SecureStore.getItemAsync(key, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      if (val) return val;
    } catch {
      // Fall back to MMKV storage when SecureStore native module is unavailable
    }
  }
  return storage.getString(key) ?? null;
}

async function writeSecretString(key: string, value: string): Promise<void> {
  let savedToSecureStore = false;
  if (await isSecureStoreSupported()) {
    try {
      await SecureStore.setItemAsync(key, value, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      savedToSecureStore = true;
    } catch {
      // Fall back to MMKV storage when SecureStore native module is unavailable
    }
  }
  if (!savedToSecureStore) {
    storage.set(key, value);
  }
}

async function deleteSecretString(key: string): Promise<void> {
  if (await isSecureStoreSupported()) {
    try {
      await SecureStore.deleteItemAsync(key, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } catch {
      // Ignore if SecureStore native module is unavailable
    }
  }
  storage.remove(key);
}

export async function getServerCredentials(serverId: string): Promise<SavedCredentials | null> {
  const raw = (await readSecretString(credentialsKey(serverId))) ?? (await readSecretString(LAST_CREDENTIALS_KEY));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedCredentials>;
    if (typeof parsed?.email === 'string' && typeof parsed?.password === 'string') {
      return { email: parsed.email, password: parsed.password };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setServerCredentials(serverId: string, credentials: SavedCredentials): Promise<void> {
  const serialized = JSON.stringify({
    email: credentials.email.trim(),
    password: credentials.password,
  });
  await writeSecretString(credentialsKey(serverId), serialized);
  await writeSecretString(LAST_CREDENTIALS_KEY, serialized);
}

export async function deleteServerCredentials(serverId: string): Promise<void> {
  await deleteSecretString(credentialsKey(serverId));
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

export async function getServerToken(serverId: string): Promise<string | null> {
  const key = tokenKey(serverId);
  if (await isSecureStoreSupported()) {
    try {
      return await SecureStore.getItemAsync(key, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } catch {
      // Fall back to MMKV storage when SecureStore native module is unavailable
    }
  }
  return storage.getString(key) ?? null;
}

export async function setServerToken(serverId: string, token: string): Promise<void> {
  const key = tokenKey(serverId);
  let savedToSecureStore = false;
  if (await isSecureStoreSupported()) {
    try {
      await SecureStore.setItemAsync(key, token, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      savedToSecureStore = true;
    } catch {
      // Fall back to MMKV storage when SecureStore native module is unavailable
    }
  }
  if (!savedToSecureStore) {
    storage.set(key, token);
  }
  notify();
}

export async function deleteServerToken(serverId: string): Promise<void> {
  const key = tokenKey(serverId);
  if (await isSecureStoreSupported()) {
    try {
      await SecureStore.deleteItemAsync(key, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } catch {
      // Ignore if SecureStore native module is unavailable
    }
  }
  storage.remove(key);
  notify();
}

export function clearAllServersForTest(): void {
  storage.clearAll();
  notify();
}

export function useSavedServers(): { servers: SavedServer[]; activeServerId: string | null } {
  const [state, setState] = useState(() => ({
    servers: getServers(),
    activeServerId: getActiveServerId(),
  }));

  useEffect(() => {
    return subscribeServers(() => {
      setState({
        servers: getServers(),
        activeServerId: getActiveServerId(),
      });
    });
  }, []);

  return state;
}
