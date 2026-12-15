// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { RaidCandidate, ZfsLayout } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useCreateZfsPool } from '../api/actions/use-create-zfs-pool';
import { INPUT, SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { DrivePicker } from './drive-picker';
import { t } from '@/lib/i18n';

const LAYOUTS: { layout: ZfsLayout; label: string; min: number; note: string; usable: (n: number) => number }[] = [
  { layout: 'mirror', get label() { return t('Mirror'); }, min: 2, get note() { return t('Every drive holds a full copy. Survives the loss of all drives but one.'); }, usable: () => 1 },
  { layout: 'raidz1', get label() { return t('RAID-Z1 — one parity drive'); }, min: 3, get note() { return t('Survives the loss of one drive.'); }, usable: (n) => n - 1 },
  { layout: 'raidz2', get label() { return t('RAID-Z2 — two parity drives'); }, min: 4, get note() { return t('Survives the loss of two drives.'); }, usable: (n) => n - 2 },
  { layout: 'raidz3', get label() { return t('RAID-Z3 — three parity drives'); }, min: 5, get note() { return t('Survives the loss of three drives.'); }, usable: (n) => n - 3 },
  { layout: 'stripe', get label() { return t('Stripe — no protection'); }, min: 1, get note() { return t('All the space, no safety: one failed drive loses everything.'); }, usable: (n) => n },
];
const NAME = /^[A-Za-z][A-Za-z0-9_.-]{0,40}$/;
const RESERVED = /^(mirror|raidz|draid|spare|log|cache|special|dedup|c\d)/;

/** Name a pool, pick a layout and free drives, and build it. */
export function ZfsCreateForm({ candidates, taken, onDone }: { candidates: RaidCandidate[]; taken: string[]; onDone: () => void }) {
  const fb = useFeedback();
  const create = useCreateZfsPool();
  const [name, setName] = useState('');
  const [layout, setLayout] = useState<ZfsLayout>('mirror');
  const [picked, setPicked] = useState<string[]>([]);
  const def = LAYOUTS.find((l) => l.layout === layout)!;
  const chosen = candidates.filter((c) => picked.includes(c.path));
  const smallest = chosen.length ? Math.min(...chosen.map((c) => c.sizeBytes)) : 0;
  const problem = !name
    ? 'Give the pool a name'
    : !NAME.test(name) || RESERVED.test(name)
      ? 'The name starts with a letter and uses letters, digits, "-", "_" and "." (not mirror, raidz, spare, log or cache)'
      : taken.includes(name)
        ? `A pool named ${name} already exists`
        : chosen.length < def.min
          ? `Choose at least ${def.min} drive${def.min === 1 ? '' : 's'}`
          : null;

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      <div className="flex items-center gap-[0.6rem]">
        <label htmlFor="zfs-name" className="text-[0.76rem] text-ink-2">
          {t('Name')}
        </label>
        <input id="zfs-name" data-autofocus value={name} onChange={(e) => setName(e.target.value.trim())} placeholder={t('tank')} maxLength={41} className={`${INPUT} w-[9rem] font-mono`} />
        <label htmlFor="zfs-layout" className="text-[0.76rem] text-ink-2">
          {t('Layout')}
        </label>
        <select id="zfs-layout" value={layout} onChange={(e) => setLayout(e.target.value as ZfsLayout)} className={SELECT}>
          {LAYOUTS.map((l) => (
            <option key={l.layout} value={l.layout}>
              {l.label}
            </option>
          ))}
        </select>
        <span className="min-w-0 flex-1 text-[0.72rem] text-ink-2">{def.note}</span>
      </div>

      <div className="mt-[0.7rem]">
        <DrivePicker candidates={candidates} picked={picked} onChange={setPicked} />
      </div>

      <div className="mt-[0.7rem] flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.72rem] text-amber">
          {problem ?? t('About {v1} usable, mounted at /mnt/{name}. Everything on {v3} is erased.', { v1: poolSize(smallest * def.usable(chosen.length)), name, v3: chosen.map((c) => c.path).join(', ') })}
        </p>
        <Btn onClick={onDone}>{t('Cancel')}</Btn>
        <Btn
          variant="danger"
          disabled={!!problem || create.isPending}
          onClick={() =>
            create
              .mutateAsync({ name, layout, devices: picked })
              .then((r) => {
                fb.setNotice(t('ZFS pool {name} was built and is mounted at {mountPoint}', { name: r.name, mountPoint: r.mountPoint }));
                onDone();
              })
              .catch(reportTo(fb.setError, t('The pool could not be built')))
          }
        >
          {create.isPending ? t('Building…') : t('Erase drives and build')}
        </Btn>
      </div>
    </div>
  );
}
