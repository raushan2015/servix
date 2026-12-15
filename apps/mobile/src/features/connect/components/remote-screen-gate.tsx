// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectScope } from '@servix/types';
import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { useCurrentServer } from '@/features/servers/server-context';
import { colors } from '@/lib/theme';
import { RemotePeerUnsupportedState } from './remote-peer-banner';

/**
 * Unmounts unsupported local screen views whenever a remote connected peer is active,
 * preventing local requests, subscriptions, or WebSockets from executing underneath.
 * When `requiredScope` is provided, permits rendering on remote peers that grant that scope.
 */
export function RemoteScreenGate({
  feature,
  showBack = true,
  requiredScope,
  requiresRemoteAdmin = true,
  children,
}: {
  feature: string;
  showBack?: boolean;
  requiredScope?: ConnectScope;
  requiresRemoteAdmin?: boolean;
  children: ReactNode;
}) {
  const { isRemotePeer, activePeer, hasScope } = useCurrentServer();
  if (isRemotePeer) {
    const allowed =
      Boolean(requiredScope) &&
      (!requiresRemoteAdmin || Boolean(activePeer?.supportsRemoteAdmin)) &&
      hasScope(requiredScope!);
    if (!allowed) {
      return (
        <View style={styles.screen}>
          <AppHeader title={feature} showBack={showBack} />
          <RemotePeerUnsupportedState featureName={feature} />
        </View>
      );
    }
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
});
