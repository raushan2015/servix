// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { CertificatesView } from '@/features/server/settings/certificates/certificates-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Certificates Settings' };

export default async function CertificatesSettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.certificates.overview, '/server/certificates']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <CertificatesView />
    </HydrationBoundary>
  );
}
