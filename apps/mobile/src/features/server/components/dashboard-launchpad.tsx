// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostOverview } from '@servix/types';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Activity,
  Bot,
  CalendarClock,
  ChevronRight,
  Clock,
  Folder,
  HardDrive,
  Layers,
  Monitor,
  Server,
  ServerCog,
  Terminal,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/card';
import { uptimeLong } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { GaugeRingSvg } from './gauge-ring-svg';

export interface DashboardLaunchpadProps {
  serverId: string;
  serverName: string;
  userName?: string | null;
  overview: HostOverview;
  onPressSystemStatus?: () => void;
}

function getGreeting(name: string): string {
  const hour = new Date().getHours();
  if (hour < 12) return t('Good Morning, {name}', { name });
  if (hour < 18) return t('Good Afternoon, {name}', { name });
  return t('Good Evening, {name}', { name });
}

function computeDiskPct(overview: HostOverview): number {
  let used = 0;
  let cap = 0;
  for (const d of overview.disks) {
    if (d.used != null && d.capacity != null && d.capacity > 0) {
      used += d.used;
      cap += d.capacity;
    }
  }
  if (cap <= 0) return 0;
  return Math.round((used / cap) * 100);
}

export function DashboardLaunchpad({
  serverId,
  serverName,
  userName,
  overview,
  onPressSystemStatus,
}: DashboardLaunchpadProps) {
  const router = useRouter();
  const displayName = userName?.trim().split(/\s+/)[0] || 'Raushan';
  const diskPct = computeDiskPct(overview);

  const tiles = [
    {
      key: 'terminal',
      title: t('Terminal'),
      bg: '#161332',
      border: '#3f2e86',
      iconBg: '#5e3bee',
      icon: <Terminal size={26} color={colors.white} />,
      onPress: () => router.push(`/${serverId}/terminal` as never),
    },
    {
      key: 'storage',
      title: t('Disk Configuration'),
      bg: '#0c213d',
      border: '#1d4d8c',
      iconBg: '#1c7ed6',
      icon: <HardDrive size={26} color={colors.white} />,
      onPress: () => router.push(`/${serverId}/storage` as never),
    },
    {
      key: 'files',
      title: t('File Manager'),
      bg: '#271e12',
      border: '#6b4e1e',
      iconBg: '#e59a28',
      icon: <Folder size={26} color={colors.white} />,
      onPress: () => router.push(`/${serverId}/files` as never),
    },
    {
      key: 'docker',
      title: t('Docker'),
      bg: '#0b203b',
      border: '#1c4d89',
      iconBg: '#228be6',
      icon: <Layers size={26} color={colors.white} />,
      onPress: () => router.push(`/${serverId}/docker` as never),
    },
    {
      key: 'vms',
      title: t('Virtual Machine'),
      bg: '#0a2630',
      border: '#195e73',
      iconBg: '#15aabf',
      icon: <Monitor size={26} color={colors.white} />,
      onPress: () => router.push(`/${serverId}/vms` as never),
    },
    {
      key: 'chat',
      title: t('AI Chat'),
      bg: '#1b1435',
      border: '#4a3394',
      iconBg: '#7950f2',
      icon: <Bot size={26} color={colors.white} />,
      onPress: () => router.push(`/${serverId}/(tabs)/chat` as never),
    },
  ];

  const quickChips = [
    {
      key: 'services',
      label: t('Services'),
      icon: <ServerCog size={15} color={colors.green} />,
      onPress: () => router.push(`/${serverId}/settings/services` as never),
    },
    {
      key: 'automation',
      label: t('Automation'),
      icon: <CalendarClock size={15} color={colors.amber} />,
      onPress: () => router.push(`/${serverId}/automations` as never),
    },
    {
      key: 'monitoring',
      label: t('Monitoring'),
      icon: <Activity size={15} color={colors.cyan} />,
      onPress: () => router.push(`/${serverId}/systems` as never),
    },
    {
      key: 'chat',
      label: t('AI Chat'),
      icon: <Bot size={15} color={colors.purple} />,
      onPress: () => router.push(`/${serverId}/(tabs)/chat` as never),
    },
  ];

  return (
    <View style={styles.container}>
      {/* Hero Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroTextCol}>
          <Text style={styles.greetingText}>{getGreeting(displayName)}</Text>
          <View style={styles.serverStatusRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.serverStatusText} numberOfLines={1}>
              {serverName} • {t('Online')}
            </Text>
          </View>
        </View>
        <View style={styles.heroRackBadge}>
          <Server size={28} color={colors.brand2} />
        </View>
      </View>

      {/* 2x3 Key Functions Grid */}
      <View style={styles.tilesGrid}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.key}
            accessibilityRole="button"
            accessibilityLabel={tile.title}
            onPress={tile.onPress}
            style={({ pressed }) => [
              styles.tileCard,
              { backgroundColor: tile.bg, borderColor: tile.border },
              pressed && styles.tilePressed,
            ]}
          >
            <View style={[styles.tileIconBox, { backgroundColor: tile.iconBg }]}>
              {tile.icon}
            </View>
            <Text style={styles.tileTitle}>{tile.title}</Text>
          </Pressable>
        ))}
      </View>

      {/* Secondary Quick Access Chips */}
      <View style={styles.quickChipRow}>
        {quickChips.map((chip) => (
          <Pressable
            key={chip.key}
            accessibilityRole="button"
            onPress={chip.onPress}
            style={styles.quickChip}
          >
            {chip.icon}
            <Text style={styles.quickChipLabel}>{chip.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* System Status 3-Ring Gauge Card */}
      <Card style={styles.statusCard}>
        <Pressable
          accessibilityRole="button"
          onPress={onPressSystemStatus}
          style={styles.statusHeader}
        >
          <Text style={styles.statusTitle}>{t('System Status')}</Text>
          <ChevronRight size={18} color={colors.muted} />
        </Pressable>

        <View style={styles.ringsRow}>
          <View style={styles.ringCol}>
            <GaugeRingSvg
              pct={overview.cpu.usagePct}
              color={colors.green}
              label={t('CPU')}
              size={60}
            />
            <Text style={styles.ringLabel}>{t('CPU')}</Text>
          </View>
          <View style={styles.ringCol}>
            <GaugeRingSvg
              pct={overview.memory.usedPct}
              color={colors.brand}
              label={t('RAM')}
              size={60}
            />
            <Text style={styles.ringLabel}>{t('RAM')}</Text>
          </View>
          <View style={styles.ringCol}>
            <GaugeRingSvg
              pct={diskPct}
              color={colors.purple}
              label={t('Disk')}
              size={60}
            />
            <Text style={styles.ringLabel}>{t('Disk')}</Text>
          </View>
        </View>

        <View style={styles.uptimeFooter}>
          <View style={styles.uptimeLeft}>
            <Clock size={14} color={colors.muted} />
            <Text style={styles.uptimeLabel}>{t('Uptime')}</Text>
          </View>
          <Text style={styles.uptimeValue}>{uptimeLong(overview.system.uptimeSeconds)}</Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.panel,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    padding: spacing.md,
    gap: spacing.sm,
  },
  heroTextCol: {
    flex: 1,
    gap: 2,
  },
  greetingText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  serverStatusRow: {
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
  serverStatusText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  hostSubtext: {
    color: colors.muted,
    fontSize: 10,
  },
  heroRackBadge: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.navPill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tilesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tileCard: {
    width: '47.5%',
    flexGrow: 1,
    borderRadius: radii.card,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tilePressed: {
    opacity: 0.85,
  },
  tileIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  quickChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickChip: {
    flex: 1,
    minWidth: '22%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.panel,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  quickChipLabel: {
    color: colors.ink,
    fontSize: 10.5,
    fontWeight: '600',
  },
  statusCard: {
    gap: spacing.sm,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  ringsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 2,
  },
  ringCol: {
    alignItems: 'center',
    gap: 4,
  },
  ringLabel: {
    color: colors.ink2,
    fontSize: 10.5,
    fontWeight: '600',
  },
  uptimeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  uptimeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  uptimeLabel: {
    color: colors.muted,
    fontSize: 11,
  },
  uptimeValue: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '600',
  },
});
