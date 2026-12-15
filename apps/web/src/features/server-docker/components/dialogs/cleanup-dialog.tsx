// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerItem, ImageItem, NetworkItem, PruneKind, PruneResult, VolumeItem } from '@servix/types';
import { Button } from '@servix/ui';
import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { usePrune } from '../../api/actions/use-prune';
import { size } from '../../docker-format';
import { t } from '@/lib/i18n';

const BUILT_IN = ['bridge', 'host', 'none'];

/** Clean Up: delete what nothing uses, one kind at a time, and show what was freed. */
export function CleanupDialog({ containers, images, volumes, networks, onClose }: { containers: ContainerItem[]; images: ImageItem[]; volumes: VolumeItem[]; networks: NetworkItem[]; onClose: () => void }) {
  const prune = usePrune();
  const [picked, setPicked] = useState<Set<PruneKind>>(new Set());
  const [done, setDone] = useState<PruneResult[]>([]);
  const [running, setRunning] = useState<PruneKind>();
  const [error, setError] = useState<string>();

  const unusedImages = images.filter((i) => !i.containers);
  const unusedVolumes = volumes.filter((v) => !v.usedBy.length);
  const sum = (list: { size: number | null }[]) => list.reduce((a, x) => a + (x.size ?? 0), 0);
  const rows: { kind: PruneKind; title: string; note: string; count: string; danger?: boolean }[] = [
    { kind: 'containers', title: t('Stopped containers'), note: t('Containers that are not running are deleted. Their named volumes stay.'), count: `${containers.filter((c) => ['exited', 'created', 'dead'].includes(c.state)).length}` },
    { kind: 'images', title: t('Unused images'), note: t('Every image no container was made from. They are downloaded again when needed.'), count: `${unusedImages.length} · ${size(sum(unusedImages))}` },
    { kind: 'networks', title: t('Unused networks'), note: t('Networks no container is attached to.'), count: `${networks.filter((n) => !n.containers && !BUILT_IN.includes(n.name)).length}` },
    { kind: 'cache', title: t('Build cache'), note: t('Layers kept from image builds. The next build takes longer.'), count: '' },
    { kind: 'volumes', title: t('Unused volumes'), note: t('All data in volumes that no container mounts is permanently deleted — including volumes of stacks that are only taken down.'), count: `${unusedVolumes.length} · ${size(sum(unusedVolumes))}`, danger: true },
  ];
  const toggle = (k: PruneKind) => setPicked((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set([...s, k])));

  async function run() {
    setError(undefined);
    const results: PruneResult[] = [];
    try {
      // Containers first: removing them is what makes their images, networks and volumes unused.
      for (const { kind } of rows.filter((r) => picked.has(r.kind))) {
        setRunning(kind);
        results.push(await prune.mutateAsync({ kind }));
      }
      setPicked(new Set());
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
    } finally {
      setRunning(undefined);
      if (results.length) setDone(results);
    }
  }

  return (
    <Dialog
      title={t('Clean Up Docker')}
      subtitle={t('Delete what nothing uses to free disk space. Nothing that is in use is touched.')}
      width="36rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Close')}
          </Button>
          <button type="button" disabled={!picked.size || !!running} onClick={() => void run()} className="h-[2.3rem] rounded-[0.45rem] bg-red px-[1.2rem] text-[0.85rem] font-medium text-white hover:brightness-110 disabled:opacity-50">
            {running ? t('Cleaning {v1}…', { v1: rows.find((r) => r.kind === running)!.title.toLowerCase() }) : t('Delete selected')}
          </button>
        </>
      }
    >
      <ul className="space-y-[0.5rem]">
        {rows.map((r) => (
          <li key={r.kind}>
            <label aria-label={r.title} className={`flex cursor-pointer flex-nowrap items-start gap-[0.7rem] rounded-[0.45rem] border px-[0.8rem] py-[0.6rem] ${picked.has(r.kind) ? (r.danger ? 'border-red/50 bg-red/5' : 'border-brand/60 bg-brand/5') : 'border-line bg-panel-2/60'}`}>
              <input type="checkbox" className="mt-[0.2rem]" checked={picked.has(r.kind)} onChange={() => toggle(r.kind)} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-[0.5rem] text-[0.86rem] text-white">
                  {r.title}
                  {r.count && <span className="ml-auto text-[0.76rem] text-ink-2">{r.count}</span>}
                </span>
                <span className={`mt-[0.15rem] block text-[0.76rem] ${r.danger ? 'text-amber' : 'text-ink-2'}`}>{r.note}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <ul className="mt-[0.8rem] space-y-[0.25rem] text-[0.8rem] text-green">
          {done.map((d) => (
            <li key={d.kind} className="flex items-center gap-[0.4rem]">
              <CircleCheck className="h-[0.9rem] w-[0.9rem]" /> {rows.find((r) => r.kind === d.kind)!.title}: {d.removed} {t('removed')}{d.reclaimed > 0 && t(', {v1} freed', { v1: size(d.reclaimed) })}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-[0.7rem] text-[0.8rem] whitespace-pre-wrap text-red">{error}</p>}
    </Dialog>
  );
}
