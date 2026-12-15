// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Database } from 'lucide-react';
import { Button, Panel, PanelHeader } from '@servix/ui';
import { bytes } from '../../settings-format';
import { useCleanupPackages } from '../api/actions/use-cleanup-packages';
import type { CardProps } from '../card-props';
import { t as tr } from '@/lib/i18n';

/** Cache & cleanup: each button starts the package manager's own cleanup as a background task. */
export function AptCacheCard({ data, canManage, report, onTask }: CardProps) {
  const cleanup = useCleanupPackages();
  const tool = data.toolName?.split(' ')[0] ?? 'Package';
  const run = (what: 'cache' | 'old' | 'unused') => void report(cleanup.mutateAsync({ what })).then((t) => t && onTask(t));
  const off = !canManage || !data.supported || cleanup.isPending;
  const c = data.cache;

  const row = (label: string, value: string, button: string, what: 'cache' | 'old' | 'unused', nothing: boolean) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-ink-2">{label}</span>
      <div className="flex items-center gap-4">
        <span className="text-sm font-medium text-ink">{value}</span>
        <Button variant="outline" className="h-8 w-40 text-xs" disabled={off || nothing} onClick={() => run(what)}>
          {button}
        </Button>
      </div>
    </div>
  );

  return (
    <Panel className="flex flex-col p-4">
      <PanelHeader
        title={
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-brand" />
            {tool} {tr('Cache & Cleanup')}
          </div>
        }
      />
      <p className="mt-1 text-[0.8rem] text-ink-2">{tr('Manage package cache and free up disk space.')}</p>

      <div className="mt-6 flex flex-col gap-4">
        {row(tr('{tool} Cache Size', { tool }), c.cacheBytes != null ? bytes(c.cacheBytes) : '—', tr('Clear Cache'), 'cache', c.cacheBytes === 0)}
        {row(c.oldLabel, c.oldBytes ? bytes(c.oldBytes) : c.oldCount != null ? tr('{oldCount} packages', { oldCount: c.oldCount }) : '—', tr('Remove Old Packages'), 'old', !c.oldCount && !c.oldBytes)}
        {row(tr('Unused Dependencies'), c.unused != null ? tr('{unused} packages', { unused: c.unused }) : '—', tr('Autoremove'), 'unused', !c.unused)}
      </div>
    </Panel>
  );
}
