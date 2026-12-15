// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { RaidCandidate, RaidLevel } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useCreateRaid } from '../api/actions/use-create-raid';
import { useFeedback } from '../../use-feedback';
import { DrivePicker } from './drive-picker';
import { t } from '@/lib/i18n';

const LEVELS: { level: RaidLevel; label: string; min: number; note: string; usable: (n: number) => number }[] = [
  { level: 'raid1', get label() { return t('RAID 1 — mirror'); }, min: 2, get note() { return t('Every drive holds a full copy. Survives the loss of all drives but one.'); }, usable: () => 1 },
  { level: 'raid5', get label() { return t('RAID 5 — one parity drive'); }, min: 3, get note() { return t('Survives the loss of one drive.'); }, usable: (n) => n - 1 },
  { level: 'raid6', get label() { return t('RAID 6 — two parity drives'); }, min: 4, get note() { return t('Survives the loss of two drives.'); }, usable: (n) => n - 2 },
  { level: 'raid10', get label() { return t('RAID 10 — striped mirrors'); }, min: 4, get note() { return t('Fast, and survives one lost drive in each pair. Needs an even number of drives.'); }, usable: (n) => n / 2 },
  { level: 'raid0', get label() { return t('RAID 0 — stripe, no protection'); }, min: 2, get note() { return t('All the space, no safety: one failed drive loses everything.'); }, usable: (n) => n },
];

const gb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);

/** Pick a level and free drives, and build the array. */
export function RaidCreateForm({ candidates, onDone }: { candidates: RaidCandidate[]; onDone: () => void }) {
  const fb = useFeedback();
  const create = useCreateRaid();
  const [level, setLevel] = useState<RaidLevel>('raid1');
  const [picked, setPicked] = useState<string[]>([]);
  const def = LEVELS.find((l) => l.level === level)!;
  const chosen = candidates.filter((c) => picked.includes(c.path));
  const smallest = chosen.length ? Math.min(...chosen.map((c) => c.sizeBytes)) : 0;
  const problem = chosen.length < def.min ? `Choose at least ${def.min} drives` : level === 'raid10' && chosen.length % 2 ? 'Choose an even number of drives' : null;

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      <div className="flex items-center gap-[0.6rem]">
        <label htmlFor="raid-level" className="text-[0.76rem] text-ink-2">
          {t('Level')}
        </label>
        <select id="raid-level" value={level} onChange={(e) => setLevel(e.target.value as RaidLevel)} className="h-[1.9rem] rounded-[0.35rem] border border-line bg-panel-2 px-[0.5rem] text-[0.76rem] text-white">
          {LEVELS.map((l) => (
            <option key={l.level} value={l.level}>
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
          {problem ?? t('Usable space about {v1}. Everything on {v2} is erased.', { v1: gb(smallest * def.usable(chosen.length)), v2: chosen.map((c) => c.path).join(', ') })}
        </p>
        <Btn onClick={onDone}>{t('Cancel')}</Btn>
        <Btn
          variant="danger"
          disabled={!!problem || create.isPending}
          onClick={() =>
            create
              .mutateAsync({ level, devices: picked })
              .then((r) => {
                fb.setNotice(t('RAID array {name} was built. Format and mount it on the Storage page.', { name: r.name }));
                onDone();
              })
              .catch((e: Error) => e.message !== 'Cancelled' && fb.setError(e.message || t('The array could not be built')))
          }
        >
          {create.isPending ? t('Building…') : t('Erase drives and build')}
        </Btn>
      </div>
    </div>
  );
}
