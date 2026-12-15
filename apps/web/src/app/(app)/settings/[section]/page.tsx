// Author: RAUSHAN KUMAR CHAUDHARY
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { HydrationBoundary } from '@tanstack/react-query';
import { cardBySlug } from '@/features/settings/settings-registry';
import { SettingsSectionView } from '@/features/settings/settings-section-view';
import { qk } from '@/lib/query-keys';
import { requirePermission } from '@/lib/require-permission';
import { ServerQueries } from '@/lib/server-query';

const PREFETCH: Record<string, [readonly unknown[], string][]> = {
  'company-profile': [[qk.company, '/settings/company']],
  general: [[qk.generalSettings, '/settings/general']],
  'users-roles': [[qk.members, '/settings/members']],
  'audit-logs': [[qk.auditLogs({}), '/settings/audit-logs?limit=25']],
  'database-backup': [[qk.settingsOverview, '/settings/overview']],
  'system-updates': [[qk.update, '/updates']],
  'about-license': [[qk.settingsOverview, '/settings/overview']],
  'servix-connect': [
    [qk.connect.identity, '/connect/identity'],
    [qk.connect.peers, '/connect/peers'],
    [qk.connect.requests, '/connect/requests'],
  ],
};

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  return { title: cardBySlug((await params).section)?.title ?? 'Settings' };
}

export default async function SettingsSectionPage({ params }: { params: Promise<{ section: string }> }) {
  await requirePermission('settings:manage');
  const { section } = await params;
  const card = cardBySlug(section);
  if (!card) notFound();
  // Cards whose destination is another page (e.g. Theme & Appearance → Profile › Preferences).
  if (card.href !== `/settings/${section}`) redirect(card.href);
  const sq = new ServerQueries();
  await sq.prefetch(PREFETCH[section] ?? []);
  return (
    <HydrationBoundary state={sq.state()}>
      <SettingsSectionView slug={section} />
    </HydrationBoundary>
  );
}
