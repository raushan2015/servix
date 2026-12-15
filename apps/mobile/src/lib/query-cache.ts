// Author: RAUSHAN KUMAR CHAUDHARY
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { ApiError } from './api';

/**
 * Encrypted query cache in MMKV with its key kept in SecureStore, plus background polling pause
 * (`focusManager` + `AppState`) and offline detection (`onlineManager` + NetInfo) (MOBILE-SYSTEM-DESIGN §8, §11).
 */

const CACHE_ENCRYPTION_KEY_NAME = 'servix.cache.encryption_key';
let encryptedMmkvPromise: Promise<MMKV> | null = null;

function safeRandomUUID(): string {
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

function randomKeyHex(length = 32): string {
  let out = '';
  while (out.length < length) {
    out += safeRandomUUID().replace(/-/g, '');
  }
  return out.slice(0, length);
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

export async function getEncryptedCacheStore(): Promise<MMKV> {
  if (!encryptedMmkvPromise) {
    encryptedMmkvPromise = (async () => {
      if (await isSecureStoreSupported()) {
        try {
          let key = await SecureStore.getItemAsync(CACHE_ENCRYPTION_KEY_NAME, {
            keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
          });
          if (!key) {
            key = randomKeyHex(32);
            await SecureStore.setItemAsync(CACHE_ENCRYPTION_KEY_NAME, key, {
              keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
            });
          }
          return createMMKV({
            id: 'servix-query-cache',
            encryptionKey: key,
          });
        } catch {
          // Fall back to unencrypted MMKV when SecureStore or MMKV encryption is unavailable (e.g. Web)
        }
      }
      return createMMKV({
        id: 'servix-query-cache',
      });
    })().catch((err) => {
      encryptedMmkvPromise = null;
      throw err;
    });
  }
  return encryptedMmkvPromise;
}

export const queryCachePersister = createAsyncStoragePersister({
  key: 'servix.react-query.cache',
  storage: {
    getItem: async (key: string) => {
      const store = await getEncryptedCacheStore();
      return store.getString(key) ?? null;
    },
    setItem: async (key: string, value: string) => {
      const store = await getEncryptedCacheStore();
      store.set(key, value);
    },
    removeItem: async (key: string) => {
      const store = await getEncryptedCacheStore();
      store.remove(key);
    },
  },
});

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: 1000 * 60 * 60 * 24,
        staleTime: 5_000,
        retry: (failureCount, error) => {
          if (
            error instanceof ApiError &&
            (error.code === 'NETWORK_ERROR' ||
              [0, 401, 403, 404, 502, 503, 504].includes(error.status))
          ) {
            return false;
          }
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/** Deletes all cached queries for a server when signing out or removing the server (§11). */
export async function clearServerQueries(queryClient: QueryClient, serverId: string): Promise<void> {
  queryClient.removeQueries({ queryKey: [serverId] });
  try {
    const store = await getEncryptedCacheStore();
    if (queryClient.getQueryCache().getAll().length === 0) {
      store.clearAll();
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

/** Wire AppState to focusManager so polling pauses when the app is in the background (§8). */
export function setupAppFocusAndOnlineManagers(): () => void {
  const onAppStateChange = (status: AppStateStatus) => {
    focusManager.setFocused(status === 'active');
  };
  const appStateSub = AppState.addEventListener('change', onAppStateChange);

  const netInfoUnsub = NetInfo.addEventListener((state) => {
    const isOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
    onlineManager.setOnline(isOnline);
  });

  return () => {
    appStateSub.remove();
    netInfoUnsub();
  };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() => onlineManager.isOnline());

  useEffect(() => {
    const unsub = onlineManager.subscribe((isOnline) => {
      setOnline(isOnline);
    });
    return unsub;
  }, []);

  return online;
}
