// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectScope } from '@servix/types';
import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { ServerSettingsSectionView } from '@/features/server-settings/server-settings-section-view';
import { t } from '@/lib/i18n';

const MOBILE_SECTION_SCOPES: Record<string, { scope: ConnectScope; requiresRemoteAdmin: boolean }> = {
  services: { scope: 'services:read', requiresRemoteAdmin: false },
  terminal: { scope: 'terminal:access', requiresRemoteAdmin: true },
  network: { scope: 'network:read', requiresRemoteAdmin: true },
  dns: { scope: 'network:read', requiresRemoteAdmin: true },
  security: { scope: 'security:manage', requiresRemoteAdmin: true },
  'remote-access': { scope: 'security:manage', requiresRemoteAdmin: true },
  certificates: { scope: 'security:manage', requiresRemoteAdmin: true },
  jobs: { scope: 'automation:read', requiresRemoteAdmin: true },
  'scheduled-jobs': { scope: 'automation:read', requiresRemoteAdmin: true },
  'packages-updates': { scope: 'packages:manage', requiresRemoteAdmin: true },
  packages: { scope: 'packages:manage', requiresRemoteAdmin: true },
  'boot-kernel': { scope: 'packages:manage', requiresRemoteAdmin: true },
  boot: { scope: 'packages:manage', requiresRemoteAdmin: true },
  tools: { scope: 'packages:manage', requiresRemoteAdmin: true },
  'users-groups': { scope: 'accounts:manage', requiresRemoteAdmin: true },
  accounts: { scope: 'accounts:manage', requiresRemoteAdmin: true },
  processes: { scope: 'accounts:manage', requiresRemoteAdmin: true },
  'backup-recovery': { scope: 'storage:read', requiresRemoteAdmin: true },
  backup: { scope: 'storage:read', requiresRemoteAdmin: true },
  system: { scope: 'system:config', requiresRemoteAdmin: true },
  time: { scope: 'system:config', requiresRemoteAdmin: true },
  logs: { scope: 'system:config', requiresRemoteAdmin: true },
  monitoring: { scope: 'system:config', requiresRemoteAdmin: true },
  diagnostics: { scope: 'system:config', requiresRemoteAdmin: true },
  'configuration-files': { scope: 'system:config', requiresRemoteAdmin: true },
  'config-files': { scope: 'system:config', requiresRemoteAdmin: true },
  ups: { scope: 'system:config', requiresRemoteAdmin: true },
  advanced: { scope: 'system:config', requiresRemoteAdmin: true },
};

export default function ServerSettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const key = (section ?? 'system').toLowerCase();
  const rule = MOBILE_SECTION_SCOPES[key];
  return (
    <RemoteScreenGate
      feature={t('Server Settings')}
      requiredScope={rule?.scope}
      requiresRemoteAdmin={rule?.requiresRemoteAdmin ?? false}
    >
      <ServerSettingsSectionView section={section ?? 'system'} />
    </RemoteScreenGate>
  );
}
