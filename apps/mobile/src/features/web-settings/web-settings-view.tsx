// Author: RAUSHAN KUMAR CHAUDHARY
import * as WebBrowser from 'expo-web-browser';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Activity,
  Bell,
  CalendarClock,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  HardDrive,
  Layers,
  Lock,
  Monitor,
  Network,
  Package,
  Power,
  Server,
  ServerCog,
  Settings,
  Shield,
  Sliders,
  Terminal,
  User,
  Users,
  Wrench,
  Zap,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { TextField } from '@/components/text-field';
import { useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useServerOverview } from '@/features/server/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { uptimeLong } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

interface NativeSettingsItem {
  key: string;
  title: string;
  subtitle: string;
  route: (serverId: string) => string;
}

const SETTINGS_PAGES: NativeSettingsItem[] = [
  {
    key: 'system',
    title: tk('System'),
    subtitle: tk('System info, hostname, locale, environment'),
    route: (id) => `/${id}/settings/system`,
  },
  {
    key: 'network',
    title: tk('Network'),
    subtitle: tk('Interfaces, Wi-Fi, Tailscale, WireGuard'),
    route: (id) => `/${id}/settings/network`,
  },
  {
    key: 'security',
    title: tk('Security'),
    subtitle: tk('Firewall (UFW), Fail2ban, open ports'),
    route: (id) => `/${id}/settings/security`,
  },
  {
    key: 'services',
    title: tk('Services'),
    subtitle: tk('Start, stop, restart, and boot services'),
    route: (id) => `/${id}/settings/services`,
  },
  {
    key: 'users-groups',
    title: tk('Users & Groups'),
    subtitle: tk('Linux users, groups, sessions, sudo'),
    route: (id) => `/${id}/settings/users-groups`,
  },
  {
    key: 'processes',
    title: tk('Processes'),
    subtitle: tk('Running processes, CPU & memory, signals'),
    route: (id) => `/${id}/settings/processes`,
  },
  {
    key: 'logs',
    title: tk('Logs'),
    subtitle: tk('System, journald, service, and container logs'),
    route: (id) => `/${id}/settings/logs`,
  },
  {
    key: 'packages-updates',
    title: tk('Packages & Updates'),
    subtitle: tk('Installed packages and system updates'),
    route: (id) => `/${id}/settings/packages-updates`,
  },
  {
    key: 'time',
    title: tk('Time & NTP'),
    subtitle: tk('Timezone, system clock, NTP servers'),
    route: (id) => `/${id}/settings/time`,
  },
  {
    key: 'dns',
    title: tk('DNS & Host Resolution'),
    subtitle: tk('Resolvers, /etc/hosts, lookup test'),
    route: (id) => `/${id}/settings/dns`,
  },
  {
    key: 'remote-access',
    title: tk('Remote Access'),
    subtitle: tk('SSH daemon, authorized keys, active sessions'),
    route: (id) => `/${id}/settings/remote-access`,
  },
  {
    key: 'scheduled-jobs',
    title: tk('Scheduled Jobs'),
    subtitle: tk('Cron jobs, schedules, manual runs'),
    route: (id) => `/${id}/settings/scheduled-jobs`,
  },
  {
    key: 'automations',
    title: tk('Automation'),
    subtitle: tk('Scripts, schedules, and live runs'),
    route: (id) => `/${id}/automations`,
  },
  {
    key: 'certificates',
    title: tk('Certificates'),
    subtitle: tk('TLS certificates, ACME auto-renew, CAs'),
    route: (id) => `/${id}/settings/certificates`,
  },
  {
    key: 'backup-recovery',
    title: tk('Backup & Recovery'),
    subtitle: tk('Backup jobs, history, software RAID'),
    route: (id) => `/${id}/settings/backup-recovery`,
  },
  {
    key: 'boot-kernel',
    title: tk('Boot & Kernel'),
    subtitle: tk('GRUB bootloader, installed kernels, KVM'),
    route: (id) => `/${id}/settings/boot-kernel`,
  },
  {
    key: 'configuration-files',
    title: tk('Configuration Files'),
    subtitle: tk('Browse & edit /etc system files safely'),
    route: (id) => `/${id}/settings/configuration-files`,
  },
  {
    key: 'diagnostics',
    title: tk('Diagnostics'),
    subtitle: tk('Health checks, hardware & storage status'),
    route: (id) => `/${id}/settings/diagnostics`,
  },
  {
    key: 'monitoring',
    title: tk('Monitoring & Alerts'),
    subtitle: tk('Alert rules, notification channels, alerts'),
    route: (id) => `/${id}/settings/monitoring`,
  },
  {
    key: 'advanced',
    title: tk('Advanced'),
    subtitle: tk('Kernel sysctl parameters, THP, page cache'),
    route: (id) => `/${id}/settings/advanced`,
  },
  {
    key: 'tools',
    title: tk('Server Tools'),
    subtitle: tk('Install & manage panel helper utilities'),
    route: (id) => `/${id}/settings/tools`,
  },
  {
    key: 'ups',
    title: tk('UPS & Power'),
    subtitle: tk('Uninterruptible power supply monitoring'),
    route: (id) => `/${id}/settings/ups`,
  },
  {
    key: 'smb',
    title: tk('SMB Shares'),
    subtitle: tk('Samba network file shares & connections'),
    route: (id) => `/${id}/smb`,
  },
  {
    key: 'terminal',
    title: tk('Terminal'),
    subtitle: tk('Interactive root shell & snippets'),
    route: (id) => `/${id}/terminal`,
  },
  {
    key: 'panel-settings',
    title: tk('Panel Settings'),
    subtitle: tk('Workspace, users & roles, SMTP, audit log'),
    route: (id) => `/${id}/panel-settings`,
  },
];

