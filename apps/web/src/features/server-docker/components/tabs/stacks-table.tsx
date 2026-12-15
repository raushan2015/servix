// Author: RAUSHAN KUMAR CHAUDHARY
import type { StackItem } from '@servix/types';
import { FilePen, Play, RotateCw, Square } from 'lucide-react';
import { DeleteButton, TD, TH } from './row-actions';
import { t } from '@/lib/i18n';

export function StacksTable({ items, onAction, onEdit, onDown }: { items: StackItem[]; onAction: (s: StackItem, a: 'start' | 'stop' | 'restart') => void; onEdit: (s: StackItem) => void; onDown: (s: StackItem) => void }) {
  const btn = 'flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] border border-line-strong text-ink hover:border-brand/60 disabled:opacity-30';
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-auto max-lg:max-h-[32rem]">
      <table className="w-full text-[0.78rem] max-lg:whitespace-nowrap">
        <thead>
          <tr>
            {['Stack', 'Services', 'Running', 'Folder', 'Source', ''].map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.name} className="hover:bg-white/[0.03]">
              <td className={`${TD} text-white`}>{s.name}</td>
              <td className={`${TD} text-ink`}>{s.services}</td>
              <td className={`${TD} ${s.running ? 'text-green' : 'text-ink-2'}`}>{s.running}</td>
              <td className={`${TD} max-w-[18rem] truncate font-mono text-[0.72rem] text-ink-2`} title={s.workingDir ?? ''}>
                {s.workingDir ?? '—'}
              </td>
              <td className={`${TD} text-ink-2`}>{s.managed ? 'Servix' : t('External')}</td>
              <td className={`${TD} max-lg:sticky max-lg:right-0 max-lg:bg-panel`}>
                <span className="flex flex-nowrap gap-[0.35rem]">
                  <button type="button" aria-label={t('Start {name}', { name: s.name })} className={btn} onClick={() => onAction(s, 'start')}>
                    <Play className="h-[0.75rem] w-[0.75rem]" />
                  </button>
                  <button type="button" aria-label={t('Stop {name}', { name: s.name })} className={btn} onClick={() => onAction(s, 'stop')}>
                    <Square className="h-[0.7rem] w-[0.7rem]" />
                  </button>
                  <button type="button" aria-label={t('Restart {name}', { name: s.name })} className={btn} onClick={() => onAction(s, 'restart')}>
                    <RotateCw className="h-[0.75rem] w-[0.75rem]" />
                  </button>
                  <button type="button" aria-label={t('Edit the compose file of {name}', { name: s.name })} title={s.managed ? t('Edit compose file') : t('Only stacks deployed from Servix can be edited here')} disabled={!s.managed} className={btn} onClick={() => onEdit(s)}>
                    <FilePen className="h-[0.75rem] w-[0.75rem]" />
                  </button>
                  <DeleteButton label={s.managed ? `${s.services ? 'Take down' : 'Delete'} ${s.name}` : t('Only stacks deployed from Servix can be taken down here')} disabled={!s.managed} onClick={() => onDown(s)} />
                </span>
              </td>
            </tr>
          ))}
          {!items.length && (
            <tr>
              <td colSpan={6} className="py-[2rem] text-center text-[0.84rem] text-ink-2">
                {t('No stacks yet. Deploy one from a template, a Git repository or your own compose file.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
