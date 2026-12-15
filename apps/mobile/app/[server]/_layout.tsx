// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack, useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ConnectionTimeoutView } from '@/components/connection-timeout-view';
import { ServerProvider } from '@/features/servers/server-context';
import {
  getServerById,
  getServerToken,
  removeServerRecord,
  setActiveServerId,
  type SavedServer,
} from '@/lib/servers';
import {
  checkServerReachable,
  isConnectionTimeoutError,
  onServerReachable,
  onServerUnauthenticated,
  onServerUnreachable,
} from '@/lib/api';
import { signOutServer } from '@/lib/auth';
import { isDemoServer, resetDemoState } from '@/lib/demo-mode';
import { clearServerQueries } from '@/lib/query-cache';
import { useMe } from '@/features/profile/api/queries';
import { isLanguage, t, useLanguage } from '@/lib/i18n';
import { colors, fonts, radii, spacing } from '@/lib/theme';

function ServerSessionEffects({ server }: { server: SavedServer }) {
  const serverId = server.id;
  const router = useRouter();
  const qc = useQueryClient();
  const segments = useSegments();
  const { setLanguage } = useLanguage();
  const currentLeaf = segments[segments.length - 1];
  const isAuthScreen = currentLeaf === 'sign-in' || currentLeaf === 'two-factor';
  const meQuery = useMe(serverId, !isAuthScreen);
  const [unreachableServerId, setUnreachableServerId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setActiveServerId(serverId);
  }, [serverId]);

  useEffect(() => {
    if (isAuthScreen) {
      return;
    }
    void getServerToken(serverId).then((token) => {
      if (!token) {
        router.replace(`/${serverId}/sign-in`);
      }
    });
  }, [serverId, isAuthScreen, router]);

  useEffect(() => {
    const unsubUnauth = onServerUnauthenticated((id) => {
      if (id === serverId && !isAuthScreen) {
        setUnreachableServerId(null);
        void clearServerQueries(qc, serverId);
        router.replace(`/${serverId}/sign-in`);
      }
    });
    const unsubUnreachable = onServerUnreachable((id) => {
      if (id === serverId && !isAuthScreen) {
        setUnreachableServerId(serverId);
      }
    });
    const unsubReachable = onServerReachable((id) => {
      if (id === serverId) {
        setUnreachableServerId((prev) => (prev === serverId ? null : prev));
      }
    });
    return () => {
      unsubUnauth();
      unsubUnreachable();
      unsubReachable();
    };
  }, [serverId, isAuthScreen, qc, router]);

  useEffect(() => {
    if (meQuery.data) {
      const targetLang = meQuery.data.user?.language || meQuery.data.organization?.language;
      if (targetLang && isLanguage(targetLang)) {
        setLanguage(targetLang);
      }
    }
  }, [meQuery.data, setLanguage]);

  const handleRetry = useCallback(async () => {
    setRetrying(true);
    try {
      const ok = await checkServerReachable(serverId);
      if (ok) {
        setUnreachableServerId(null);
        await qc.refetchQueries({ queryKey: [serverId], type: 'active' });
      }
    } finally {
      setRetrying(false);
    }
  }, [qc, serverId]);

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await signOutServer(serverId);
      await clearServerQueries(qc, serverId);
      setUnreachableServerId(null);
      router.replace(`/${serverId}/sign-in`);
    } finally {
      setLoggingOut(false);
    }
  }, [qc, router, serverId]);

  const handleExitDemo = useCallback(async () => {
    await removeServerRecord(serverId);
    await clearServerQueries(qc, serverId);
    resetDemoState();
    router.replace('/');
  }, [qc, router, serverId]);

  const isDemo = isDemoServer(serverId);
  const unreachable = unreachableServerId === serverId;
  const showTimeoutOverlay =
    !isAuthScreen &&
    !isDemo &&
    (unreachable || (meQuery.isError && !meQuery.data && isConnectionTimeoutError(meQuery.error)));

  return (
    <>
      {isDemo && !isAuthScreen ? (
        <View style={styles.demoBar}>
          <Text style={styles.demoText} numberOfLines={1}>
            {t('Demo Mode · Local sample data')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleExitDemo()}
            style={styles.exitDemoBtn}
          >
            <Text style={styles.exitDemoText}>{t('Exit Demo')}</Text>
          </Pressable>
        </View>
      ) : null}
      {showTimeoutOverlay ? (
        <ConnectionTimeoutView
          serverName={server.name}
          serverAddress={server.address}
          retrying={retrying}
          loggingOut={loggingOut}
          onRetry={() => void handleRetry()}
          onLogout={() => void handleLogout()}
        />
      ) : null}
    </>
  );
}

export default function ServerLayout() {
  const { server: serverId } = useLocalSearchParams<{ server: string }>();
  const server = getServerById(serverId);

  if (!serverId || !server) {
    return <Redirect href="/" />;
  }

  return (
    <ServerProvider server={server}>
      <ServerSessionEffects server={server} />
      <Stack
        screenOptions={{
          headerShown: false,
          headerStyle: { backgroundColor: colors.panel },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontFamily: fonts.semiBold, fontSize: 14 },
          contentStyle: { backgroundColor: colors.app },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="two-factor" options={{ headerShown: false }} />
        <Stack.Screen name="terminal" options={{ headerShown: false }} />
        <Stack.Screen name="files" options={{ headerShown: false }} />
        <Stack.Screen name="smb" options={{ headerShown: false }} />
        <Stack.Screen name="storage/index" options={{ headerShown: false }} />
        <Stack.Screen name="storage/[drive]" options={{ headerShown: false }} />
        <Stack.Screen name="docker/index" options={{ headerShown: false }} />
        <Stack.Screen name="docker/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="vms/index" options={{ headerShown: false }} />
        <Stack.Screen name="vms/[name]" options={{ headerShown: false }} />
        <Stack.Screen name="automations" options={{ headerShown: false }} />
        <Stack.Screen name="web-settings" options={{ headerShown: false }} />
        <Stack.Screen name="connect" options={{ headerShown: false }} />
        <Stack.Screen name="compute" options={{ headerShown: false }} />
        <Stack.Screen name="panel-settings" options={{ headerShown: false }} />
        <Stack.Screen name="ai-agents" options={{ headerShown: false }} />
        <Stack.Screen name="skills" options={{ headerShown: false }} />
        <Stack.Screen name="settings/services" options={{ headerShown: false }} />
        <Stack.Screen name="settings/[section]" options={{ headerShown: false }} />
        <Stack.Screen name="monitoring" options={{ headerShown: false }} />
        <Stack.Screen name="alerts" options={{ headerShown: false }} />
        <Stack.Screen name="systems" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        <Stack.Screen name="app-settings" options={{ headerShown: false }} />
      </Stack>
    </ServerProvider>
  );
}

const styles = StyleSheet.create({
  demoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: '#191438',
    borderBottomWidth: 1,
    borderBottomColor: colors.purple,
  },
  demoText: {
    flex: 1,
    color: colors.ink,
    fontSize: 11.5,
    fontWeight: '600',
  },
  exitDemoBtn: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(139, 92, 246, 0.2)',
    borderWidth: 1,
    borderColor: colors.purple,
  },
  exitDemoText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
});