function getPageIcon(key: string) {
  switch (key) {
    case 'system':
      return <Settings size={15} color={colors.brand2} />;
    case 'advanced':
      return <Sliders size={15} color={colors.ink2} />;
    case 'automations':
    case 'scheduled-jobs':
      return <CalendarClock size={15} color={colors.amber} />;
    case 'backup-recovery':
      return <Database size={15} color={colors.cyan} />;
    case 'boot-kernel':
      return <Power size={15} color={colors.green} />;
    case 'certificates':
      return <Lock size={15} color={colors.amber} />;
    case 'configuration-files':
    case 'logs':
      return <FileText size={15} color={colors.ink2} />;
    case 'diagnostics':
      return <Activity size={15} color={colors.green} />;
    case 'dns':
    case 'network':
      return <Globe size={15} color={colors.brand2} />;
    case 'monitoring':
      return <Bell size={15} color={colors.purple} />;
    case 'packages-updates':
      return <Package size={15} color={colors.amber} />;
    case 'processes':
      return <Cpu size={15} color={colors.cyan} />;
    case 'remote-access':
      return <Monitor size={15} color={colors.brand2} />;
    case 'security':
      return <Shield size={15} color={colors.green} />;
    case 'services':
      return <ServerCog size={15} color={colors.brand2} />;
    case 'time':
      return <Clock size={15} color={colors.cyan} />;
    case 'tools':
      return <Wrench size={15} color={colors.ink2} />;
    case 'ups':
      return <Zap size={15} color={colors.amber} />;
    case 'users-groups':
      return <Users size={15} color={colors.purple} />;
    case 'smb':
      return <Folder size={15} color={colors.purple} />;
    case 'terminal':
      return <Terminal size={15} color={colors.green} />;
    default:
      return <Settings size={15} color={colors.ink2} />;
  }
}

