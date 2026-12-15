// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { BtrfsProfile, BtrfsVolume, HostTask, RaidCandidate } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { useBalanceBtrfsVolume } from '../api/actions/use-balance-btrfs-volume';
import { useDeleteBtrfsVolume } from '../api/actions/use-delete-btrfs-volume';
import { useMountBtrfsVolume } from '../api/actions/use-mount-btrfs-volume';
import { useScrubBtrfsVolume } from '../api/actions/use-scrub-btrfs-volume';
import { useUnmountBtrfsVolume } from '../api/actions/use-unmount-btrfs-volume';
import { SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { BTRFS_PROFILES } from './btrfs-profiles';
import { BtrfsSubvolumes } from './btrfs-subvolumes';
import { BtrfsVolumeDrives } from './btrfs-volume-drives';
import { t as tr, tk } from '@/lib/i18n';

const SECTIONS = [tk('Drives'), tk('Subvolumes')] as const;
const profileName = (p: string | null) => (p ? p.split('+').map((x) => x.replace(/^raid/, 'RAID ').replace(/^single$/, 'Single').replace(/^dup$/, 'Dup')).join(' + ') : 'Btrfs');

/** One volume: its state, and its drives, subvolumes and snapshots. */
export function BtrfsVolumeCard({ volume: v, candidates, onTask }: { volume: BtrfsVolume; candidates: RaidCandidate[]; onTask: (t: HostTask) => void }) {
  const fb = useFeedback();
  const name = v.label ?? v.uuid.slice(0, 8);
  const id = { uuid: v.uuid, name };
  const mount = useMountBtrfsVolume();
  const unmount = useUnmountBtrfsVolume();
  const scrub = useScrubBtrfsVolume();
  const balance = useBalanceBtrfsVolume();
  const del = useDeleteBtrfsVolume();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('Drives');
  const [confirm, setConfirm] = useState<'delete' | null>(null);
  const [convert, setConvert] = useState<BtrfsProfile | ''>('');
  const drives = v.devices.filter((d) => d.path).length;
  const errors = v.devices.reduce((s, d) => s + d.errors, 0);
  const mixed = !!v.dataProfile?.includes('+');
  const tone = v.missing || errors ? 'amber' : v.busy ? 'blue' : v.mountPoint ? 'green' : 'gray';
  const state = v.missing ? `Degraded · ${v.missing} drive${v.missing === 1 ? '' : 's'} missing` : v.busy ? (v.busy === 'scrub' ? 'Scrubbing' : 'Balancing') : !v.mountPoint ? 'Not mounted' : errors ? `${errors} error${errors === 1 ? '' : 's'}` : 'Healthy';

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      {confirm === 'delete' && (
        <ConfirmDialog
          title={tr('Delete Btrfs volume {name}?', { name })}
          body={tr('Its {drives} drive{v2} wiped and freed. Everything stored on {name} ({v4}) is lost.', { drives, v2: drives === 1 ? ' is' : 's are', name, v4: poolSize(v.usedBytes) })}
          confirm={tr('Delete volume')}
          onConfirm={() => del.mutateAsync(id).then(() => fb.setNotice(tr('Btrfs volume {name} was deleted; its drives are free', { name })))}
          onClose={() => setConfirm(null)}
        />
      )}

      <div className="flex items-center gap-[0.6rem] text-[0.8rem]">
        <span className="font-mono font-semibold text-white">{name}</span>
        <StatusDot tone={tone}>{state}</StatusDot>
        <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink-2">
          {profileName(v.dataProfile)} · {poolSize(v.usedBytes)} {tr('of')} {poolSize(v.sizeBytes)} {tr('used')}{v.mountPoint ? tr(' · mounted at {mountPoint}', { mountPoint: v.mountPoint }) : ''}
        </span>
        {v.mountPoint ? (
          <>
            {v.busy === 'scrub' ? (
              <Btn size="xs" disabled={scrub.isPending} onClick={() => scrub.mutateAsync({ ...id, stop: true }).then(() => fb.setNotice(tr('The scrub of {name} was stopped', { name }))).catch(reportTo(fb.setError, tr('The scrub could not be stopped')))}>
                {tr('Stop scrub')}
              </Btn>
            ) : (
              <Btn size="xs" disabled={!!v.busy || scrub.isPending} onClick={() => scrub.mutateAsync(id).then(() => fb.setNotice(tr('Scrubbing {name}; progress shows here', { name }))).catch(reportTo(fb.setError, tr('The scrub could not start')))}>
                {tr('Scrub')}
              </Btn>
            )}
            <Btn size="xs" disabled={v.system || unmount.isPending} title={v.system ? tr('Holds the running system') : undefined} onClick={() => unmount.mutateAsync(id).then(() => fb.setNotice(tr('Btrfs volume {name} was unmounted', { name }))).catch(reportTo(fb.setError, tr('The volume could not be unmounted')))}>
              {tr('Unmount')}
            </Btn>
          </>
        ) : (
          <Btn size="xs" variant="primary" disabled={mount.isPending} onClick={() => mount.mutateAsync(id).then((r) => fb.setNotice(tr('Btrfs volume {name} is mounted at {mountPoint}', { name, mountPoint: r.mountPoint }))).catch(reportTo(fb.setError, tr('The volume could not be mounted')))}>
            {mount.isPending ? tr('Mounting…') : tr('Mount')}
          </Btn>
        )}
        <Btn size="xs" variant="danger" disabled={v.system || !!v.mountPoint} title={v.system ? tr('Holds the running system') : v.mountPoint ? tr('Unmount it first') : undefined} onClick={() => setConfirm('delete')}>
          {tr('Delete')}
        </Btn>
      </div>
      {v.scrub && <p className="mt-[0.4rem] truncate text-[0.72rem] text-ink-2">{tr('Last scrub: {scrub}', { scrub: v.scrub })}</p>}
      {mixed && <p className="mt-[0.4rem] text-[0.73rem] text-amber">{tr('Part of the data was written while a drive was missing and has one copy only. Convert the volume to its profile again to give it back its second copy.')}</p>}

      {!v.mountPoint ? (
        <p className="mt-[0.6rem] text-[0.75rem] text-ink-2">
          {drives} {tr('drive')}{drives === 1 ? '' : 's'}: {v.devices.map((d) => d.path ?? 'missing').join(', ')}{tr('. Mount the volume to manage its drives, subvolumes and snapshots.')}
        </p>
      ) : (
        <>
          <div role="tablist" className="mt-[0.6rem] flex items-center gap-[1rem] border-b border-white/5 text-[0.74rem]">
            {SECTIONS.map((s) => (
              <button key={s} type="button" role="tab" aria-selected={s === section} onClick={() => setSection(s)} className={`-mb-px border-b-2 pb-[0.35rem] ${s === section ? 'border-brand text-white' : 'border-transparent text-ink-2 hover:text-white'}`}>
                {tr(s)} ({s === 'Drives' ? v.devices.length : v.subvolumes.length})
              </button>
            ))}
            <span className="flex-1" />
            <span className="mb-[0.35rem] inline-flex items-center gap-[0.4rem]">
              <select aria-label={tr('Profile to convert {name} to', { name })} value={convert} onChange={(e) => setConvert(e.target.value as BtrfsProfile | '')} className={`${SELECT} h-[1.55rem] text-[0.7rem]`}>
                <option value="">{tr('Balance, keep the profile')}</option>
                {BTRFS_PROFILES.filter((p) => p.min <= drives).map((p) => (
                  <option key={p.profile} value={p.profile}>
                    {tr('Convert to {label}', { label: p.label })}
                  </option>
                ))}
              </select>
              <Btn
                size="xs"
                disabled={!!v.busy || balance.isPending}
                title={tr('Rewrites the data over all drives; the volume stays in use meanwhile')}
                onClick={() =>
                  balance
                    .mutateAsync({ ...id, ...(convert && { profile: convert }) })
                    .then(onTask)
                    .catch(reportTo(fb.setError, tr('The balance could not start')))
                }
              >
                {convert ? tr('Convert') : tr('Balance')}
              </Btn>
            </span>
          </div>
          {section === 'Drives' && <BtrfsVolumeDrives volume={v} candidates={candidates} onTask={onTask} />}
          {section === 'Subvolumes' && <BtrfsSubvolumes volume={v} />}
        </>
      )}
    </div>
  );
}
