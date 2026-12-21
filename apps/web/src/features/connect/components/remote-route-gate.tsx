// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectScope } from '@servix/types';
import { usePathname } from 'next/navigation';
import { Fragment, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { useActiveServer } from '../active-server-context';
import { RemoteUnsupportedState } from './remote-banner';

export interface RemoteRouteRule {
  scope?: ConnectScope;
  requiresRemoteAdmin: boolean;
  label: () => string;
}

const SETTINGS_SLUG_RULES: Record<string, RemoteRouteRule> = {
  services: { scope: 'services:read', requiresRemoteAdmin: false, label: () => t('Services') },
  terminal: { scope: 'terminal:access', requiresRemoteAdmin: true, label: () => t('Terminal') },
  network: { scope: 'network:read', requiresRemoteAdmin: true, label: () => t('Network') },
  dns: { scope: 'network:read', requiresRemoteAdmin: true, label: () => t('DNS & Host Resolution') },
  security: { scope: 'security:manage', requiresRemoteAdmin: true, label: () => t('Security') },
  'remote-access': { scope: 'security:manage', requiresRemoteAdmin: true, label: () => t('Remote Access') },
  certificates: { scope: 'security:manage', requiresRemoteAdmin: true, label: () => t('Certificates') },
  'packages-updates': { scope: 'packages:manage', requiresRemoteAdmin: true, label: () => t('Packages & Updates') },
  'boot-kernel': { scope: 'packages:manage', requiresRemoteAdmin: true, label: () => t('Boot & Kernel') },
  tools: { scope: 'packages:manage', requiresRemoteAdmin: true, label: () => t('Server Tools') },
  'users-groups': { scope: 'accounts:manage', requiresRemoteAdmin: true, label: () => t('Users & Groups') },
  processes: { scope: 'accounts:manage', requiresRemoteAdmin: true, label: () => t('Processes') },
  'backup-recovery': { scope: 'storage:read', requiresRemoteAdmin: true, label: () => t('Backup & Recovery') },
  system: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('System') },
  time: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('Time Synchronization') },
  logs: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('Logs') },
  monitoring: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('Monitoring & Alerts') },
  diagnostics: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('Diagnostics') },
  'configuration-files': { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('Configuration Files') },
  'scheduled-jobs': { scope: 'automation:read', requiresRemoteAdmin: true, label: () => t('Scheduled Jobs') },
  jobs: { scope: 'automation:read', requiresRemoteAdmin: true, label: () => t('Scheduled Jobs') },
  ups: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('UPS') },
  advanced: { scope: 'system:config', requiresRemoteAdmin: true, label: () => t('Advanced') },
};

const EXACT_ROUTE_RULES: Record<string, RemoteRouteRule> = {
  '/server': { scope: 'monitoring:read', requiresRemoteAdmin: false, label: () => t('Dashboard') },
  '/server/docker': { scope: 'docker:summary', requiresRemoteAdmin: false, label: () => t('Docker') },
  '/server/vms': { scope: 'vms:summary', requiresRemoteAdmin: false, label: () => t('Virtual Machines') },
  '/server/files': { scope: 'files:read', requiresRemoteAdmin: true, label: () => t('Files') },
  '/server/storage': { scope: 'storage:read', requiresRemoteAdmin: true, label: () => t('Storage') },
  '/server/smb': { scope: 'smb:read', requiresRemoteAdmin: true, label: () => t('SMB Shares') },
  '/server/settings': { requiresRemoteAdmin: false, label: () => t('Server Settings') },
  '/systems': { scope: 'systems:read', requiresRemoteAdmin: false, label: () => t('Systems') },
  '/profile': { requiresRemoteAdmin: false, label: () => t('Profile') },
  '/settings/automation': { scope: 'automation:read', requiresRemoteAdmin: true, label: () => t('Automation') },
  '/chat': { scope: 'ai:chat', requiresRemoteAdmin: true, label: () => t('AI Chat') },
  '/ai-agents': { scope: 'ai:agents', requiresRemoteAdmin: true, label: () => t('AI Agents') },
  '/skills': { scope: 'ai:agents', requiresRemoteAdmin: true, label: () => t('Skills') },
  '/compute': { requiresRemoteAdmin: false, label: () => t('Compute Overview') },
  '/compute/servers': { requiresRemoteAdmin: false, label: () => t('My servers') },
  '/compute/tasks': { scope: 'compute:workloads:read', requiresRemoteAdmin: true, label: () => t('Run a task') },
  '/compute/apps': { scope: 'compute:workloads:read', requiresRemoteAdmin: true, label: () => t('Apps') },
  '/compute/sharing': { requiresRemoteAdmin: true, label: () => t('Sharing settings') },
  '/compute/advanced': { requiresRemoteAdmin: false, label: () => t('Advanced') },
  '/compute/nodes': { requiresRemoteAdmin: false, label: () => t('Compute Nodes') },
  '/compute/workloads': { scope: 'compute:workloads:read', requiresRemoteAdmin: true, label: () => t('Workloads') },
  '/compute/planner': { scope: 'compute:workloads:read', requiresRemoteAdmin: true, label: () => t('Planner') },
  '/compute/services': { scope: 'compute:workloads:read', requiresRemoteAdmin: true, label: () => t('Services') },
  '/compute/migrations': { scope: 'compute:migrations:read', requiresRemoteAdmin: true, label: () => t('Migrations') },
  '/compute/scheduler': { scope: 'compute:assistance:monitor', requiresRemoteAdmin: true, label: () => t('Scheduler') },
  '/compute/cooperation': { scope: 'compute:assistance:monitor', requiresRemoteAdmin: true, label: () => t('Cooperation') },
  '/compute/policies': { scope: 'compute:policy:read', requiresRemoteAdmin: true, label: () => t('Compute Resource Policies') },
  '/compute/protection': { scope: 'compute:protection:read', requiresRemoteAdmin: true, label: () => t('Compute Protection') },
  '/compute/allocations': { scope: 'compute:reservations:read', requiresRemoteAdmin: true, label: () => t('Compute Allocations') },
  '/compute/diagnostics': { scope: 'compute:diagnostics:run', requiresRemoteAdmin: true, label: () => t('Compute Diagnostics') },
  '/compute/activity': { scope: 'compute:protection:read', requiresRemoteAdmin: true, label: () => t('Compute Activity') },
};

