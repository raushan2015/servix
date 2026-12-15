// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { EmptyState } from '@/components/empty-state';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import { t, tk } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { AccountsSection } from './sections/accounts-section';
import { AdvancedSection } from './sections/advanced-section';
import { BackupSection } from './sections/backup-section';
import { BootSection } from './sections/boot-section';
import { CertificatesSection } from './sections/certificates-section';
import { ConfigFilesSection } from './sections/config-files-section';
import { DiagnosticsSection } from './sections/diagnostics-section';
import { DnsSection } from './sections/dns-section';
import { JobsSection } from './sections/jobs-section';
import { LogsSection } from './sections/logs-section';
import { MonitoringSection } from './sections/monitoring-section';
import { NetworkSection } from './sections/network-section';
import { PackagesSection } from './sections/packages-section';
import { ProcessesSection } from './sections/processes-section';
import { RemoteAccessSection } from './sections/remote-access-section';
import { SecuritySection } from './sections/security-section';
import { SystemSection } from './sections/system-section';
import { TimeSection } from './sections/time-section';
import { ToolsSection } from './sections/tools-section';
import { UpsSection } from './sections/ups-section';

const SECTION_TITLES: Record<string, string> = {
  system: tk('System'),
  network: tk('Network'),
  security: tk('Security'),
  'users-groups': tk('Users & Groups'),
  accounts: tk('Users & Groups'),
  processes: tk('Processes'),
  logs: tk('Logs'),
  'packages-updates': tk('Packages & Updates'),
  packages: tk('Packages & Updates'),
  time: tk('Time & NTP'),
  dns: tk('DNS & Host Resolution'),
  'remote-access': tk('Remote Access'),
  'scheduled-jobs': tk('Scheduled Jobs'),
  jobs: tk('Scheduled Jobs'),
  certificates: tk('Certificates'),
  'backup-recovery': tk('Backup & Recovery'),
  backup: tk('Backup & Recovery'),
  'boot-kernel': tk('Boot & Kernel'),
  boot: tk('Boot & Kernel'),
  'configuration-files': tk('Configuration Files'),
  'config-files': tk('Configuration Files'),
  diagnostics: tk('Diagnostics'),
  monitoring: tk('Monitoring & Alerts'),
  advanced: tk('Advanced'),
  tools: tk('Server Tools'),
  ups: tk('UPS & Power'),
};

export function ServerSettingsSectionView({ section }: { section: string }) {
  const { server, serverId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canOpenSettings = !meQuery.data || hasAreaAccess(meQuery.data, 'settings');
  const localManage = !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const key = section.toLowerCase();
  const titleKey = SECTION_TITLES[key] ?? tk('Server Settings');

  const remoteScopeForSection = (k: string): boolean => {
    if (!isRemotePeer) return localManage;
    if (!activePeer?.supportsRemoteAdmin) return false;
    if (k === 'network' || k === 'dns') return hasScope('network:manage');
    if (k === 'security' || k === 'remote-access' || k === 'certificates') return hasScope('security:manage');
    if (k === 'packages-updates' || k === 'packages' || k === 'boot-kernel' || k === 'boot' || k === 'tools') return hasScope('packages:manage');
    if (k === 'users-groups' || k === 'accounts' || k === 'processes') return hasScope('accounts:manage');
    if (k === 'backup-recovery' || k === 'backup') return hasScope('storage:manage');
    if (k === 'scheduled-jobs' || k === 'jobs') return hasScope('automation:manage');
    return hasScope('system:config');
  };
  const canManage = remoteScopeForSection(key);

  if (!canOpenSettings) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="settings" title={t(titleKey)} subtitle={server.name} />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('Your account does not have permission to view Server Settings.')}
          />
        </View>
      </View>
    );
  }

  const renderSection = () => {
    switch (key) {
      case 'system':
        return <SystemSection serverId={serverId} canManage={canManage} />;
      case 'network':
        return <NetworkSection serverId={serverId} canManage={canManage} />;
      case 'security':
        return <SecuritySection serverId={serverId} canManage={canManage} />;
      case 'users-groups':
      case 'accounts':
        return <AccountsSection serverId={serverId} canManage={canManage} />;
      case 'processes':
        return <ProcessesSection serverId={serverId} canManage={canManage} />;
      case 'logs':
        return <LogsSection serverId={serverId} />;
      case 'packages-updates':
      case 'packages':
        return <PackagesSection serverId={serverId} canManage={canManage} />;
      case 'time':
        return <TimeSection serverId={serverId} canManage={canManage} />;
      case 'dns':
        return <DnsSection serverId={serverId} canManage={canManage} />;
      case 'remote-access':
        return <RemoteAccessSection serverId={serverId} canManage={canManage} />;
      case 'scheduled-jobs':
      case 'jobs':
        return <JobsSection serverId={serverId} canManage={canManage} />;
      case 'certificates':
        return <CertificatesSection serverId={serverId} canManage={canManage} />;
      case 'backup-recovery':
      case 'backup':
        return <BackupSection serverId={serverId} canManage={canManage} />;
      case 'boot-kernel':
      case 'boot':
        return <BootSection serverId={serverId} canManage={canManage} />;
      case 'configuration-files':
      case 'config-files':
        return <ConfigFilesSection serverId={serverId} canManage={canManage} />;
      case 'diagnostics':
        return <DiagnosticsSection serverId={serverId} canManage={canManage} />;
      case 'monitoring':
        return <MonitoringSection serverId={serverId} canManage={canManage} />;
      case 'advanced':
        return <AdvancedSection serverId={serverId} canManage={canManage} />;
      case 'tools':
        return <ToolsSection serverId={serverId} canManage={canManage} />;
      case 'ups':
        return <UpsSection serverId={serverId} canManage={canManage} />;
      default:
        return (
          <View style={styles.centered}>
            <EmptyState
              title={t('Section not found')}
              description={t('This settings section does not exist.')}
            />
          </View>
        );
    }
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        showBack
        activeNav="settings"
        title={t(titleKey)}
        subtitle={activePeer?.displayName ?? server.name}
      />
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <RemotePeerBanner />
      </View>
      {renderSection()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
});
