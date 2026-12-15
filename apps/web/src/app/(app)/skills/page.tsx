// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SkillsView } from '@/features/skills/skills-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Skills' };

export default async function SkillsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.skills, '/skills']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SkillsView />
    </HydrationBoundary>
  );
}
