// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { RaidCandidate, ZfsDevice, ZfsPool } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { StatusDot, type Tone } from '@/features/server/settings/components/status-dot';
import { useAddZfsDrive } from '../api/actions/use-add-zfs-drive';
import { useRemoveZfsDrive } from '../api/actions/use-remove-zfs-drive';
import { useSetZfsDriveOnline } from '../api/actions/use-set-zfs-drive-online';
import { SELECT, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

const STATE: Record<string, { tone: Tone; label: string }> = {
  ONLINE: { tone: 'green', get label() { return t('Online'); } },
  AVAIL: { tone: 'blue', get label() { return t('Spare, ready'); } },
  INUSE: { tone: 'blue', get label() { return t('Spare, in use'); } },
  DEGRADED: { tone: 'amber', get label() { return t('Degraded'); } },
  OFFLINE: { tone: 'gray', get label() { return t('Switched off'); } },
  REMOVED: { tone: 'red', get label() { return t('Removed'); } },
  UNAVAIL: { tone: 'red', get label() { return t('Missing'); } },
  FAULTED: { tone: 'red', get label() { return t('Failed'); } },
};
const group = (d: ZfsDevice) => (d.role !== 'data' ? d.role[0]!.toUpperCase() + d.role.slice(1) : d.group === 'stripe' ? 'On its own' : d.group.replace(/^raidz/, 'RAID-Z').replace(/^mirror/, 'Mirror').replace('-', ' #'));
type How = 'spare' | 'stripe' | `mirror:${string}` | `replace:${string}`;

/** The drives of a pool, and the ways a free drive can join it. */
export function ZfsPoolDrives({ pool: p, candidates }: { pool: ZfsPool; candidates: RaidCandidate[] }) {
  const fb = useFeedback();
  const add = useAddZfsDrive();
  const remove = useRemoveZfsDrive();
  const online = useSetZfsDriveOnline();
  const [toAdd, setToAdd] = useState('');
  const [how, setHow] = useState<How | ''>('');
  const [confirm, setConfirm] = useState<ZfsDevice | null>(null);
  const data = p.devices.filter((d) => d.role === 'data');
  const plain = data.every((d) => d.group === 'stripe');
  const broken = data.filter((d) => d.state !== 'ONLINE');
  const options: { value: How; label: string }[] = [
    ...broken.map((d) => ({ value: `replace:${d.name}` as How, label: t('In place of {name} ({v2})', { name: d.name, v2: (STATE[d.state]?.label ?? d.state).toLowerCase() }) })),
    ...data.filter((d) => !/^raidz|^draid/.test(d.group)).map((d) => ({ value: `mirror:${d.name}` as How, label: t('As a second copy of {name}', { name: d.name }) })),
    ...(plain ? [] : [{ value: 'spare' as How, label: t('As a spare, used when a drive fails') }]),
    ...data.filter((d) => d.state === 'ONLINE').map((d) => ({ value: `replace:${d.name}` as How, label: t('In place of {name}', { name: d.name }) })),
    ...(plain ? [{ value: 'stripe' as How, label: t('As more space (no protection)') }] : []),
  ];

  return (
    <>
      {confirm && (
        <ConfirmDialog
          title={t('Switch {name} off?', { name: confirm.name })}
          body={t('{name} stops using this drive and runs without it until it is switched on again or replaced. Do this before pulling a drive out.', { name: p.name })}
          confirm={t('Switch off')}
          onConfirm={() => online.mutateAsync({ pool: p.name, device: confirm.name, online: false }).then(() => fb.setNotice(t('{name} is switched off in {name2}', { name: confirm.name, name2: p.name })))}
          onClose={() => setConfirm(null)}
        />
      )}
      <table className="w-full text-left text-[0.75rem]">
        <tbody>
          {p.devices.map((d) => {
            const s = STATE[d.state] ?? { tone: 'gray' as Tone, label: d.state };
            const removable = d.role !== 'data' || d.group.startsWith('mirror');
            return (
              <tr key={`${d.role}-${d.name}`} className="border-b border-white/5 last:border-0">
                <td className="w-[13rem] max-lg:max-w-full truncate py-[0.35rem] font-mono text-white" title={d.note ?? d.name}>
                  {d.name}
                </td>
                <td className="w-[8rem] py-[0.35rem] text-ink-2">{group(d)}</td>
                <td className="py-[0.35rem]">
                  <StatusDot tone={s.tone}>{d.errors ? t('{label} · {errors} error{v3}', { label: s.label, errors: d.errors, v3: d.errors === 1 ? '' : 's' }) : s.label}</StatusDot>
                </td>
                <td className="py-[0.35rem] text-right">
                  <span className="inline-flex gap-[0.4rem]">
                    {d.role === 'data' && d.state === 'ONLINE' && !plain && (
                      <Btn size="xs" onClick={() => setConfirm(d)}>
                        {t('Switch off')}
                      </Btn>
                    )}
                    {d.role === 'data' && d.state === 'OFFLINE' && (
                      <Btn size="xs" disabled={online.isPending} onClick={() => online.mutateAsync({ pool: p.name, device: d.name, online: true }).then(() => fb.setNotice(t('{name} is in use again in {name2}', { name: d.name, name2: p.name }))).catch(reportTo(fb.setError, t('The drive could not be switched on')))}>
                        {t('Switch on')}
                      </Btn>
                    )}
                    {removable && (
                      <Btn size="xs" disabled={remove.isPending} onClick={() => remove.mutateAsync({ pool: p.name, device: d.name }).then(() => fb.setNotice(t('{name} was taken out of {name2} and is free', { name: d.name, name2: p.name }))).catch(reportTo(fb.setError, t('The drive could not be removed')))}>
                        {t('Remove')}
                      </Btn>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
        <select aria-label={t('Drive to add to {name}', { name: p.name })} value={toAdd} onChange={(e) => setToAdd(e.target.value)} className={`${SELECT} min-w-0 flex-1`}>
          <option value="">{candidates.length ? t('Choose a free drive…') : t('No free drive to add')}</option>
          {candidates.map((c) => (
            <option key={c.path} value={c.path}>
              {c.path} — {c.description}
            </option>
          ))}
        </select>
        <select aria-label={t('How the drive is used')} value={how} onChange={(e) => setHow(e.target.value as How)} className={`${SELECT} w-[17rem] max-lg:max-w-full`}>
          <option value="">{t('How to use it…')}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Btn
          variant="primary"
          disabled={!toAdd || !how || add.isPending}
          onClick={() => {
            const [as, target] = how.split(/:(.*)/) as ['mirror' | 'replace' | 'spare' | 'stripe', string | undefined];
            add
              .mutateAsync({ pool: p.name, device: toAdd, as, ...(target && { target }) })
              .then(() => {
                fb.setNotice(as === 'spare' ? t('{toAdd} is now a spare of {name}', { toAdd, name: p.name }) : as === 'stripe' ? t('{toAdd} was added to {name}', { toAdd, name: p.name }) : t('{toAdd} was added to {name}; the copy has started', { toAdd, name: p.name }));
                setToAdd('');
                setHow('');
              })
              .catch(reportTo(fb.setError, t('The drive could not be added')));
          }}
        >
          {add.isPending ? t('Adding…') : t('Add (erases it)')}
        </Btn>
      </div>
    </>
  );
}
