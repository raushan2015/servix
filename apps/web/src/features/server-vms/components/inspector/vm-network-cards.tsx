// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmDetail } from '@servix/types';
import { Network, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Field, SelectInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { useAddVmNic } from '../../api/actions/use-add-vm-nic';
import { useRemoveVmNic } from '../../api/actions/use-remove-vm-nic';
import { useUpdateVmNic } from '../../api/actions/use-update-vm-nic';
import { useVmNicSources } from '../../api/queries';
import { t, tk } from '@/lib/i18n';

type Nic = VmDetail['nics'][number];
type Ask = { kind: 'add' } | { kind: 'edit'; nic: Nic } | { kind: 'remove'; nic: Nic } | null;

const MODELS: [string, string][] = [
  ['virtio', tk('virtio (fastest; Linux, and Windows with drivers)')],
  ['e1000e', tk('Intel e1000e (works in Windows without drivers)')],
  ['e1000', tk('Intel e1000 (older systems)')],
  ['rtl8139', tk('Realtek 8139 (very old systems)')],
];
const NEXT_START = 'after the next full shutdown and start of the VM';
const PENDING: Record<NonNullable<Nic['pending']>, string> = {
  add: 'added at the next start',
  remove: 'removed at the next start',
  change: 'changes at the next start',
};

/** Network cards of a VM: add, move to another network, change the type, plug / unplug the cable, remove. */
export function VmNetworkCards({ vm }: { vm: VmDetail }) {
  const sources = useVmNicSources().data ?? [];
  const add = useAddVmNic();
  const update = useUpdateVmNic();
  const remove = useRemoveVmNic();
  const formId = useId();
  const [ask, setAsk] = useState<Ask>(null);
  const [f, setF] = useState({ source: '', model: 'virtio' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const close = () => setAsk(null);
  const btn =
    'h-[1.5rem] rounded-[0.3rem] border border-line-strong px-[0.5rem] text-[0.68rem] text-ink hover:border-brand/60 disabled:opacity-40';
  // A select value carries the kind too: a bridge and a network may share a name.
  const key = (s: { kind: string; name?: string; source?: string }) =>
    `${s.kind}:${s.name ?? s.source}`;
  const pick = (v: string) => ({
    kind: v.slice(0, v.indexOf(':')) as Nic['kind'],
    source: v.slice(v.indexOf(':') + 1),
  });

  function open(next: Ask) {
    setF(
      next?.kind === 'edit'
        ? { source: key(next.nic), model: next.nic.model }
        : { source: sources[0] ? key(sources[0]) : '', model: 'virtio' },
    );
    setAsk(next);
  }

  async function cable(nic: Nic) {
    setMsg(undefined);
    try {
      const r = await update.mutateAsync({ name: vm.name, mac: nic.mac, linkUp: !nic.linkUp });
      setMsg({
        ok: true,
        text: r.live
          ? t('Cable of {mac} {v2}.', { mac: nic.mac, v2: nic.linkUp ? 'unplugged' : 'plugged in' })
          : t('Saved — the cable changes {NEXT_START}.', { NEXT_START }),
      });
    } catch (e) {
      if (e instanceof Error) setMsg({ ok: false, text: e.message });
    }
  }

  const options = (current?: Nic) => (
    <>
      {/* A card on a network that no longer exists still has to show where it is. */}
      {current && !sources.some((s) => key(s) === key(current)) && (
        <option value={key(current)}>{t('{source} (missing)', { source: current.source })}</option>
      )}
      {sources.map((s) => (
        <option key={key(s)} value={key(s)}>
          {s.name}
          {s.note ? ` — ${s.note}` : ''}
        </option>
      ))}
    </>
  );

  return (
    <div className="rounded-[0.45rem] border border-line bg-panel-2/60 p-[0.6rem] text-[0.72rem]">
      <p className="mb-[0.35rem] flex flex-nowrap items-center gap-[0.4rem] text-ink">
        <Network className="h-[0.85rem] w-[0.85rem] text-brand-2" />
        <span className="mr-auto">{t('Network cards')}</span>
        <button
          type="button"
          onClick={() => open({ kind: 'add' })}
          className={`${btn} flex items-center gap-[0.25rem]`}
        >
          <Plus className="h-[0.7rem] w-[0.7rem]" /> {t('Add card')}
        </button>
      </p>
      <ul className="space-y-[0.45rem]">
        {vm.nics.map((n) => (
          <li key={n.mac} className="flex items-center gap-x-[0.5rem] gap-y-[0.2rem] text-ink-2">
            <span className="min-w-0 flex-1 basis-[9rem]">
              <span className="block truncate">
                <span className="text-white">{n.source}</span>
                {n.pending && <span className="ml-[0.4rem] text-amber">{PENDING[n.pending]}</span>}
              </span>
              <span className="block truncate font-mono text-[0.64rem]">
                {n.mac} • {n.model}
              </span>
            </span>
            <span className="flex shrink-0 flex-nowrap gap-[0.4rem]">
              <button
                type="button"
                disabled={n.pending === 'remove' || update.isPending}
                onClick={() => void cable(n)}
                className={`${btn} ${n.linkUp ? '' : 'text-amber'}`}
                title={n.linkUp ? t('The cable is plugged in') : t('The cable is unplugged')}
              >
                {n.linkUp ? t('Unplug') : t('Plug in')}
              </button>
              <button
                type="button"
                disabled={n.pending === 'remove'}
                onClick={() => open({ kind: 'edit', nic: n })}
                className={btn}
              >
                {t('Change')}
              </button>
              <button
                type="button"
                onClick={() => setAsk({ kind: 'remove', nic: n })}
                className={`${btn} text-red`}
              >
                {t('Remove')}
              </button>
            </span>
          </li>
        ))}
        {!vm.nics.length && (
          <li className="text-ink-2">{t('No network card — this VM has no network.')}</li>
        )}
      </ul>
      {msg && (
        <p className={`mt-[0.4rem] ${msg.ok ? 'text-green' : 'text-red'}`} role="status">
          {msg.text}
        </p>
      )}

      {(ask?.kind === 'add' || ask?.kind === 'edit') && (
        <FormDialog
          id={formId}
          title={
            ask.kind === 'add' ? t('Add a network card to {name}', { name: vm.name }) : t('Network card {mac}', { mac: ask.nic.mac })
          }
          subtitle={
            ask.kind === 'add'
              ? t('The VM gets one more network connection with its own address.')
              : t('Another network applies at once; another card type applies after the next full shutdown and start.')
          }
          submit={ask.kind === 'add' ? t('Add card') : t('Save')}
          disabled={!f.source}
          width="30rem"
          onSubmit={async () => {
            const r =
              ask.kind === 'add'
                ? await add.mutateAsync({
                    name: vm.name,
                    ...pick(f.source),
                    model: f.model as 'virtio',
                  })
                : await update.mutateAsync({
                    name: vm.name,
                    mac: ask.nic.mac,
                    ...pick(f.source),
                    model: f.model as 'virtio',
                  });
            setMsg({
              ok: true,
              text: r.live
                ? ask.kind === 'add'
                  ? t('Network card added.')
                  : t('Network card changed.')
                : t('Saved — the VM gets the change {NEXT_START}.', { NEXT_START }),
            });
          }}
          onClose={close}
        >
          <Field
            label={t('Connected to')}
            hint={
              sources.length ? undefined : t('No network yet — create one on the Networks tab first.')
            }
          >
            <SelectInput value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
              {options(ask.kind === 'edit' ? ask.nic : undefined)}
            </SelectInput>
          </Field>
          <Field label={t('Card type')}>
            <SelectInput value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })}>
              {!MODELS.some(([m]) => m === f.model) && <option value={f.model}>{f.model}</option>}
              {MODELS.map(([m, l]) => (
                <option key={m} value={m}>
                  {t(l)}
                </option>
              ))}
            </SelectInput>
          </Field>
        </FormDialog>
      )}
      {ask?.kind === 'remove' && (
        <ConfirmDialog
          title={t('Remove network card {mac}?', { mac: ask.nic.mac })}
          body={t('{name} loses its connection to {source}. Anything reaching the VM over this card stops working.', { name: vm.name, source: ask.nic.source })}
          confirm={t('Remove card')}
          onConfirm={async () => {
            const r = await remove.mutateAsync({ name: vm.name, mac: ask.nic.mac });
            setMsg({
              ok: true,
              text: r.live
                ? t('Network card removed.')
                : t('The running VM did not release the card: it leaves the VM {NEXT_START}.', { NEXT_START }),
            });
          }}
          onClose={close}
        />
      )}
    </div>
  );
}
