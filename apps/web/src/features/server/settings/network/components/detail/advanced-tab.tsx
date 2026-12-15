// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { InterfaceConfig, NetInterface } from '@servix/types';
import { useState, type ReactNode } from 'react';
import { Btn } from '../../../components/btn';
import { bytes } from '../../../settings-format';
import { Rows } from './kv-rows';
import { t } from '@/lib/i18n';

/** MTU and link counters. */
export function AdvancedTab({ i, cfg, canManage, onSaveMtu }: { i: NetInterface; cfg: InterfaceConfig | undefined; canManage: boolean; onSaveMtu: (mtu: number | null) => void }) {
  const [mtu, setMtu] = useState(String(cfg?.mtu ?? i.mtu));
  const n = Number(mtu);
  const valid = mtu === '' || (Number.isInteger(n) && n >= 576 && n <= 9216);
  return (
    <div className="flex flex-col gap-[0.8rem]">
      <div className="flex items-end gap-[0.6rem]">
        <label className="flex flex-col gap-[0.25rem] text-[0.74rem] text-ink">
          {t('MTU (bytes)')}
          <input value={mtu} onChange={(e) => setMtu(e.target.value.replace(/\D/g, ''))} disabled={!canManage || !!cfg?.readOnly} className="h-[2rem] w-[7rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-white disabled:opacity-50" />
        </label>
        <Btn variant="primary" disabled={!canManage || !!cfg?.readOnly || !cfg || !valid || n === (cfg.mtu ?? i.mtu)} onClick={() => onSaveMtu(mtu === '' ? null : n)}>
          {t('Apply MTU')}
        </Btn>
        {!valid && <span className="pb-[0.4rem] text-[0.7rem] text-red">576–9216</span>}
      </div>
      <Rows
        rows={[
          ['Kind', i.typeLabel],
          ['Driver', i.driver ?? '-'],
          ['Duplex', i.duplex ?? '-'],
          ...(i.parent ? [['VLAN', `${i.vlanId} on ${i.parent}`] as [string, ReactNode]] : []),
          ...(i.master ? [['Member of', i.master] as [string, ReactNode]] : []),
          ...(i.managedBy ? [['Managed by', i.managedBy] as [string, ReactNode]] : []),
          ['Received', `${bytes(i.rxBytes)} · ${i.rxPackets.toLocaleString()} packets`],
          ['Sent', `${bytes(i.txBytes)} · ${i.txPackets.toLocaleString()} packets`],
          ['Errors', `RX ${i.rxErrors} · TX ${i.txErrors}`],
          ['Dropped', `RX ${i.rxDropped} · TX ${i.txDropped}`],
        ]}
      />
    </div>
  );
}
