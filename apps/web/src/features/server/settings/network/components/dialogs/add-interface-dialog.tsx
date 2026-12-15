// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetInterface, NetPending } from '@servix/types';
import { Button } from '@servix/ui';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { AddGroupForm } from './add-group-form';
import { AddVlanForm } from './add-vlan-form';
import { t } from '@/lib/i18n';

const KINDS = [
  { key: 'vlan', label: 'VLAN', get note() { return t('A tagged network (802.1Q) on a port, bond or bridge.'); } },
  { key: 'bridge', get label() { return t('Bridge'); }, get note() { return t("A software switch: VMs and containers plugged into it share the ports' network."); } },
  { key: 'bond', get label() { return t('Bond'); }, get note() { return t('Several ports acting as one link, for failover or more throughput.'); } },
] as const;
type Kind = (typeof KINDS)[number]['key'];

/** Add Interface: a VLAN, a bridge or a bond, saved in the server's network configuration. */
export function AddInterfaceDialog({ interfaces, primary, onAdded, onClose }: { interfaces: NetInterface[]; primary: string | null; onAdded: (p: NetPending) => void; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('vlan');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const own = interfaces.filter((i) => !i.managedBy && i.kind !== 'loopback');
  const carriesVlan = (i: NetInterface) => interfaces.some((v) => v.kind === 'vlan' && v.parent === i.name);
  const free = (kinds: string[]) => own.filter((i) => kinds.includes(i.kind) && !i.master && !carriesVlan(i));
  const added = (p: NetPending) => {
    onAdded(p);
    onClose();
  };
  const def = KINDS.find((k) => k.key === kind)!;

  return (
    <Dialog
      title={t('Add Interface')}
      subtitle={def.note}
      width="36rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="add-interface" variant="solid" disabled={busy || !ok} className="h-[2.3rem] px-[1.2rem]">
            {busy ? t('Adding…') : t('Add {label}', { label: def.label })}
          </Button>
        </>
      }
    >
      <div role="tablist" className="mb-[0.9rem] flex gap-[0.4rem]">
        {KINDS.map((k) => (
          <button key={k.key} type="button" role="tab" aria-selected={k.key === kind} onClick={() => setKind(k.key)} className={`h-[1.9rem] flex-1 rounded-[0.35rem] border text-[0.78rem] font-medium transition-colors ${k.key === kind ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white/5 text-ink-2 hover:text-white'}`}>
            {k.label}
          </button>
        ))}
      </div>
      {kind === 'vlan' && <AddVlanForm parents={own.filter((i) => ['ethernet', 'bond', 'bridge'].includes(i.kind))} onAdded={added} onBusy={setBusy} onOk={setOk} />}
      {kind === 'bridge' && <AddGroupForm key="bridge" kind="bridge" ports={free(['ethernet', 'bond', 'vlan', 'virtual'])} primary={primary} taken={interfaces.map((i) => i.name)} onAdded={added} onBusy={setBusy} onOk={setOk} />}
      {kind === 'bond' && <AddGroupForm key="bond" kind="bond" ports={free(['ethernet', 'virtual'])} primary={primary} taken={interfaces.map((i) => i.name)} onAdded={added} onBusy={setBusy} onOk={setOk} />}
    </Dialog>
  );
}
