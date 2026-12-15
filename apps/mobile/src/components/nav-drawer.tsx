// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Activity,
  Bell,
  Bot,
  CalendarClock,
  ChevronDown,
  Coffee,
  Folder,
  HardDrive,
  Home,
  Layers,
  Monitor,
  Network,
  Plus,
  Server,
  ServerCog,
  Settings,
  Smartphone,
  Terminal,
  User,
  X,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useCurrentServer } from '@/features/servers/server-context';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { getServers, type SavedServer } from '@/lib/servers';
import { openBuyMeACoffee } from '@/lib/external-links';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { Logo } from './logo';

export type NavRouteKey =
  | 'dashboard'
  | 'terminal'
  | 'files'
  | 'smb'
  | 'storage'
  | 'docker'
  | 'containers'
  | 'vms'
  | 'services'
  | 'monitoring'
  | 'automation'
  | 'chat'
  | 'ai-agents'
  | 'skills'
  | 'notifications'
  | 'settings'
  | 'connect'
  | 'compute'
  | 'panel-settings'
  | 'profile'
  | 'app-settings'
  | 'buy-me-a-coffee';

export interface NavDrawerProps {
  visible: boolean;
  activeKey?: NavRouteKey;
  onClose: () => void;
}

export function NavDrawer({ visible, activeKey = 'dashboard', onClose }: NavDrawerProps) {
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
  const me = meQuery.data;
  const [serverListOpen, setServerListOpen] = useState(false);

  const savedServers: SavedServer[] = visible ? getServers() : [];

  const canDocker = !me || hasAreaAccess(me, 'docker');
  const canVms = !me || hasAreaAccess(me, 'vms');
  const canFiles = !me || hasAreaAccess(me, 'files');
  const canStorage = !me || hasAreaAccess(me, 'storage');
  const canSettings = !me || hasAreaAccess(me, 'settings');
  const canManage = !me || hasPermission(me, 'server:manage');
  const canConnect = !me || hasPermission(me, 'connect:read');

  const navigateTo = (path: string) => {
    onClose();
    router.push(path as never);
  };

  const primaryItems: {
    key: NavRouteKey;
    label: string;
    icon: React.ReactNode;
    path: string;
    visible: boolean;
  }[] = [
    {
      key: 'dashboard',
      label: t('Dashboard'),
      icon: <Home size={18} color={activeKey === 'dashboard' ? colors.white : colors.ink2} />,
      path: `/${serverId}`,
      visible: true,
    },
    {
      key: 'terminal',
      label: t('Terminal'),
      icon: <Terminal size={18} color={activeKey === 'terminal' ? colors.white : colors.ink2} />,
      path: `/${serverId}/terminal`,
      visible: canManage,
    },
    {
      key: 'files',
      label: t('File Manager'),
      icon: <Folder size={18} color={activeKey === 'files' ? colors.white : colors.ink2} />,
      path: `/${serverId}/files`,
      visible: canFiles,
    },
    {
      key: 'smb',
      label: t('SMB Shares'),
      icon: <Server size={18} color={activeKey === 'smb' ? colors.white : colors.ink2} />,
      path: `/${serverId}/smb`,
      visible: canFiles,
    },
    {
      key: 'storage',
      label: t('Disk Configuration'),
      icon: <HardDrive size={18} color={activeKey === 'storage' ? colors.white : colors.ink2} />,
      path: `/${serverId}/storage`,
      visible: canStorage,
    },
    {
      key: 'docker',
      label: t('Docker'),
      icon: <Layers size={18} color={activeKey === 'docker' ? colors.white : colors.ink2} />,
      path: `/${serverId}/docker`,
      visible: canDocker,
    },
    {
      key: 'vms',
      label: t('Virtual Machine'),
      icon: <Monitor size={18} color={activeKey === 'vms' ? colors.white : colors.ink2} />,
      path: `/${serverId}/vms`,
      visible: canVms,
    },
  ];

  const secondaryItems: {
    key: NavRouteKey;
    label: string;
    icon: React.ReactNode;
    path: string;
    visible: boolean;
  }[] = [
    {
      key: 'services',
      label: t('Services'),
      icon: <ServerCog size={18} color={activeKey === 'services' ? colors.white : colors.ink2} />,
      path: `/${serverId}/settings/services`,
      visible: canSettings,
    },
    {
      key: 'monitoring',
      label: t('Monitoring'),
      icon: <Activity size={18} color={activeKey === 'monitoring' ? colors.white : colors.ink2} />,
      path: `/${serverId}/systems`,
      visible: true,
    },
    {
      key: 'automation',
      label: t('Automation'),
      icon: (
        <CalendarClock size={18} color={activeKey === 'automation' ? colors.white : colors.ink2} />
      ),
      path: `/${serverId}/automations`,
      visible: canSettings,
    },
    {
      key: 'chat',
      label: t('AI Chat'),
      icon: <Bot size={18} color={activeKey === 'chat' ? colors.white : colors.ink2} />,
      path: `/${serverId}/(tabs)/chat`,
      visible: canManage,
    },
    {
      key: 'ai-agents',
      label: t('AI Agents'),
      icon: <Bot size={18} color={activeKey === 'ai-agents' ? colors.white : colors.ink2} />,
      path: `/${serverId}/ai-agents`,
      visible: canManage,
    },
    {
      key: 'skills',
      label: t('Skills'),
      icon: <Layers size={18} color={activeKey === 'skills' ? colors.white : colors.ink2} />,
      path: `/${serverId}/skills`,
      visible: canManage,
    },
    {
      key: 'notifications',
      label: t('Notifications'),
      icon: <Bell size={18} color={activeKey === 'notifications' ? colors.white : colors.ink2} />,
      path: `/${serverId}/(tabs)/notifications`,
      visible: true,
    },
    {
      key: 'connect',
      label: t('Servix Connect'),
      icon: <Network size={18} color={activeKey === 'connect' ? colors.white : colors.ink2} />,
      path: `/${serverId}/connect`,
      visible: canConnect,
    },
    {
      key: 'compute',
      label: t('Servix Compute'),
      icon: <Layers size={18} color={activeKey === 'compute' ? colors.white : colors.ink2} />,
      path: `/${serverId}/compute`,
      visible: !me || hasPermission(me, 'compute:capacity:read'),
    },
  ];

  const footerItems: {
    key: NavRouteKey;
    label: string;
    icon: React.ReactNode;
    path?: string;
    onPress?: () => void;
  }[] = [
    {
      key: 'settings',
      label: t('Settings'),
      icon: <Settings size={18} color={activeKey === 'settings' ? colors.white : colors.ink2} />,
      path: `/${serverId}/web-settings`,
    },
    {
      key: 'panel-settings',
      label: t('Panel Settings'),
      icon: <ServerCog size={18} color={activeKey === 'panel-settings' ? colors.white : colors.ink2} />,
      path: `/${serverId}/panel-settings`,
    },
    {
      key: 'profile',
      label: t('Profile'),
      icon: <User size={18} color={activeKey === 'profile' ? colors.white : colors.ink2} />,
      path: `/${serverId}/profile`,
    },
    {
      key: 'app-settings',
      label: t('App settings'),
      icon: (
        <Smartphone size={18} color={activeKey === 'app-settings' ? colors.white : colors.ink2} />
      ),
      path: `/${serverId}/app-settings`,
    },
    {
      key: 'buy-me-a-coffee',
      label: t('Buy Me a Coffee'),
      icon: <Coffee size={18} color={colors.amber} />,
      onPress: () => {
        onClose();
        void openBuyMeACoffee();
      },
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType={Platform.OS === 'web' ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.drawer}>
          <View style={styles.header}>
            <Logo size="sm" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Close menu')}
              onPress={onClose}
              style={styles.closeBtn}
            >
              <X size={20} color={colors.ink2} />
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => setServerListOpen((prev) => !prev)}
            style={styles.serverSelector}
          >
            <View style={styles.serverIconBox}>
              <Server size={18} color={isRemotePeer ? colors.cyan : colors.brand2} />
            </View>
            <View style={styles.serverTextCol}>
              <Text style={styles.serverName} numberOfLines={1}>
                {isRemotePeer ? (activePeer?.displayName ?? t('Remote server')) : server.name}
              </Text>
              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.onlineDot,
                    isRemotePeer && (activePeer?.availabilityStatus ?? peerStatusLabel) !== 'online'
                      ? {
                          backgroundColor:
                            (activePeer?.availabilityStatus ?? peerStatusLabel) === 'reconnecting'
                              ? colors.amber
                              : colors.red,
                        }
                      : null,
                  ]}
                />
                <Text style={styles.onlineLabel}>
                  {isRemotePeer
                    ? (activePeer?.availabilityStatus ?? peerStatusLabel) === 'online'
                      ? t('Connected peer')
                      : t('Offline peer')
                    : t('Local server')}
                </Text>
              </View>
            </View>
            <ChevronDown size={16} color={colors.muted} />
          </Pressable>

          {serverListOpen ? (
            <View style={styles.serverDropdown}>
              {trustedPeers.length > 0 || isRemotePeer ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setActivePeerId(null);
                      setServerListOpen(false);
                    }}
                    style={[
                      styles.serverOption,
                      !activePeerId && styles.serverOptionActive,
                    ]}
                  >
                    <View style={styles.onlineDot} />
                    <View style={styles.serverOptionMeta}>
                      <Text style={styles.serverOptionName} numberOfLines={1}>
                        {server.name}
                      </Text>
                      <Text style={styles.serverOptionAddr} numberOfLines={1}>
                        {t('Local server')}
                      </Text>
                    </View>
                  </Pressable>
                  {trustedPeers.map((peer) => (
                    <Pressable
                      key={peer.id}
                      accessibilityRole="button"
                      onPress={() => {
                        setActivePeerId(peer.id);
                        setServerListOpen(false);
                      }}
                      style={[
                        styles.serverOption,
                        activePeerId === peer.id && styles.serverOptionActive,
                      ]}
                    >
                      <View
                        style={[
                          styles.onlineDot,
                          peer.availabilityStatus !== 'online'
                            ? {
                                backgroundColor:
                                  peer.availabilityStatus === 'reconnecting'
                                    ? colors.amber
                                    : colors.red,
                              }
                            : null,
                        ]}
                      />
                      <View style={styles.serverOptionMeta}>
                        <Text style={styles.serverOptionName} numberOfLines={1}>
                          {peer.displayName}
                        </Text>
                        <Text style={styles.serverOptionAddr} numberOfLines={1}>
                          {peer.roleLabel ? `${peer.roleLabel} · ` : ''}
                          {peer.primaryAddress}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </>
              ) : null}
              {savedServers.map((s) => (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setServerListOpen(false);
                    navigateTo(`/${s.id}`);
                  }}
                  style={[
                    styles.serverOption,
                    !isRemotePeer && s.id === serverId && styles.serverOptionActive,
                  ]}
                >
                  <View style={styles.onlineDot} />
                  <View style={styles.serverOptionMeta}>
                    <Text style={styles.serverOptionName} numberOfLines={1}>
                      {s.name}
                    </Text>
                    <Text style={styles.serverOptionAddr} numberOfLines={1}>
                      {s.address}
                    </Text>
                  </View>
                </Pressable>
              ))}
              {canConnect ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setServerListOpen(false);
                    navigateTo(`/${serverId}/connect`);
                  }}
                  style={styles.manageServersBtn}
                >
                  <Network size={14} color={colors.brand2} />
                  <Text style={styles.manageServersText}>{t('Manage Connections')}</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setServerListOpen(false);
                  navigateTo('/?list=1');
                }}
                style={styles.manageServersBtn}
              >
                <Plus size={14} color={colors.brand2} />
                <Text style={styles.manageServersText}>{t('Switch / Add Server')}</Text>
              </Pressable>
            </View>
          ) : null}

          <ScrollView
            style={styles.navScroll}
            contentContainerStyle={styles.navContent}
            showsVerticalScrollIndicator={false}
          >
            {primaryItems
              .filter((item) => item.visible)
              .map((item) => {
                const isActive = activeKey === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => navigateTo(item.path)}
                    style={[styles.navItem, isActive && styles.navItemActive]}
                  >
                    {item.icon}
                    <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}

            <View style={styles.divider} />

            {secondaryItems
              .filter((item) => item.visible)
              .map((item) => {
                const isActive = activeKey === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => navigateTo(item.path)}
                    style={[styles.navItem, isActive && styles.navItemActive]}
                  >
                    {item.icon}
                    <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}

            <View style={styles.divider} />

            {footerItems.map((item) => {
              const isActive = activeKey === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  onPress={() => (item.onPress ? item.onPress() : navigateTo(item.path!))}
                  style={[styles.navItem, isActive && styles.navItemActive]}
                >
                  {item.icon}
                  <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        <Pressable style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(1, 6, 14, 0.72)',
  },
  drawer: {
    width: '78%',
    maxWidth: 310,
    backgroundColor: colors.sidebar,
    borderRightWidth: 1,
    borderRightColor: colors.line,
    paddingTop: 48,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  backdrop: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.panel2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  serverIconBox: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    backgroundColor: colors.panel3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverTextCol: {
    flex: 1,
    gap: 1,
  },
  serverName: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.green,
  },
  onlineLabel: {
    color: colors.ink2,
    fontSize: 10.5,
  },
  serverDropdown: {
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.xs,
    marginBottom: spacing.md,
    gap: 4,
  },
  serverOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  serverOptionActive: {
    backgroundColor: colors.navPill,
  },
  serverOptionMeta: {
    flex: 1,
  },
  serverOptionName: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '600',
  },
  serverOptionAddr: {
    color: colors.muted,
    fontSize: 11,
  },
  manageServersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  manageServersText: {
    color: colors.brand2,
    fontSize: 12,
    fontWeight: '600',
  },
  navScroll: {
    flex: 1,
  },
  navContent: {
    gap: 4,
    paddingBottom: spacing.lg,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  navItemActive: {
    backgroundColor: colors.brandDeep,
  },
  navLabel: {
    color: colors.ink2,
    fontSize: 12.5,
    fontWeight: '500',
  },
  navLabelActive: {
    color: colors.white,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: colors.line,
    marginVertical: spacing.sm,
  },
});
