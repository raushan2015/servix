// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ArrowUp, CheckCircle2, FileText, Play, Settings } from 'lucide-react';
import { useState } from 'react';
import { Panel, PanelHeader } from '@servix/ui';
import { Button } from '@servix/ui';
import { dateTime } from '../../settings-format';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import { useCheckUpdates } from '../api/actions/use-check-updates';
import { useDryRun } from '../api/actions/use-dry-run';
import { useUpgradePackages } from '../api/actions/use-upgrade-packages';
import type { CardProps } from '../card-props';
import { UpdateSystemDialog } from './update-system-dialog';
import { UpgradableDialog } from './upgradable-dialog';
import { t as tr } from '@/lib/i18n';

/** Check for updates, simulate or run an upgrade, and read what the pending packages change. */
export function SystemUpdateCard({ data, canManage, report, onTask }: CardProps) {
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [showPending, setShowPending] = useState(false);
  const [dry, setDry] = useState(false);
  const check = useCheckUpdates();
  const dryRun = useDryRun();
  const upgrade = useUpgradePackages();
  const off = !canManage || !data.supported;
  const upToDate = (data.updates.available ?? 0) === 0;

  return (
    <Panel className="flex flex-col p-4">
      <PanelHeader
        title={
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-brand" />
            {tr('System Update')}
          </div>
        }
      />
      <p className="mt-1 text-[0.8rem] text-ink-2">{tr('Check for updates and upgrade your system packages.')}</p>

      <div className="mt-4 flex items-center gap-4 rounded-md border border-line bg-panel-hover p-4">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${upToDate ? 'bg-green-500/20 text-green-500' : 'bg-amber-500/20 text-amber-500'}`}>
          {upToDate ? <CheckCircle2 className="h-6 w-6" /> : <ArrowUp className="h-6 w-6" />}
        </div>
        <div className="flex-1 max-lg:basis-[10rem]">
          <h4 className={`font-semibold ${upToDate ? 'text-green-500' : 'text-amber-500'}`}>
            {upToDate ? tr('Your system is up to date') : tr('Updates available')}
          </h4>
          <p className="text-[0.75rem] text-ink-2">
            {tr('Last checked:')} {data.updates.checkedAt ? dateTime(data.updates.checkedAt) : tr('Never')}
          </p>
        </div>
        <Button variant="primary" className="h-9 px-3" disabled={off || check.isPending} onClick={() => void report(check.mutateAsync(), (u) => (u.available ? `${u.available} update${u.available === 1 ? '' : 's'} available.` : 'Package index refreshed: everything is up to date.'))}>
          <RefreshCwIcon className={`mr-2 h-4 w-4 ${check.isPending ? 'animate-spin' : ''}`} /> {check.isPending ? tr('Checking…') : tr('Check for Updates')}
        </Button>
      </div>

      <div className="mt-6 flex flex-col gap-2">
        <h4 className="font-semibold text-ink">{data.os.pretty}</h4>
        <p className="text-[0.8rem] text-ink-2">
          {upToDate ? tr('All packages are up to date.') : tr('Your system has pending updates.')}
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-md border border-line p-4">
        <div className="flex justify-between text-[0.85rem]">
          <span className="text-ink-2">{tr('Last successful update')}</span>
          <span className="text-ink">{data.lastUpgrade ? dateTime(data.lastUpgrade) : tr('Unknown')}</span>
        </div>
        <div className="flex justify-between text-[0.85rem]">
          <span className="text-ink-2">{tr('Security updates')}</span>
          <span className={data.updates.security ? 'text-red font-medium' : 'text-green-500 font-medium'}>
            {data.updates.security ?? 0} {tr('pending')}
          </span>
        </div>
        <div className="flex justify-between text-[0.85rem]">
          <span className="text-ink-2">{tr('Regular updates')}</span>
          <span className={data.updates.regular ? 'text-amber-500 font-medium' : 'text-green-500 font-medium'}>
            {data.updates.regular ?? 0} {tr('pending')}
          </span>
        </div>
        <div className="flex justify-between text-[0.85rem]">
          <span className="text-ink-2">{tr('Kernel updates')}</span>
          <span className={data.updates.kernel ? 'text-amber-500 font-medium' : 'text-green-500 font-medium'}>
            {data.updates.kernel ?? 0} {tr('pending')}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" className="h-9 px-3" disabled={off} onClick={() => setShowUpgrade(true)}>
          <ArrowUp className="mr-2 h-4 w-4" /> {tr('Upgrade System')}
        </Button>
        <Button
          variant="outline"
          className="h-9 px-3"
          disabled={!data.supported || dryRun.isPending}
          onClick={() => {
            setDry(true);
            dryRun.mutate({});
          }}
        >
          <Play className="mr-2 h-4 w-4" /> {tr('Dry Run')}
        </Button>
        <Button variant="outline" className="h-9 px-3" disabled={!data.supported} onClick={() => setShowPending(true)}>
          <FileText className="mr-2 h-4 w-4" /> {tr('View Changelog')}
        </Button>
        <Button variant="outline" className="h-9 px-3" onClick={() => document.getElementById('automatic-updates')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
          <Settings className="mr-2 h-4 w-4" /> {tr('Update Settings')}
        </Button>
      </div>

      {dry && <TextViewerDialog title={tr('Upgrade Dry Run')} subtitle={tr('What a full upgrade would do. Nothing was changed.')} text={dryRun.data?.text} loading={dryRun.isPending} error={dryRun.error?.message} fileName="upgrade-dry-run.txt" onClose={() => setDry(false)} />}
      {showPending && (
        <UpgradableDialog
          canManage={canManage}
          onClose={() => setShowPending(false)}
          onUpgrade={(names) =>
            void report(upgrade.mutateAsync({ names })).then((t) => {
              if (!t) return;
              setShowPending(false);
              onTask(t);
            })
          }
        />
      )}
      {showUpgrade && <UpdateSystemDialog updates={data.updates} onClose={() => setShowUpgrade(false)} />}
    </Panel>
  );
}

function RefreshCwIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}