export function settingsSlugRule(slug: string): RemoteRouteRule | undefined {
  return SETTINGS_SLUG_RULES[slug];
}

function matchRouteRule(pathname: string): RemoteRouteRule | null {
  const exact = EXACT_ROUTE_RULES[pathname];
  if (exact) return exact;
  if (pathname.startsWith('/chat/')) return EXACT_ROUTE_RULES['/chat']!;
  if (pathname.startsWith('/ai-agents/')) return EXACT_ROUTE_RULES['/ai-agents']!;
  if (pathname.startsWith('/skills/')) return EXACT_ROUTE_RULES['/skills']!;
  if (pathname === '/settings' || pathname.startsWith('/settings/')) {
    return { requiresRemoteAdmin: false, label: () => t('Panel Settings') };
  }
  if (pathname.startsWith('/server/settings/')) {
    const slug = pathname.slice('/server/settings/'.length).split('/')[0] ?? '';
    return SETTINGS_SLUG_RULES[slug] ?? null;
  }
  return null;
}

function unsupportedFeatureLabel(pathname: string): string {
  if (pathname.startsWith('/settings/automation')) return t('Automation');
  if (pathname.startsWith('/server/settings/scheduled-jobs')) return t('Scheduled Jobs');
  if (pathname.startsWith('/chat')) return t('AI Chat');
  if (pathname.startsWith('/ai-agents')) return t('AI Agents');
  if (pathname.startsWith('/skills')) return t('Skills');
  return t('Remote Management');
}

/**
 * Prevents unsupported or unpermitted server-scoped pages from querying or acting on the local server
 * while a remote Servix Connect peer is selected in this tab.
 */
export function RemoteRouteGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();

  // Switching targets must discard any open confirmations and unsaved Compute forms.
  const content = pathname === '/compute' || pathname.startsWith('/compute/')
    ? <Fragment key={activeId}>{children}</Fragment>
    : <>{children}</>;
  if (!isRemote) return content;

  const rule = matchRouteRule(pathname);
  if (!rule) {
    return <RemoteUnsupportedState featureName={unsupportedFeatureLabel(pathname)} />;
  }
  if (rule.requiresRemoteAdmin && !activeServer.supportsRemoteAdmin) {
    return <RemoteUnsupportedState featureName={rule.label()} reason={t('Upgrade the remote Servix peer to v2+ to enable remote administration.')} />;
  }
  if (rule.scope && !hasScope(rule.scope)) {
    return (
      <RemoteUnsupportedState
        featureName={rule.label()}
        reason={t('Permission "{scope}" has not been granted for {name}. Request a permission upgrade in Servix Connect.', {
          scope: rule.scope,
          name: activeServer.name,
        })}
      />
    );
  }
  return content;
}
