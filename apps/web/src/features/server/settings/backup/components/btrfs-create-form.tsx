// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { BtrfsProfile, RaidCandidate } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useCreateBtrfsVolume } from '../api/actions/use-create-btrfs-volume';
import { INPUT, SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { BTRFS_PROFILES } from './btrfs-profiles';
import { DrivePicker } from './drive-picker';
import { t } from '@/lib/i18n';

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$/;

/** Name a volume, pick a profile and free drives, and build it. */
export function BtrfsCreateForm({ candidates, taken, onDone }: { candidates: RaidCandidate[]; taken: string[]; onDone: () => void }) {
  const fb = useFeedback();
  const create = useCreateBtrfsVolume();
  const [label, setLabel] = useState('');
  const [profile, setProfile] = useState<BtrfsProfile>('raid1');
  const [picked, setPicked] = useState<string[]>([]);
  const def = BTRFS_PROFILES.find((p) => p.profile === profile)!;
  const chosen = candidates.filter((c) => picked.includes(c.path));
  const total = chosen.reduce((s, c) => s + c.sizeBytes, 0);
  const smallest = chosen.length ? Math.min(...chosen.map((c) => c.sizeBytes)) : 0;
  const problem = !label
    ? 'Give the volume a name'
    : !NAME.test(label)
      ? 'The name uses letters, digits, "-", "_" and "."'
      : taken.includes(label)
        ? `A volume named ${label} already exists`
        : chosen.length < def.min
          ? `Choose at least ${def.min} drive${def.min === 1 ? '' : 's'}`
          : null;

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      <div className="flex items-center gap-[0.6rem]">
        <label htmlFor="btrfs-name" className="text-[0.76rem] text-ink-2">
          {t('Name')}
        </label>
        <input id="btrfs-name" data-autofocus value={label} onChange={(e) => setLabel(e.target.value.trim())} placeholder={t('data')} maxLength={61} className={`${INPUT} w-[9rem] font-mono`} />
        <label htmlFor="btrfs-profile" className="text-[0.76rem] text-ink-2">
          {t('Profile')}
        </label>
        <select id="btrfs-profile" value={profile} onChange={(e) => setProfile(e.target.value as BtrfsProfile)} className={SELECT}>
          {BTRFS_PROFILES.map((p) => (
            <option key={p.profile} value={p.profile}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-[0.5rem] text-[0.72rem] text-ink-2">{def.note}</p>

      <div className="mt-[0.6rem]">
        <DrivePicker candidates={candidates} picked={picked} onChange={setPicked} />
      </div>

      <div className="mt-[0.7rem] flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.72rem] text-amber">
          {problem ?? t('About {v1} usable, mounted at /mnt/{label}. Everything on {v3} is erased.', { v1: poolSize(def.usable(total, smallest, chosen.length)), label, v3: chosen.map((c) => c.path).join(', ') })}
        </p>
        <Btn onClick={onDone}>{t('Cancel')}</Btn>
        <Btn
          variant="danger"
          disabled={!!problem || create.isPending}
          onClick={() =>
            create
              .mutateAsync({ label, profile, devices: picked })
              .then((r) => {
                fb.setNotice(t('Btrfs volume {label} was built and is mounted at {mountPoint}', { label, mountPoint: r.mountPoint }));
                onDone();
              })
              .catch(reportTo(fb.setError, t('The volume could not be built')))
          }
        >
          {create.isPending ? t('Building…') : t('Erase drives and build')}
        </Btn>
      </div>
    </div>
  );
}
