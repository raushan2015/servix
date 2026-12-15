// Author: RAUSHAN KUMAR CHAUDHARY
import React, { Component, type ErrorInfo, type ReactNode, useEffect, useMemo } from 'react';
import { LogBox, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/space-grotesk';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LanguageProvider, t } from '@/lib/i18n';
import {
  createAppQueryClient,
  queryCachePersister,
  setupAppFocusAndOnlineManagers,
} from '@/lib/query-cache';
import { AppLockOverlay } from '@/components/app-lock-overlay';
import { colors } from '@/lib/theme';

const IGNORED_RNW_TOUCH_PATTERNS = [
  'Cannot find single active touch',
  'Touch identifier',
  'Cannot record touch',
];

try {
  LogBox.ignoreLogs(IGNORED_RNW_TOUCH_PATTERNS);
} catch {
  // Ignore when LogBox is unavailable on web/test runtimes
}

if (Platform.OS === 'web' && typeof console !== 'undefined') {
  const prevConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (IGNORED_RNW_TOUCH_PATTERNS.some((pattern) => first.includes(pattern))) {
      return;
    }
    prevConsoleError(...args);
  };
}

void SplashScreen.preventAutoHideAsync().catch(() => {});

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled cleanly via fallback UI instead of a blank screen
  }

  override render() {
    if (this.state.error) {
      return (
        <View style={styles.errorBoundary}>
          <Text style={styles.errorTitle}>{t('Something went wrong')}</Text>
          <Text style={styles.errorMessage}>{this.state.error.message}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => this.setState({ error: null })}
            style={styles.errorBtn}
          >
            <Text style={styles.errorBtnText}>{t('Try again')}</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const queryClient = useMemo(() => createAppQueryClient(), []);

  useEffect(() => {
    return setupAppFocusAndOnlineManagers();
  }, []);

  // Prevent react-native-web PressResponder from dropping clicks due to accidental text selection
  // or input blur selectionchange events on web browsers.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'servix-web-press-fix';
    if (!document.getElementById(styleId)) {
      const styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.textContent =
        'button, [role="button"] { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; }';
      document.head.appendChild(styleEl);
    }
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('button, [role="button"]')) {
        const sel = window.getSelection?.();
        if (sel && sel.type === 'Range') {
          sel.removeAllRanges();
        }
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      // If restored from browser back-forward cache (bfcache), reload so JS responder state is fresh
      if (event.persisted) {
        window.location.reload();
      }
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    window.addEventListener('pageshow', handlePageShow);

    // Asset version self-check: if the server's buildId differs from the loaded HTML's meta tag,
    // force a clean reload once so stale cached JS bundles never leave the UI inert.
    const metaBuildId = document
      .querySelector('meta[name="servix-build-id"]')
      ?.getAttribute('content');
    if (metaBuildId && typeof fetch === 'function') {
      void fetch(`/__servix_version?_=${Date.now()}`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { buildId?: string } | null) => {
          const liveBuildId = data?.buildId;
          if (!liveBuildId || liveBuildId === metaBuildId) return;
          const reloadKey = 'servix:reloaded-build-id';
          try {
            if (window.sessionStorage.getItem(reloadKey) === liveBuildId) return;
            window.sessionStorage.setItem(reloadKey, liveBuildId);
          } catch {
            // ignore storage errors
          }
          window.location.reload();
        })
        .catch(() => {
          // Ignore offline / non-dev environments
        });
    }

    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: queryCachePersister,
          maxAge: 7 * 24 * 60 * 60 * 1000,
        }}
      >
        <LanguageProvider>
          <View style={styles.root}>
            <StatusBar style="light" />
            <AppErrorBoundary>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.app },
                }}
              />
            </AppErrorBoundary>
            <AppLockOverlay />
          </View>
        </LanguageProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.app,
  },
  errorBoundary: {
    flex: 1,
    backgroundColor: colors.app,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  errorMessage: {
    color: colors.ink2,
    fontSize: 13,
    textAlign: 'center',
  },
  errorBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },
  errorBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '600',
  },
});
