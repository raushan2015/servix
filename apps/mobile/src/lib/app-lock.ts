// Author: RAUSHAN KUMAR CHAUDHARY
import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

/**
 * App lock with Face ID / Touch ID / fingerprint (`expo-local-authentication`) and app switcher cover (§11, §17).
 * On by default when the device has biometrics enrolled, locking after 5 minutes in the background.
 */

export type AppLockTimeoutMs = 0 | 60_000 | 300_000 | 900_000;

export interface AppLockSettings {
  enabled: boolean;
  timeoutMs: AppLockTimeoutMs;
}

const settingsStore = createMMKV({ id: 'servix-app-settings' });
const LOCK_ENABLED_KEY = 'applock.enabled';
const LOCK_TIMEOUT_KEY = 'applock.timeoutMs';

export const DEFAULT_LOCK_TIMEOUT_MS: AppLockTimeoutMs = 300_000; // 5 minutes (§11, §17 #10)

type Listener = () => void;
const listeners = new Set<Listener>();

function notify(): void {
  for (const fn of listeners) fn();
}

export function subscribeAppLockSettings(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getAppLockSettings(): AppLockSettings {
  const rawEnabled = settingsStore.getString(LOCK_ENABLED_KEY);
  const rawTimeout = settingsStore.getString(LOCK_TIMEOUT_KEY);
  const enabled =
    rawEnabled === undefined ? Platform.OS !== 'web' : rawEnabled === 'true';
  const parsedTimeout = rawTimeout !== undefined ? Number(rawTimeout) : DEFAULT_LOCK_TIMEOUT_MS;
  const timeoutMs: AppLockTimeoutMs =
    parsedTimeout === 0 || parsedTimeout === 60_000 || parsedTimeout === 300_000 || parsedTimeout === 900_000
      ? parsedTimeout
      : DEFAULT_LOCK_TIMEOUT_MS;
  return { enabled, timeoutMs };
}

export function setAppLockSettings(next: Partial<AppLockSettings>): AppLockSettings {
  const current = getAppLockSettings();
  const updated: AppLockSettings = {
    enabled: next.enabled ?? current.enabled,
    timeoutMs: next.timeoutMs ?? current.timeoutMs,
  };
  settingsStore.set(LOCK_ENABLED_KEY, String(updated.enabled));
  settingsStore.set(LOCK_TIMEOUT_KEY, String(updated.timeoutMs));
  notify();
  return updated;
}

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const [hasHardware, isEnrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return Boolean(hasHardware && isEnrolled);
  } catch {
    return false;
  }
}

export async function promptBiometricUnlock(promptMessage: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      disableDeviceFallback: false,
    });
    return Boolean(result.success);
  } catch {
    return false;
  }
}

export function shouldLockAfterBackground(
  backgroundedAtMs: number | null,
  nowMs: number,
  settings: AppLockSettings,
): boolean {
  if (!settings.enabled || backgroundedAtMs === null) return false;
  return nowMs - backgroundedAtMs >= settings.timeoutMs;
}

export function useAppLockSettings(): [AppLockSettings, (next: Partial<AppLockSettings>) => void] {
  const [settings, setSettings] = useState<AppLockSettings>(() => getAppLockSettings());

  useEffect(() => {
    return subscribeAppLockSettings(() => {
      setSettings(getAppLockSettings());
    });
  }, []);

  return [settings, setAppLockSettings];
}
