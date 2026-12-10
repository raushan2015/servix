import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { useCurrentServer } from '@/features/servers/server-context';
import { colors } from '@/lib/theme';
import { RemotePeerUnsupportedState } from './remote-peer-banner';

/**
 * Unmounts unsupported local screen views whenever a remote connected peer is active,
 * preventing local requests, subscriptions, or WebSockets from executing underneath.
 */
export function RemoteScreenGate({
  feature,
  showBack = true,
  children,
}: {
  feature: string;
  showBack?: boolean;
  children: ReactNode;
}) {
  const { isRemotePeer } = useCurrentServer();
  if (isRemotePeer) {
    return (
      <View style={styles.screen}>
        <AppHeader title={feature} showBack={showBack} />
        <RemotePeerUnsupportedState featureName={feature} />
      </View>
    );
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
});
