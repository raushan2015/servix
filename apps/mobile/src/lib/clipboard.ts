// Author: RAUSHAN KUMAR CHAUDHARY
import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

const clipboardStore = createMMKV({ id: 'servix-clipboard' });
const HISTORY_KEY = 'clipboard.history';
const MAX_HISTORY = 15;
const MAX_CLIP_CHARS = 65_536;

export type ClipboardPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface ClipboardReadResult {
  text: string | null;
  source: 'system' | 'history' | 'none';
  permissionState: ClipboardPermissionState;
}

function readRawHistory(): string[] {
  try {
    const raw = clipboardStore.getString(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

export function getClipboardHistory(): string[] {
  return readRawHistory();
}

export function recordClipboardEntry(text: string): string[] {
  if (!text) return readRawHistory();
  const clipped = text.length > MAX_CLIP_CHARS ? text.slice(0, MAX_CLIP_CHARS) : text;
  const existing = readRawHistory().filter((item) => item !== clipped);
  const next = [clipped, ...existing].slice(0, MAX_HISTORY);
  try {
    clipboardStore.set(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearClipboardHistory(): void {
  try {
    clipboardStore.remove(HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}

function webExecCommandCopy(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function queryWebReadPermission(): Promise<ClipboardPermissionState> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const status = await Promise.race([
      navigator.permissions.query({ name: 'clipboard-read' as PermissionName }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 350)),
    ]);
    if (
      status &&
      (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt')
    ) {
      return status.state;
    }
  } catch {
    // Safari / Firefox throw for clipboard-read permission query
  }
  return 'unsupported';
}

/**
 * Copies text to the OS clipboard AND saves it permanently in the in-app clipboard history.
 * Works across iOS, Android (`expo-clipboard`), and Web (`navigator.clipboard` + `execCommand` fallback).
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  recordClipboardEntry(text);

  if (Platform.OS !== 'web') {
    try {
      await Promise.race([
        Clipboard.setStringAsync(text),
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]);
      return true;
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await Promise.race([
        navigator.clipboard.writeText(text),
        new Promise<void>((_, reject) => setTimeout(() => reject(new Error('timeout')), 1200)),
      ]);
      return true;
    } catch {
      // Fall through to synchronous execCommand fallback
    }
  }

  return webExecCommandCopy(text);
}

/**
 * Reads text asynchronously without ever blocking or hanging the UI thread.
 * On native iOS/Android, reads the OS clipboard directly via `expo-clipboard`.
 * On Web, reads the browser clipboard when granted (or when `allowPrompt` is explicitly true),
 * and cleanly falls back to the persistent in-app clipboard history when browser policy blocks reads.
 */
export async function readFromClipboard(options?: {
  allowPrompt?: boolean;
}): Promise<ClipboardReadResult> {
  const history = readRawHistory();
  const latestHistory = history[0] ?? null;

  if (Platform.OS !== 'web') {
    try {
      const nativeText = await Promise.race([
        Clipboard.getStringAsync(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (typeof nativeText === 'string' && nativeText.length > 0) {
        recordClipboardEntry(nativeText);
        return { text: nativeText, source: 'system', permissionState: 'granted' };
      }
    } catch {
      // Fall back to persisted history
    }
    return {
      text: latestHistory,
      source: latestHistory ? 'history' : 'none',
      permissionState: 'granted',
    };
  }

  const permissionState = await queryWebReadPermission();
  const hasWebApi =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard) &&
    typeof navigator.clipboard.readText === 'function';

  if (hasWebApi && (permissionState === 'granted' || (options?.allowPrompt && permissionState !== 'denied'))) {
    try {
      const webText = await Promise.race([
        navigator.clipboard.readText(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1400)),
      ]);
      if (typeof webText === 'string' && webText.length > 0) {
        recordClipboardEntry(webText);
        return { text: webText, source: 'system', permissionState: 'granted' };
      }
    } catch {
      // Browser denied or blocked clipboard read
    }
  }

  return {
    text: latestHistory,
    source: latestHistory ? 'history' : 'none',
    permissionState,
  };
}
