// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetInterface, NetPending } from '@servix/types';
import { isIPv4, isIPv6 } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useAddRoute } from '../../api/actions/use-add-route';
import { t } from '@/lib/i18n';

/** Add a route now, and optionally save it in the interface's configuration. */
export function AddRouteDialog({ interfaces, defaultDev, onAdded, onClose }: { interfaces: NetInterface[]; defaultDev: string | null; onAdded: (p: NetPending) => void; onClose: () => void }) {
  const add = useAddRoute();
  const [to, setTo] = useState('');
  const [via, setVia] = useState('');
  const [dev, setDev] = useState(defaultDev ?? interfaces[0]?.name ?? '');
  const [metric, setMetric] = useState('');
  const [persist, setPersist] = useState(true);
  const [error, setError] = useState<string>();
  const destOk = to === 'default' || /^[0-9a-fA-F.:]+\/\d{1,3}$/.test(to);
  const viaOk = !via || isIPv4(via) || isIPv6(via);
  const saveable = isIPv4(via) && to !== 'default' && !to.includes(':');
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      onAdded(await add.mutateAsync({ dev, destination: to, gateway: via || null, metric: metric ? Number(metric) : null, persist: persist && saveable }));
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add Route')}
      width="32rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="add-route" variant="solid" disabled={add.isPending || !destOk || !viaOk || !dev} className="h-[2.3rem] px-[1.2rem]">
            {add.isPending ? t('Adding…') : t('Add Route')}
          </Button>
        </>
      }
    >
      <form id="add-route" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('Destination')} hint={t('Network with prefix, or “default”')}>
          <TextInput data-autofocus value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="10.0.0.0/8" />
        </Field>
        <Field label={t('Gateway')} hint={t('Leave empty for a directly connected network')}>
          <TextInput value={via} onChange={(e) => setVia(e.target.value.trim())} />
        </Field>
        <Field label={t('Interface')}>
          <SelectInput value={dev} onChange={(e) => setDev(e.target.value)}>
            {interfaces.map((i) => (
              <option key={i.name} value={i.name}>
                {i.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Metric (optional)')}>
          <TextInput value={metric} onChange={(e) => setMetric(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <label className={`lg:col-span-2 flex items-center gap-[0.5rem] text-[0.8rem] ${saveable ? 'text-ink' : 'text-muted'}`}>
          <input type="checkbox" checked={persist && saveable} disabled={!saveable} onChange={(e) => setPersist(e.target.checked)} />
          {t('Keep after a restart (save in the interface’s configuration)')}
        </label>
        {error && <p className="lg:col-span-2 text-[0.78rem] text-red">{error}</p>}
      </form>
    </Dialog>
  );
}
