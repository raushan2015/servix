// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, Bell, Check, ChevronDown, Menu, Network, Plus, Radar, Server } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { formatRoleLabel } from '@/features/connect/components/remote-peer-banner';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { useNotifications } from '@/features/notifications/api/queries';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { Logo } from './logo';
import { NavDrawer, type NavRouteKey } from './nav-drawer';

export interface AppHeaderProps {
  activeNav?: NavRouteKey;
  title?: string;
  subtitle?: string;
  badge?: React.ReactNode;
  showBack?: boolean;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}

export function AppHeader({
  activeNav = 'dashboard',
  title,
  subtitle,
  badge,
  showBack = false,
  onBack,
  rightSlot,
}: AppHeaderProps) {
  const router = useRouter();
  const {
    server,
    serverId,
    trustedPeers,
    activePeerId,
    activePeer,
    peerStatusLabel,
    isRemotePeer,
    setActivePeerId,
  } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canConnect = !meQuery.data || hasPermission(meQuery.data, 'connect:read');
  const canSwitchPeers = canConnect || trustedPeers.length > 0 || isRemotePeer;
  const notificationsQuery = useNotifications(serverId);
  const unreadCount = notificationsQuery.data?.unread ?? 0;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const activeName = isRemotePeer ? (activePeer?.displayName ?? t('Remote server')) : server.name;
  const effectiveStatus = activePeer?.availabilityStatus ?? peerStatusLabel ?? 'offline';
  const activeDotColor = !isRemotePeer
    ? colors.green
    : effectiveStatus === 'online'
      ? colors.green
      : effectiveStatus === 'reconnecting'
        ? colors.amber
        : colors.red;

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else if (activeNav === 'settings') {
      router.replace(`/${serverId}/web-settings` as never);
    } else {
      router.replace(`/${serverId}` as never);
    }
  };

  return (
    <>
      <View style={styles.bar}>
        <View style={styles.leftRow}>
          {showBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Back')}
              onPress={handleBack}
              style={styles.iconBtn}
            >
              <ArrowLeft size={20} color={colors.white} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Open navigation menu')}
              onPress={() => setDrawerOpen(true)}
              style={styles.iconBtn}
            >
              <Menu size={22} color={colors.white} />
            </Pressable>
          )}

          {title ? (
            <View style={styles.featureHeaderRow}>
              {badge ? <View style={styles.badgeWrap}>{badge}</View> : null}
              <View style={styles.titleCol}>
                <Text style={styles.featureTitle} numberOfLines={1}>
                  {title}
                </Text>
                <View style={styles.subtitleRow}>
                  <View style={[styles.onlineDot, { backgroundColor: activeDotColor }]} />
                  <Text style={styles.featureSubtitle} numberOfLines={1}>
                    {subtitle ?? activeName}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {!title ? (
          <View style={styles.centerBrandRow}>
            <Logo size="sm" />
          </View>
        ) : null}

        <View style={styles.rightRow}>
          {rightSlot}
          {canSwitchPeers ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Select Server')}
              onPress={() => setSwitcherOpen(true)}
              style={[styles.serverPill, isRemotePeer && styles.serverPillRemote]}
            >
              <View style={[styles.onlineDot, { backgroundColor: activeDotColor }]} />
              <Text style={styles.serverPillText} numberOfLines={1}>
                {activeName}
              </Text>
              <ChevronDown size={13} color={colors.muted} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Notifications')}
            onPress={() => router.push(`/${serverId}/(tabs)/notifications` as never)}
            style={styles.iconBtn}
          >
            <Bell size={20} color={colors.white} />
            {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
          </Pressable>
        </View>
      </View>

      <Modal
        visible={switcherOpen}
        transparent
        animationType={Platform.OS === 'web' ? 'none' : 'fade'}
        onRequestClose={() => setSwitcherOpen(false)}
      >
        <Pressable style={styles.switcherBackdrop} onPress={() => setSwitcherOpen(false)}>
          <Pressable style={styles.switcherCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.switcherTitle}>{t('Select Server')}</Text>
            <ScrollView style={styles.switcherScroll}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setActivePeerId(null);
                  setSwitcherOpen(false);
                }}
                style={[styles.switcherRow, !activePeerId && styles.switcherRowActive]}
              >
                <Server size={15} color={colors.brand2} />
                <View style={styles.switcherRowMeta}>
                  <Text style={styles.switcherRowName} numberOfLines={1}>
                    {server.name}
                  </Text>
                  <Text style={styles.switcherRowSub} numberOfLines={1}>
                    {t('Local server')} · {server.address}
                  </Text>
                </View>
                {!activePeerId ? <Check size={15} color={colors.brand2} /> : null}
              </Pressable>

              {trustedPeers.map((peer) => {
                const selected = peer.id === activePeerId;
                const dotColor =
                  peer.availabilityStatus === 'online'
                    ? colors.green
                    : peer.availabilityStatus === 'reconnecting'
                      ? colors.amber
                      : colors.red;
                const roleLabel = formatRoleLabel(peer.roleLabel, peer.customRoleLabel);
                return (
                  <Pressable
                    key={peer.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setActivePeerId(peer.id);
                      setSwitcherOpen(false);
                    }}
                    style={[styles.switcherRow, selected && styles.switcherRowActive]}
                  >
                    <View style={[styles.peerDot, { backgroundColor: dotColor }]} />
                    <View style={styles.switcherRowMeta}>
                      <View style={styles.switcherNameLine}>
                        <Text style={styles.switcherRowName} numberOfLines={1}>
                          {peer.displayName}
                        </Text>
                        {roleLabel ? (
                          <Text style={styles.switcherRoleTag}>{roleLabel}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.switcherRowSub} numberOfLines={1}>
                        {peer.availabilityStatus === 'online'
                          ? t('Connected server')
                          : peer.availabilityStatus}{' '}
                        · {peer.primaryAddress}
                      </Text>
                    </View>
                    {selected ? <Check size={15} color={colors.brand2} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>

            {canConnect ? (
              <>
                <View style={styles.switcherDivider} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSwitcherOpen(false);
                    router.push(`/${serverId}/connect` as never);
                  }}
                  style={styles.switcherAction}
                >
                  <Plus size={15} color={colors.brand2} />
                  <Text style={styles.switcherActionText}>{t('Add Server')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSwitcherOpen(false);
                    router.push(`/${serverId}/connect` as never);
                  }}
                  style={styles.switcherAction}
                >
                  <Radar size={15} color={colors.ink2} />
                  <Text style={styles.switcherActionText}>{t('Discover Servers')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSwitcherOpen(false);
                    router.push(`/${serverId}/connect` as never);
                  }}
                  style={styles.switcherAction}
                >
                  <Network size={15} color={colors.ink2} />
                  <Text style={styles.switcherActionText}>{t('Manage Connections')}</Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {drawerOpen ? (
        <NavDrawer
          visible={drawerOpen}
          activeKey={activeNav}
          onClose={() => setDrawerOpen(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.xs,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureHeaderRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badgeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
    gap: 1,
  },
  featureTitle: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  onlineDot: {
    width: 5,
    height: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.green,
  },
  featureSubtitle: {
    color: colors.muted,
    fontSize: 10,
  },
  unreadDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: colors.topbar,
  },
  serverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 112,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    marginRight: 2,
  },
  serverPillRemote: {
    borderColor: colors.cyan,
  },
  serverPillText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  switcherBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(1, 6, 14, 0.72)',
    justifyContent: 'flex-start',
    paddingTop: 58,
    paddingHorizontal: spacing.md,
  },
  switcherCard: {
    backgroundColor: colors.panel,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    padding: spacing.sm,
    maxHeight: '72%',
  },
  switcherTitle: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
  },
  switcherScroll: {
    maxHeight: 260,
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 9,
    borderRadius: radii.md,
  },
  switcherRowActive: {
    backgroundColor: colors.navPill,
  },
  peerDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  switcherRowMeta: {
    flex: 1,
    gap: 1,
  },
  switcherNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  switcherRowName: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  switcherRoleTag: {
    color: colors.amber,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  switcherRowSub: {
    color: colors.muted,
    fontSize: 11,
  },
  switcherDivider: {
    height: 1,
    backgroundColor: colors.line,
    marginVertical: spacing.xs,
  },
  switcherAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 9,
    borderRadius: radii.md,
  },
  switcherActionText: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '600',
  },
});
