// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useSavedServers } from '@/lib/servers';
import { clearServerQueries } from '@/lib/query-cache';
import { AddServerView } from '@/features/servers/add-server-view';
import { ServersView } from '@/features/servers/servers-view';
import { colors } from '@/lib/theme';

export default function IndexScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { list } = useLocalSearchParams<{ list?: string }>();
  const { servers, activeServerId } = useSavedServers();

  if (servers.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <AddServerView
          onServerReady={(serverId) => {
            router.replace(`/${serverId}/sign-in`);
          }}
          onDemoReady={(serverId) => {
            router.replace(`/${serverId}/(tabs)`);
          }}
        />
      </SafeAreaView>
    );
  }

  if (servers.length === 1 && list !== '1') {
    const first = servers[0];
    const targetId = activeServerId ?? first?.id;
    if (targetId) {
      return <Redirect href={`/${targetId}/(tabs)`} />;
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ServersView
        onSelectServer={(serverId, signedIn) => {
          router.replace(signedIn ? `/${serverId}/(tabs)` : `/${serverId}/sign-in`);
        }}
        onAddServer={() => {
          router.push('/add-server');
        }}
        onClearServerCache={(serverId) => {
          void clearServerQueries(qc, serverId);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});
