// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StorageDriveDetail } from '@servix/types';
import { Button } from '@servix/ui';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { useSmartSelfTest } from '../../api/actions/use-smart-self-test';
import { t } from '@/lib/i18n';

/** Every SMART attribute of a drive, plus short/long self-tests. */
export function SmartDialog({ drive, onClose }: { drive: StorageDriveDetail; onClose: () => void }) {
  const test = useSmartSelfTest();
  const [msg, setMsg] = useState<string>();
  const s = drive.smart;
  const run = async (kind: 'short' | 'long') => {
    setMsg(undefined);
    try {
      const r = await test.mutateAsync({ disk: drive.path, kind });
      setMsg(r.exitCode === 0 ? `The ${kind} self-test started — results appear here once the drive finishes (${kind === 'short' ? 'about 2 minutes' : 'up to a few hours'}).` : r.output.split('\n').filter(Boolean).slice(-2).join(' '));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    }
  };
  const th = 'px-[0.5rem] py-[0.35rem] text-left text-[0.74rem] font-normal text-ink-2';
  return (
    <Dialog
      title={t('SMART — {path}', { path: drive.path })}
      subtitle={[s.firmware && `Firmware ${s.firmware}`, s.formFactor, s.rotationRpm === 0 ? 'Solid state' : s.rotationRpm ? `${s.rotationRpm} rpm` : null].filter(Boolean).join(' · ')}
      width="44rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={() => void run('short')} disabled={test.isPending} className="h-[2.3rem] px-[1rem]">
            {t('Run short self-test')}
          </Button>
          <Button onClick={() => void run('long')} disabled={test.isPending} className="h-[2.3rem] px-[1rem]">
            {t('Run long self-test')}
          </Button>
          <Button variant="solid" onClick={onClose} className="h-[2.3rem] px-[1.2rem]">
            {t('Close')}
          </Button>
        </>
      }
    >
      {msg && <p className="mb-[0.7rem] text-[0.82rem] text-link">{msg}</p>}
      {s.attributes.length ? (
        <table className="w-full text-[0.8rem]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>{t('ID')}</th>
              <th className={th}>{t('Attribute')}</th>
              <th className={th}>{t('Value')}</th>
              <th className={th}>{t('Worst')}</th>
              <th className={th}>{t('Threshold')}</th>
              <th className={th}>{t('Raw')}</th>
            </tr>
          </thead>
          <tbody>
            {s.attributes.map((a) => {
              const failing = a.threshold != null && a.value != null && a.threshold > 0 && a.value <= a.threshold;
              return (
                <tr key={a.id} className="border-b border-line/50">
                  <td className="px-[0.5rem] py-[0.3rem] text-ink-2">{a.id}</td>
                  <td className={`px-[0.5rem] ${failing ? 'text-red' : 'text-white'}`}>{a.name}</td>
                  <td className="px-[0.5rem] text-ink">{a.value ?? '—'}</td>
                  <td className="px-[0.5rem] text-ink">{a.worst ?? '—'}</td>
                  <td className="px-[0.5rem] text-ink">{a.threshold ?? '—'}</td>
                  <td className="px-[0.5rem] font-mono text-[0.74rem] text-ink">{a.raw}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="text-[0.84rem] text-ink-2">{t('This drive reports health through the NVMe log only — see the SMART card.')}</p>
      )}
    </Dialog>
  );
}
