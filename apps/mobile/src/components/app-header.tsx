import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, Bell, Menu } from 'lucide-react-native';
import { useRouter } from 'expo-router';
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
  const { server, serverId } = useCurrentServer();
  const notificationsQuery = useNotifications(serverId);
  const unreadCount = notificationsQuery.data?.unread ?? 0;
  const [drawerOpen, setDrawerOpen] = useState(false);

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
                  <View style={styles.onlineDot} />
                  <Text style={styles.featureSubtitle} numberOfLines={1}>
                    {subtitle ?? server.name}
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
});
