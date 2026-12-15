// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Activity,
  Bot,
  Box,
  CalendarClock,
  Coffee,
  Cpu,
  ExternalLink,
  FolderOpen,
  Globe,
  HardDrive,
  Network,
  Server,
  ServerCog,
  Settings,
  Share2,
  Sliders,
  Terminal,
  User,
} from 'lucide-react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Section } from '@/components/section';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { openBuyMeACoffee } from '@/lib/external-links';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';

export function MoreView() {
  const router = useRouter();
  const { server, serverId } = useCurrentServer();
  const meQuery = useMe(serverId);
  const me = meQuery.data;

  const canDocker = !me || hasAreaAccess(me, 'docker');
  const canSettings = !me || hasAreaAccess(me, 'settings');
  const canVms = !me || hasAreaAccess(me, 'vms');
  const canFiles = !me || hasAreaAccess(me, 'files');
  const canStorage = !me || hasAreaAccess(me, 'storage');
  const canSmb = !me || hasAreaAccess(me, 'smb');
  const canManageServer = !me || hasPermission(me, 'server:manage');
  const canReadPanelSettings = !me || hasPermission(me, 'settings:manage');

  const openPanelPath = async (path: string) => {
    await WebBrowser.openBrowserAsync(`${server.address}${path}`);
  };

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="settings" title={t('Menu & Settings')} subtitle={server.name} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('More')}</Text>
          <Text style={styles.subtitle}>
            {server.name} · {me?.organization.name ?? ''}
          </Text>
        </View>

        <Section title={t('Server Management')}>
          <Card padded={false} style={styles.listCard}>
            {canManageServer ? (
              <ListRow
                title={t('Terminal')}
                subtitle={t('Interactive shell, shortcut keys, snippets, and history')}
                leading={<Terminal size={16} color={colors.purple} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/terminal` as never)}
              />
            ) : null}
            {canFiles ? (
              <ListRow
                title={t('File Manager')}
                subtitle={t('Browse, edit, copy, move, compress, and permissions')}
                leading={<FolderOpen size={16} color={colors.amber} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/files` as never)}
              />
            ) : null}
            {canStorage ? (
              <ListRow
                title={t('Disk Configuration')}
                subtitle={t('Drives, partitions, mounts, S.M.A.R.T., and benchmarks')}
                leading={<HardDrive size={16} color={colors.brand2} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/storage` as never)}
              />
            ) : null}
            {canDocker ? (
              <ListRow
                title={t('Docker Containers')}
                subtitle={t('Inspect containers, images, volumes, networks, and console')}
                leading={<Box size={16} color={colors.brand2} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/docker` as never)}
              />
            ) : null}
            {canVms ? (
              <ListRow
                title={t('Virtual Machines')}
                subtitle={t('KVM / libvirt virtual machines, disks, NICs, and snapshots')}
                leading={<Cpu size={16} color={colors.cyan} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/vms` as never)}
              />
            ) : null}
            {canSettings ? (
              <>
                <ListRow
                  title={t('System Services')}
                  subtitle={t('Start, stop, restart, and configure boot services')}
                  leading={<ServerCog size={16} color={colors.green} />}
                  borderBottom
                  onPress={() => router.push(`/${serverId}/settings/services` as never)}
                />
                <ListRow
                  title={t('Automation')}
                  subtitle={t('Scheduled cron scripts, manual runs, and templates')}
                  leading={<CalendarClock size={16} color={colors.amber} />}
                  borderBottom
                  onPress={() => router.push(`/${serverId}/automations` as never)}
                />
              </>
            ) : null}
            <ListRow
              title={t('Systems')}
              subtitle={t('Servix services, health checks, and platform events')}
              leading={<Activity size={16} color={colors.amber} />}
              borderBottom
              onPress={() => router.push(`/${serverId}/systems` as never)}
            />
            <ListRow
              title={t('Settings (Web Integration)')}
              subtitle={t('Full server settings and quick links inside the app')}
              leading={<Globe size={16} color={colors.purple} />}
              onPress={() => router.push(`/${serverId}/web-settings` as never)}
            />
          </Card>
        </Section>

        <Section title={t('Account & App')}>
          <Card padded={false} style={styles.listCard}>
            <ListRow
              title={t('Profile')}
              subtitle={me?.user.email ?? t('Name, language, sessions, and sign out')}
              leading={<User size={16} color={colors.brand2} />}
              borderBottom
              onPress={() => router.push(`/${serverId}/profile` as never)}
            />
            {!me || hasPermission(me, 'connect:read') ? (
              <ListRow
                title={t('Servix Connect')}
                subtitle={t('Peer discovery, trust relationships, and remote viewing')}
                leading={<Network size={16} color={colors.cyan} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/connect` as never)}
              />
            ) : null}
            {!me || hasPermission(me, 'compute:capacity:read') ? (
              <ListRow
                title={t('Servix Compute')}
                subtitle={t('Resource pool, contribution policies, protection, and diagnostics')}
                leading={<Cpu size={16} color={colors.brand2} />}
                borderBottom
                onPress={() => router.push(`/${serverId}/compute` as never)}
              />
            ) : null}
            <ListRow
              title={t('App settings')}
              subtitle={t('App lock, saved servers, and version info')}
              leading={<Sliders size={16} color={colors.green} />}
              borderBottom
              onPress={() => router.push(`/${serverId}/app-settings` as never)}
            />
            <ListRow
              title={t('Switch server')}
              subtitle={server.address}
              leading={<Server size={16} color={colors.muted} />}
              borderBottom
              onPress={() => router.push('/?list=1' as never)}
            />
            <ListRow
              title={t('Buy Me a Coffee')}
              subtitle={t('Support Servix development')}
              leading={<Coffee size={16} color={colors.amber} />}
              trailing={<ExternalLink size={14} color={colors.muted} />}
              onPress={() => void openBuyMeACoffee()}
            />
          </Card>
        </Section>

        <Section title={t('Open in the panel')}>
          <Card padded={false} style={styles.listCard}>
            {canSmb ? (
              <ListRow
                title={t('SMB Shares')}
                subtitle={t('Open in the panel')}
                leading={<Share2 size={16} color={colors.muted} />}
                trailing={<ExternalLink size={14} color={colors.muted} />}
                borderBottom
                onPress={() => void openPanelPath('/server/smb')}
              />
            ) : null}
            {canManageServer ? (
              <ListRow
                title={t('AI Agents & Skills')}
                subtitle={t('Open in the panel')}
                leading={<Bot size={16} color={colors.muted} />}
                trailing={<ExternalLink size={14} color={colors.muted} />}
                borderBottom={canReadPanelSettings}
                onPress={() => void openPanelPath('/ai-agents')}
              />
            ) : null}
            {canReadPanelSettings ? (
              <ListRow
                title={t('Panel Settings')}
                subtitle={t('Open in the panel')}
                leading={<Settings size={16} color={colors.muted} />}
                trailing={<ExternalLink size={14} color={colors.muted} />}
                onPress={() => void openPanelPath('/settings')}
              />
            ) : null}
          </Card>
        </Section>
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
  header: {
    gap: 1,
  },
  title: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 15,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 10.5,
  },
  listCard: {
    overflow: 'hidden',
  },
});
