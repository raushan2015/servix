// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CircleArrowUp, CircleCheck, CloudOff } from 'lucide-react';
import type { UpdateStatus } from '@servix/types';
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';
import { useMe } from '@/features/profile/api/queries';
import { useCheckUpdate } from '../api/actions/use-check-update';
import { useUpdate, useUpdateInstall } from '../api/queries';
import { UpdateInstall } from './update-install';

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

/** Check for Updates: asks GitHub Releases when it opens, and says what was found and how the update is installed. */
export function UpdateDialog({ onClose }: { onClose: () => void }) {
  const { data } = useUpdate();
  const { mutate: check, isPending: checking } = useCheckUpdate();
  useEffect(() => check(), [check]);
  // The owner of the server may install it from here, where the panel runs next to its server agent.
  const owner = useMe().data?.permissions.includes('server:manage') ?? false;
  const canInstall = owner && !!data?.canInstall;
  // An update already on its way (started here, or in another tab) is shown whatever else is known.
  const installing = useUpdateInstall(canInstall).data?.state === 'running';

  const row = (label: string, value: string) => (
    <div className="grid grid-cols-[9rem_minmax(0,1fr)]">
      <dt className="text-ink-2">{label}</dt>
      <dd className="break-words text-ink">{value}</dd>
    </div>
  );
  const note = (Icon: typeof CircleCheck, tone: string, text: string) => (
    <p className={`flex items-center gap-[0.6rem] text-[0.9rem] font-medium ${tone}`}>
      <Icon className="h-[1.2rem] w-[1.2rem] shrink-0" strokeWidth={1.8} /> {text}
    </p>
  );

  return (
    <Dialog title={t('Software Update')} subtitle={t('New versions of Servix are published on GitHub Releases.')} width="32rem" onClose={onClose}>
      <div role="status">
        {checking || !data
          ? note(CircleArrowUp, 'text-ink-2', t('Checking for updates…'))
          : data.available
            ? note(CircleArrowUp, 'text-amber', t('A new version is available'))
            : data.latest
              ? note(CircleCheck, 'text-green', t('This server is up to date'))
              : note(CloudOff, 'text-ink-2', t('GitHub Releases could not be reached. Try again later.'))}
      </div>
      <dl className="mt-[1rem] space-y-[0.55rem] text-[0.84rem]">
        {row(t('Installed version'), data?.current ?? '—')}
        {row(t('Newest version'), data?.latest ?? '—')}
        {data?.latest && row(t('Released'), day(data.releasedAt))}
      </dl>
      {data && canInstall && <InstallSection update={data} show={installing || (data.available && !checking)} />}
      {data?.available && !checking && !installing && (
        <div className="mt-[1.1rem] border-t border-line pt-[1rem] text-[0.84rem]">
          <p className="text-ink-2">{canInstall ? t('Or run this on the server:') : t('To install it, run this on the server. The panel is back in a few minutes; nothing running on the server is stopped.')}</p>
          <pre className="mt-[0.6rem] rounded-[0.4rem] border border-line-strong bg-panel-2 px-[0.8rem] py-[0.55rem] font-mono text-[0.8rem] text-white select-all">sudo servix update</pre>
        </div>
      )}
    </Dialog>
  );
}

/** The part of the dialog that installs: kept in place once an update was started, so its end stays on screen. */
function InstallSection({ update, show }: { update: UpdateStatus; show: boolean }) {
  const [shown, setShown] = useState(show);
  useEffect(() => {
    if (show) setShown(true);
  }, [show]);
  if (!shown) return null;
  return (
    <div className="mt-[1.1rem] border-t border-line pt-[1rem]">
      <UpdateInstall update={update} />
    </div>
  );
}
