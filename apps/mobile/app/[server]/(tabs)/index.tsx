// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ServerView } from '@/features/server/server-view';
import { useCurrentServer } from '@/features/servers/server-context';
import { colors } from '@/lib/theme';

export default function HomeTabScreen() {
  const { serverId } = useCurrentServer();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ServerView serverId={serverId} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});
