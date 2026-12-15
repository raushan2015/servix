// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useWorkspace } from '@/lib/use-workspace';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/page/page-header';
import { useNow } from '@/lib/use-now';
import { useSettingsOverview } from './api/queries';
import { SettingsCard } from './components/settings-card';
import { SettingsQuickActions } from './components/settings-quick-actions';
import { SettingsRecentActivity } from './components/settings-recent-activity';
import { SystemInfoCard } from './components/system-info-card';
import { SystemStatusCard } from './components/system-status-card';
import { SETTINGS } from './settings-registry';
import { t } from '@/lib/i18n';

/** docs/design/mockups/Settings-page.PNG — searchable hub; every card opens a real destination. */
export function SettingsView() {
  const { noun } = useWorkspace();
  const [q, setQ] = useState('');
  const overview = useSettingsOverview();
  const now = useNow()?.getTime() ?? overview.dataUpdatedAt;
  const term = q.trim().toLowerCase();
  const groups = SETTINGS.map((g) => ({ ...g, cards: g.cards.filter((c) => !term || `${g.title} ${c.title} ${c.description} ${c.keywords}`.toLowerCase().includes(term)) })).filter((g) => g.cards.length);

  return (
    <>
      <section className="lg:col-start-2 lg:row-span-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.45rem]">
        <PageHeader
          title={t('Settings')}
          subtitle={t('Manage your {noun}, system configuration, and preferences.', { noun })}
          actions={
            <label className="relative mt-[0.6rem] block w-[15.3rem] max-lg:max-w-full">
              <Search className="pointer-events-none absolute top-1/2 left-[0.75rem] h-[1rem] w-[1rem] -translate-y-1/2 text-ink-2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('Search settings...')}
                aria-label={t('Search settings')}
                className="h-[2.1rem] w-full rounded-[0.4rem] border border-line bg-panel pl-[2.3rem] text-[0.8rem] text-ink outline-none placeholder:text-muted focus:border-brand"
              />
            </label>
          }
        />
        <div className="scrollbar-thin mt-[0.2rem] min-h-0 flex-1 overflow-y-auto pr-[0.2rem] pb-[0.5rem]">
          {groups.map((g) => (
            <section key={g.title} className="mt-[0.45rem]">
              <h2 className="mb-[0.42rem] text-[1rem] font-semibold text-white">{g.title}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.8rem]">
                {g.cards.map((c) => (
                  <SettingsCard key={c.slug} card={c} />
                ))}
              </div>
            </section>
          ))}
          {!groups.length && <p className="py-[3rem] text-center text-[0.85rem] text-ink-2">{t('No settings match “{q}”.', { q })}</p>}
        </div>
      </section>
      <div className="lg:col-start-3 lg:row-span-2 lg:row-start-1 flex min-h-0 w-[17.6rem] max-lg:max-w-full flex-col gap-[0.8rem] pt-[0.45rem] pb-[0.2rem]">
        <SystemStatusCard data={overview.data} />
        <SystemInfoCard data={overview.data} />
        <SettingsQuickActions />
        <SettingsRecentActivity now={now} />
      </div>
    </>
  );
}
