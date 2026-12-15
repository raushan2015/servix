// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Camera, RotateCcw, Trash2 } from 'lucide-react';
import { useSnapshots } from '../../api/queries';
import { ago } from '../../vm-format';
import { t } from '@/lib/i18n';

/** Snapshots of one VM with revert / delete. */
export function VmSnapshots({
  name,
  now,
  onTake,
  onRevert,
  onDelete,
}: {
  name: string;
  now: number;
  onTake: () => void;
  onRevert: (s: string) => void;
  onDelete: (s: string) => void;
}) {
  const { data = [], isLoading } = useSnapshots(true, name);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.5rem]">
      <button
        type="button"
        onClick={onTake}
        className="flex h-[2.1rem] items-center justify-center gap-[0.45rem] rounded-[0.4rem] bg-brand-deep text-[0.78rem] text-white hover:bg-brand"
      >
        <Camera className="h-[0.9rem] w-[0.9rem]" /> {t('Take snapshot')}
      </button>
      <ul className="scrollbar-thin min-h-0 flex-1 space-y-[0.4rem] overflow-y-auto">
        {data.map((s) => (
          <li
            key={s.name}
            className="flex items-center gap-[0.6rem] rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.7rem] py-[0.5rem] text-[0.76rem]"
          >
            <Camera className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-white">
                {s.name}{' '}
                {s.current && (
                  <span className="ml-[0.3rem] rounded-[0.25rem] bg-green/15 px-[0.3rem] text-[0.62rem] text-green">
                    {t('current')}
                  </span>
                )}
              </span>
              <span className="block truncate text-[0.66rem] text-ink-2">
                {s.createdAt ? ago(s.createdAt, now) : ''} {t('· VM was')} {s.state}
                {s.description ? ` · ${s.description}` : ''}
              </span>
            </span>
            <button
              type="button"
              aria-label={t('Revert to {name}', { name: s.name })}
              title={t('Revert')}
              onClick={() => onRevert(s.name)}
              className="text-ink-2 hover:text-white"
            >
              <RotateCcw className="h-[0.9rem] w-[0.9rem]" />
            </button>
            <button
              type="button"
              aria-label={t('Delete {name}', { name: s.name })}
              title={t('Delete')}
              onClick={() => onDelete(s.name)}
              className="text-ink-2 hover:text-red"
            >
              <Trash2 className="h-[0.9rem] w-[0.9rem]" />
            </button>
          </li>
        ))}
        {!isLoading && !data.length && (
          <li className="py-[1.5rem] text-center text-[0.8rem] text-ink-2">{t('No snapshots yet.')}</li>
        )}
      </ul>
    </div>
  );
}
