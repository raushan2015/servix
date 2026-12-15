// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { CircleArrowUp, CircleCheck, CloudOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMe } from '@/features/profile/api/queries';
import { useCheckUpdate } from '@/features/updates/api/actions/use-check-update';
import { useUpdate, useUpdateInstall } from '@/features/updates/api/queries';
import { UpdateInstall } from '@/features/updates/components/update-install';
import { t } from '@/lib/i18n';
import { SectionCard } from './section-card';

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
const moment = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : t('Not yet'));

/**
 * Settings › System Updates: the version running, the newest one on GitHub Releases, and installing it — the
 * same as the profile menu's Check for Updates, as a page. GitHub Releases is asked when the page opens.
 */
export function SystemUpdatesSection() {
  const { data } = useUpdate();
  const { mutate: check, isPending: checking } = useCheckUpdate();
  useEffect(() => check(), [check]);
  // The owner of the server may install it from here, where the panel runs next to its server agent.
  const owner = useMe().data?.permissions.includes('server:manage') ?? false;
  const canInstall = owner && !!data?.canInstall;
  // An update already on its way (started here, or in another tab) is shown whatever else is known.
  const installState = useUpdateInstall(canInstall).data?.state;
  const installing = installState === 'running';
  const [kept, setKept] = useState(false);
  if (!kept && installing) setKept(true);

  const note = (Icon: typeof CircleCheck, tone: string, text: string) => (
    <p role="status" className={`flex items-center gap-[0.6rem] text-[0.9rem] font-medium ${tone}`}>
      <Icon className="h-[1.2rem] w-[1.2rem] shrink-0" strokeWidth={1.8} /> {text}
    </p>
  );
  const rows: [string, string][] = [
    [t('Installed version'), data?.current ?? '—'],
    [t('Newest version'), data?.latest ?? '—'],
    [t('Released'), day(data?.releasedAt)],
    [t('Last checked'), moment(data?.checkedAt)],
  ];

  return (
    <div className="max-w-[48rem] space-y-[1rem]">
      <SectionCard
        title={t('Software Update')}
        action={
          <Button type="button" disabled={checking} onClick={() => check()} className="h-[2rem] px-[0.9rem] text-[0.8rem]">
            {checking ? t('Checking…') : t('Check now')}
          </Button>
        }
      >
        {checking || !data
          ? note(CircleArrowUp, 'text-ink-2', t('Checking for updates…'))
          : data.available
            ? note(CircleArrowUp, 'text-amber', t('A new version is available'))
            : data.latest
              ? note(CircleCheck, 'text-green', t('This server is up to date'))
              : note(CloudOff, 'text-ink-2', t('GitHub Releases could not be reached. Try again later.'))}
        <dl className="mt-[1rem] space-y-[0.55rem] text-[0.84rem]">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{k}</dt>
              <dd className="break-words text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-[0.9rem] text-[0.78rem] text-ink-2">{t('New versions of Servix are published on GitHub Releases.')}</p>
      </SectionCard>

      {data && (data.available || installing || kept) && (
        <SectionCard title={t('Install version {version}', { version: data.latest ?? '' })}>
          {canInstall && <UpdateInstall update={data} />}
          {!installing && !(kept && installState === 'done') && (
            <div className={canInstall ? 'mt-[1.1rem] border-t border-line pt-[1rem] text-[0.84rem]' : 'text-[0.84rem]'}>
              <p className="text-ink-2">{canInstall ? t('Or run this on the server:') : t('To install it, run this on the server. The panel is back in a few minutes; nothing running on the server is stopped.')}</p>
              <pre className="mt-[0.6rem] rounded-[0.4rem] border border-line-strong bg-panel-2 px-[0.8rem] py-[0.55rem] font-mono text-[0.8rem] text-white select-all">sudo servix update</pre>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
