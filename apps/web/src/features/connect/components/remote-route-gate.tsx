'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { useActiveServer } from '../active-server-context';
import { RemoteUnsupportedState } from './remote-banner';

const ALLOWED_REMOTE_EXACT = new Set([
  '/server',
  '/server/docker',
  '/server/vms',
  '/server/files',
  '/server/settings/services',
  '/server/settings/terminal',
  '/systems',
  '/profile',
]);

function isRemoteSupportedPath(pathname: string): boolean {
  if (ALLOWED_REMOTE_EXACT.has(pathname)) return true;
  if (pathname === '/settings' || pathname.startsWith('/settings/')) return true;
  return false;
}

function unsupportedFeatureLabel(pathname: string): string {
  if (pathname.startsWith('/server/files')) return t('Files');
  if (pathname.startsWith('/server/storage')) return t('Storage');
  if (pathname.startsWith('/server/smb')) return t('SMB Shares');
  if (pathname.startsWith('/server/settings')) return t('Server Settings');
  if (pathname.startsWith('/chat')) return t('AI Chat');
  if (pathname.startsWith('/ai-agents')) return t('AI Agents');
  if (pathname.startsWith('/skills')) return t('Skills');
  return t('Remote Management');
}

/**
 * Prevents unsupported server-scoped pages from querying or acting on the local server
 * while a remote Servix Connect peer is selected in this tab.
 */
export function RemoteRouteGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isRemote } = useActiveServer();

  if (isRemote && !isRemoteSupportedPath(pathname)) {
    return <RemoteUnsupportedState featureName={unsupportedFeatureLabel(pathname)} />;
  }
  return <>{children}</>;
}
