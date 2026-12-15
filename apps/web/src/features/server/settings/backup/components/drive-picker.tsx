// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RaidCandidate } from '@servix/types';
import { t } from '@/lib/i18n';

/** Check list of the free drives an array, pool or volume can be built from. */
export function DrivePicker({ candidates, picked, onChange }: { candidates: RaidCandidate[]; picked: string[]; onChange: (picked: string[]) => void }) {
  return (
    <div className="max-h-[11rem] overflow-y-auto rounded-[0.35rem] border border-line">
      {candidates.length === 0 ? (
        <p className="p-[0.8rem] text-center text-[0.76rem] text-ink-2">{t('No free drive: every drive holds the running system, is mounted, or is already in an array, pool or volume. Unmount a drive on the Storage page to use it here.')}</p>
      ) : (
        candidates.map((c) => (
          <label key={c.path} className="flex cursor-pointer items-center gap-[0.6rem] border-b border-white/5 px-[0.7rem] py-[0.4rem] text-[0.76rem] last:border-0 hover:bg-white/[0.03]">
            <input type="checkbox" checked={picked.includes(c.path)} onChange={(e) => onChange(e.target.checked ? [...picked, c.path] : picked.filter((p) => p !== c.path))} />
            <span className="w-[8.5rem] shrink-0 font-mono text-white">{c.path}</span>
            <span className="min-w-0 flex-1 truncate text-ink-2" title={c.description}>
              {c.description}
            </span>
          </label>
        ))
      )}
    </div>
  );
}
