// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { RaidCandidate, ZfsPool } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { StatusDot, type Tone } from '@/features/server/settings/components/status-dot';
import { useClearZfsPool } from '../api/actions/use-clear-zfs-pool';
import { useDestroyZfsPool } from '../api/actions/use-destroy-zfs-pool';
import { useExportZfsPool } from '../api/actions/use-export-zfs-pool';
import { useScrubZfsPool } from '../api/actions/use-scrub-zfs-pool';
import { poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { ZfsDatasets } from './zfs-datasets';
import { ZfsPoolDrives } from './zfs-pool-drives';
import { ZfsSnapshots } from './zfs-snapshots';
import { t } from '@/lib/i18n';

const TONE: Record<ZfsPool['status'], Tone> = { Healthy: 'green', Degraded: 'amber', Faulted: 'red', Offline: 'gray', Unavailable: 'red' };
const SECTIONS = ['Drives', 'Datasets', 'Snapshots'] as const;

/** One pool: its state, and its drives, datasets and snapshots. */
export function ZfsPoolCard({ pool: p, candidates }: { pool: ZfsPool; candidates: RaidCandidate[] }) {
  const fb = useFeedback();
  const scrub = useScrubZfsPool();
  const clear = useClearZfsPool();
  const exp = useExportZfsPool();
  const destroy = useDestroyZfsPool();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('Drives');
  const [confirm, setConfirm] = useState<'destroy' | 'export' | null>(null);
  const errors = p.devices.reduce((s, d) => s + d.errors, 0);
  const root = p.datasets.find((d) => d.name === p.name);
  const count = { Drives: p.devices.length, Datasets: p.datasets.length, Snapshots: p.snapshots.length };

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      {confirm === 'destroy' && (
        <ConfirmDialog
          title={t('Destroy ZFS pool {name}?', { name: p.name })}
          body={t('The pool, its {length} dataset{v2} and {length2} snapshot{v4} are gone and its drives are freed. Everything stored on {name} ({v6}) is lost.', { length: p.datasets.length, v2: p.datasets.length === 1 ? '' : 's', length2: p.snapshots.length, v4: p.snapshots.length === 1 ? '' : 's', name: p.name, v6: poolSize(p.usedBytes) })}
          confirm={t('Destroy pool')}
          onConfirm={() => destroy.mutateAsync({ pool: p.name }).then(() => fb.setNotice(t('ZFS pool {name} was destroyed; its drives are free', { name: p.name })))}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'export' && (
        <ConfirmDialog
          title={t('Export ZFS pool {name}?', { name: p.name })}
          body={t('The pool is unmounted and detached, with its data kept. Its drives can then move to another server, or it can be imported here again.')}
          confirm={t('Export pool')}
          onConfirm={() => exp.mutateAsync({ pool: p.name }).then(() => fb.setNotice(t('ZFS pool {name} was exported', { name: p.name })))}
          onClose={() => setConfirm(null)}
        />
      )}

      <div className="flex items-center gap-[0.6rem] text-[0.8rem]">
        <span className="font-mono font-semibold text-white">{p.name}</span>
        <StatusDot tone={p.busy ? 'blue' : TONE[p.status]}>{p.busy ? `${p.status} · ${p.busy === 'scrub' ? 'scrubbing' : 'rebuilding'}` : p.status}</StatusDot>
        <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink-2">
          {p.layout} · {poolSize(p.usedBytes)} {t('of')} {poolSize(p.sizeBytes)} {t('used ·')} {root?.mounted ? t('mounted at {mountPoint}', { mountPoint: root.mountPoint }) : t('not mounted')}
        </span>
        {p.busy === 'scrub' ? (
          <Btn size="xs" disabled={scrub.isPending} onClick={() => scrub.mutateAsync({ pool: p.name, stop: true }).then(() => fb.setNotice(t('The scrub of {name} was stopped', { name: p.name }))).catch(reportTo(fb.setError, t('The scrub could not be stopped')))}>
            {t('Stop scrub')}
          </Btn>
        ) : (
          <Btn size="xs" disabled={!!p.busy || scrub.isPending} onClick={() => scrub.mutateAsync({ pool: p.name }).then(() => fb.setNotice(t('Scrubbing {name}; progress shows here', { name: p.name }))).catch(reportTo(fb.setError, t('The scrub could not start')))}>
            {t('Scrub')}
          </Btn>
        )}
        {(errors > 0 || p.problem) && (
          <Btn size="xs" disabled={clear.isPending} onClick={() => clear.mutateAsync({ pool: p.name }).then(() => fb.setNotice(t('The error counts of {name} were cleared', { name: p.name }))).catch(reportTo(fb.setError, t('The errors could not be cleared')))}>
            {t('Clear errors')}
          </Btn>
        )}
        <Btn size="xs" disabled={p.system} title={p.system ? t('Holds the running system') : undefined} onClick={() => setConfirm('export')}>
          {t('Export')}
        </Btn>
        <Btn size="xs" variant="danger" disabled={p.system} title={p.system ? t('Holds the running system') : undefined} onClick={() => setConfirm('destroy')}>
          {t('Destroy')}
        </Btn>
      </div>
      {p.problem && <p className="mt-[0.5rem] text-[0.73rem] text-amber">{p.problem}</p>}
      {p.scan && <p className="mt-[0.4rem] truncate text-[0.72rem] text-ink-2" title={p.scan}>{t('Last check: {scan}', { scan: p.scan })}</p>}

      <div role="tablist" className="mt-[0.6rem] flex gap-[1rem] border-b border-white/5 text-[0.74rem]">
        {SECTIONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={s === section} onClick={() => setSection(s)} className={`-mb-px border-b-2 pb-[0.35rem] ${s === section ? 'border-brand text-white' : 'border-transparent text-ink-2 hover:text-white'}`}>
            {t(s)} ({count[s]})
          </button>
        ))}
      </div>
      {section === 'Drives' && <ZfsPoolDrives pool={p} candidates={candidates} />}
      {section === 'Datasets' && <ZfsDatasets pool={p} />}
      {section === 'Snapshots' && <ZfsSnapshots pool={p} />}
    </div>
  );
}