export function WebSettingsView() {
  const router = useRouter();
  const { server, serverId, activePeer } = useCurrentServer();
  const meQuery = useMe(serverId);
  const overviewQuery = useServerOverview(serverId, 'summary');
  const [search, setSearch] = useState('');

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SETTINGS_PAGES;
    return SETTINGS_PAGES.filter(
      (p) =>
        t(p.title).toLowerCase().includes(q) ||
        t(p.subtitle).toLowerCase().includes(q),
    );
  }, [search]);

  const quickAccessTiles = [
    {
      key: 'system',
      label: t('System'),
      icon: <Monitor size={17} color={colors.brand2} />,
      onPress: () => router.push(`/${serverId}/settings/system` as never),
    },
    {
      key: 'network',
      label: t('Network'),
      icon: <Network size={17} color={colors.brand2} />,
      onPress: () => router.push(`/${serverId}/settings/network` as never),
    },
    {
      key: 'security',
      label: t('Security'),
      icon: <Shield size={17} color={colors.green} />,
      onPress: () => router.push(`/${serverId}/settings/security` as never),
    },
    {
      key: 'services',
      label: t('Services'),
      icon: <ServerCog size={17} color={colors.amber} />,
      onPress: () => router.push(`/${serverId}/settings/services` as never),
    },
    {
      key: 'processes',
      label: t('Processes'),
      icon: <Cpu size={17} color={colors.cyan} />,
      onPress: () => router.push(`/${serverId}/settings/processes` as never),
    },
    {
      key: 'logs',
      label: t('Logs'),
      icon: <FileText size={17} color={colors.ink} />,
      onPress: () => router.push(`/${serverId}/settings/logs` as never),
    },
    {
      key: 'packages',
      label: t('Updates'),
      icon: <Package size={17} color={colors.amber} />,
      onPress: () => router.push(`/${serverId}/settings/packages-updates` as never),
    },
    {
      key: 'smb',
      label: t('SMB Shares'),
      icon: <Folder size={17} color={colors.purple} />,
      onPress: () => router.push(`/${serverId}/smb` as never),
    },
    {
      key: 'panel',
      label: t('Panel'),
      icon: <Layers size={17} color={colors.blue} />,
      onPress: () => router.push(`/${serverId}/panel-settings` as never),
    },
  ];

  const overview = overviewQuery.data;

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="settings"
        title={t('Settings')}
        subtitle={activePeer?.displayName ?? server.name}
        badge={
          <View style={styles.headerBadge}>
            <Settings size={14} color={colors.purple} />
          </View>
        }
        rightSlot={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Open in web browser')}
            onPress={() => void WebBrowser.openBrowserAsync(`${server.address}/server/settings/system`)}
            style={styles.headerIconBtn}
          >
            <ExternalLink size={16} color={colors.white} />
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <RemotePeerBanner />
        <TextField
          placeholder={t('Search all settings pages…')}
          value={search}
          onChangeText={setSearch}
        />

        {!search.trim() ? (
          <>
            <Card style={styles.sectionCard}>
              <View style={styles.quickTitleRow}>
                <Zap size={14} color={colors.brand2} />
                <Text style={styles.sectionTitle}>{t('Quick Access')}</Text>
              </View>
              <View style={styles.quickGrid}>
                {quickAccessTiles.map((item) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={item.onPress}
                    style={styles.quickTile}
                  >
                    {item.icon}
                    <Text style={styles.quickTileLabel}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>

            {overview ? (
              <Card padded={false}>
                <View style={styles.cardHeaderPad}>
                  <Text style={styles.sectionTitle}>{t('Server Summary')}</Text>
                </View>
                <ListRow
                  title={overview.system.hostname}
                  subtitle={`${overview.system.osName} · ${overview.system.kernel}`}
                  borderBottom
                />
                <ListRow
                  title={t('Uptime & IP')}
                  subtitle={`${uptimeLong(overview.system.uptimeSeconds)} · ${overview.system.primaryIp ?? '—'}`}
                />
              </Card>
            ) : null}
          </>
        ) : null}

        <Card padded={false}>
          <View style={styles.cardHeaderPad}>
            <Text style={styles.sectionTitle}>
              {t('All Server Settings')} ({filteredPages.length})
            </Text>
          </View>
          {filteredPages.map((p, idx) => (
            <ListRow
              key={p.key}
              title={t(p.title)}
              subtitle={t(p.subtitle)}
              leading={getPageIcon(p.key)}
              trailing={<ChevronRight size={14} color={colors.muted} />}
              borderBottom={idx < filteredPages.length - 1}
              onPress={() => router.push(p.route(serverId) as never)}
            />
          ))}
        </Card>

        {!search.trim() ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.sectionTitle}>{t('Mobile App & Account')}</Text>
            </View>
            <ListRow
              title={t('Profile & Language')}
              subtitle={meQuery.data?.user.email ?? t('Name, 11 languages, sessions')}
              leading={<User size={15} color={colors.brand2} />}
              trailing={<ChevronRight size={14} color={colors.muted} />}
              borderBottom
              onPress={() => router.push(`/${serverId}/profile` as never)}
            />
            <ListRow
              title={t('App Settings')}
              subtitle={t('Biometric lock, saved servers, version')}
              leading={<Sliders size={15} color={colors.green} />}
              trailing={<ChevronRight size={14} color={colors.muted} />}
              borderBottom
              onPress={() => router.push(`/${serverId}/app-settings` as never)}
            />
            <ListRow
              title={t('Switch Server')}
              subtitle={server.address}
              leading={<Server size={15} color={colors.muted} />}
              trailing={<ChevronRight size={14} color={colors.muted} />}
              onPress={() => router.push('/?list=1' as never)}
            />
          </Card>
        ) : null}

        <Card padded={false}>
          <ListRow
            title={t('Disk Configuration')}
            subtitle={t('Drives, partitions, mounts, SMART')}
            leading={<HardDrive size={15} color={colors.cyan} />}
            trailing={<ChevronRight size={14} color={colors.muted} />}
            onPress={() => router.push(`/${serverId}/storage` as never)}
          />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 28,
  },
  headerBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: '#251a54',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  quickTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  quickTile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.md,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
  },
  quickTileLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  cardHeaderPad: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
});
