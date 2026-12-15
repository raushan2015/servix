// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectRoleLabel } from '@servix/types';
import { useRouter } from 'expo-router';
import { AlertTriangle, Eye, Server } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { StatusPill } from '@/components/status-pill';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export function formatRoleLabel(role: ConnectRoleLabel | null, custom?: string | null): string | null {
  if (!role) return null;
  if (role === 'custom') return custom?.trim() || t('Custom');
  const map: Record<Exclude<ConnectRoleLabel, 'custom'>, string> = {
    production: t('Production'),
    development: t('Development'),
    staging: t('Staging'),
    backup: t('Backup'),
    dedicated_compute: t('Dedicated Compute'),
  };
  return map[role];
}

export function RemotePeerBanner() {
  const { activePeer, peerStatusLabel, isRemotePeer, setActivePeerId } = useCurrentServer();
  if (!isRemotePeer) return null;

  const statusText = activePeer?.availabilityStatus ?? peerStatusLabel ?? 'offline';
  const offline = statusText !== 'online';
  const roleText = activePeer ? formatRoleLabel(activePeer.roleLabel, activePeer.customRoleLabel) : null;
  const displayName = activePeer?.displayName ?? t('Remote server');

  return (
    <View style={[styles.banner, offline ? styles.bannerOffline : styles.bannerOnline]}>
      <View style={styles.bannerTop}>
        <View style={styles.titleRow}>
          {offline ? (
            <AlertTriangle size={15} color={colors.red} />
          ) : (
            <Eye size={15} color={colors.brand2} />
          )}
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
          {roleText ? (
            <StatusPill
              label={roleText}
              tone={activePeer?.roleLabel === 'production' ? 'warning' : 'info'}
            />
          ) : null}
        </View>
        <Button
          label={t('Local')}
          size="sm"
          variant="secondary"
          onPress={() => setActivePeerId(null)}
        />
      </View>
      <Text style={styles.subtitle}>
        {offline
          ? t('Remote server is {status}. Live metrics are unavailable.', {
              status: statusText,
            })
          : activePeer?.outboundAccessLevel === 'full_admin' && activePeer?.supportsRemoteAdmin
            ? t('Full remote administration active via Servix Connect.')
            : activePeer?.outboundAccessLevel === 'custom' && activePeer?.supportsRemoteAdmin
              ? t('Custom remote access ({count} permissions) via Servix Connect.', {
                  count: activePeer.outboundPermissions.length,
                })
              : t('Read-only remote monitoring via Servix Connect.')}
      </Text>
    </View>
  );
}

export function RemotePeerUnsupportedState({ featureName }: { featureName: string }) {
  const router = useRouter();
  const { serverId, activePeer, setActivePeerId } = useCurrentServer();

  return (
    <View style={styles.unsupportedWrap}>
      <Card style={styles.unsupportedCard}>
        <View style={styles.iconBadge}>
          <Server size={24} color={colors.brand2} />
        </View>
        <Text style={styles.unsupportedTitle}>{featureName}</Text>
        <Text style={styles.unsupportedBody}>
          {t(
            '{feature} is not enabled for remote server {server}. Servix Connect supports read-only monitoring on Dashboard, Docker, VMs, Systems, and Services.',
            { feature: featureName, server: activePeer?.displayName ?? t('Remote server') },
          )}
        </Text>
        <View style={styles.unsupportedActions}>
          <Button
            label={t('Remote Dashboard')}
            variant="secondary"
            onPress={() => router.replace(`/${serverId}/(tabs)` as never)}
          />
          <Button
            label={t('Switch to Local Server')}
            onPress={() => setActivePeerId(null)}
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: 4,
  },
  bannerOnline: {
    backgroundColor: 'rgba(47, 132, 252, 0.12)',
    borderColor: 'rgba(47, 132, 252, 0.45)',
  },
  bannerOffline: {
    backgroundColor: 'rgba(240, 67, 90, 0.12)',
    borderColor: 'rgba(240, 67, 90, 0.45)',
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  name: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 11.5,
  },
  unsupportedWrap: {
    flex: 1,
    backgroundColor: colors.app,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  unsupportedCard: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(47, 132, 252, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unsupportedTitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  unsupportedBody: {
    color: colors.ink2,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  unsupportedActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
