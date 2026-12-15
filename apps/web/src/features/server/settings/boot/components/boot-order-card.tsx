// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootOrder, BootOrderEntry } from '@servix/types';
import { ChevronDown, ChevronUp, Grid2x2, List, MoreHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { t } from '@/lib/i18n';

const COLS = 'grid grid-cols-[3rem_minmax(0,1fr)_3.8rem_6rem_4.2rem_3.2rem] max-lg:min-w-[30rem] items-center';

export type BootEntryAction = 'enable' | 'disable' | 'next' | 'clear-next';

/** UEFI boot entries in firmware order; Edit Boot Order unlocks the arrows, Save writes the order. */
export function BootOrderCard({ order, canManage, busy, onSave, onEntry }: { order?: BootOrder; canManage: boolean; busy: boolean; onSave: (nums: string[]) => void; onEntry: (e: BootOrderEntry | null, a: BootEntryAction) => void }) {
  const [editing, setEditing] = useState(false);
  // While editing, the arrows reorder a copy; otherwise the list is the server's.
  const [edited, setEdited] = useState<BootOrderEntry[] | null>(null);
  const draft = editing && edited ? edited : (order?.entries ?? []);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= draft.length) return;
    const next = [...draft];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setEdited(next);
  };
  const dirty = draft.map((e) => e.num).join() !== (order?.entries ?? []).map((e) => e.num).join();

  return (
    <Panel
      icon={List}
      title={t('Boot Order')}
      subtitle={t('View and manage the system boot order.')}
      className="[grid-area:order]"
      actions={
        editing ? (
          <>
            <Btn
              size="md"
              onClick={() => {
                setEditing(false);
                setEdited(null);
              }}
              icon={<X className="h-[0.95rem] w-[0.95rem]" />}>
              {t('Cancel')}
            </Btn>
            <Btn
              variant="primary"
              size="md"
              disabled={!dirty || busy}
              onClick={() => {
                onSave(draft.map((e) => e.num));
                setEditing(false);
                setEdited(null);
              }}
            >
              {busy ? t('Saving…') : t('Save Order')}
            </Btn>
          </>
        ) : (
          <Btn variant="primary" size="md" disabled={!order?.supported || !canManage} onClick={() => setEditing(true)} icon={<Grid2x2 className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Edit Boot Order')}
          </Btn>
        )
      }
    >
      <div className="mx-[0.55rem] mt-[0.45rem] mb-[0.5rem] flex min-h-0 flex-1 flex-col rounded-[0.4rem] border border-line-soft">
        <div className={`${COLS} h-[1.8rem] shrink-0 border-b border-line-soft px-[0.5rem] text-[0.74rem] text-ink-2`}>
          <span>{t('Order')}</span>
          <span>{t('Device')}</span>
          <span>{t('Type')}</span>
          <span>{t('Status')}</span>
          <span />
          <span className="text-right">{t('Actions')}</span>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {!order && <p className="p-[0.7rem] text-[0.76rem] text-ink-2">{t('Reading boot entries…')}</p>}
          {order && !order.supported && <p className="p-[0.7rem] text-[0.76rem] text-ink-2">{order.reason}</p>}
          {draft.map((e, i) => {
            const label = !e.active ? 'Disabled' : e.num === order?.current ? 'Active' : e.num === order?.next ? 'Next Boot' : 'Available';
            return (
              <div key={e.num} className={`${COLS} h-[2rem] border-b border-line-soft px-[0.5rem] text-[0.76rem] last:border-0`}>
                <span className="pl-[0.4rem] text-white">{i + 1}</span>
                <span className="truncate text-white" title={t('Boot{num}', { num: e.num })}>
                  {e.label}
                </span>
                <span className="text-ink">{e.type}</span>
                <StatusDot tone={e.active ? 'green' : 'red'}>
                  <span className={label === 'Active' ? 'text-green' : label === 'Disabled' ? 'text-red' : 'text-ink'}>{label}</span>
                </StatusDot>
                <span className="flex h-[1.45rem] w-[3.3rem] items-center justify-around rounded-[0.3rem] border border-line-strong bg-[#071d39]">
                  <button type="button" aria-label={t('Move {label} up', { label: e.label })} disabled={!editing || i === 0} onClick={() => move(i, -1)} className="text-ink hover:text-white disabled:opacity-40">
                    <ChevronUp className="h-[0.85rem] w-[0.85rem]" />
                  </button>
                  <button type="button" aria-label={t('Move {label} down', { label: e.label })} disabled={!editing || i === draft.length - 1} onClick={() => move(i, 1)} className="text-ink hover:text-white disabled:opacity-40">
                    <ChevronDown className="h-[0.85rem] w-[0.85rem]" />
                  </button>
                </span>
                <span className="flex justify-end">
                  <MenuButton label={t('Actions for {label}', { label: e.label })} trigger={<MoreHorizontal className="h-[1rem] w-[1rem]" />} className="flex h-[1.5rem] w-[2.2rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
                    {(close) => (
                      <>
                        <button type="button" role="menuitem" className={menuItem} disabled={!canManage || !e.active} onClick={() => (close(), onEntry(e, 'next'))}>
                          {t('Boot this entry next time only')}
                        </button>
                        {order?.next && (
                          <button type="button" role="menuitem" className={menuItem} disabled={!canManage} onClick={() => (close(), onEntry(null, 'clear-next'))}>
                            {t('Clear one-time boot entry')}
                          </button>
                        )}
                        <button type="button" role="menuitem" className={`${menuItem} ${e.active ? 'text-red' : ''}`} disabled={!canManage || e.num === order?.current} onClick={() => (close(), onEntry(e, e.active ? 'disable' : 'enable'))}>
                          {e.active ? t('Disable entry') : t('Enable entry')}
                        </button>
                      </>
                    )}
                  </MenuButton>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}
