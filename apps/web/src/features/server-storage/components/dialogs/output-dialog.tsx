// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BenchmarkResult, ExecResult } from '@servix/types';
import { Button } from '@servix/ui';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';

/** Result of Check Disk / Benchmark / SMART self-test: headline plus the tool's own output. */
export function OutputDialog({ title, result, bench, onRepair, onClose }: { title: string; result?: ExecResult; bench?: BenchmarkResult; onRepair?: () => void; onClose: () => void }) {
  const ok = bench ? bench.readMBps != null : result?.exitCode === 0;
  const tile = (label: string, v: number | null) => (
    <div className="flex-1 rounded-[0.45rem] border border-line bg-panel-2 px-[0.8rem] py-[0.6rem]">
      <p className="text-[0.76rem] text-ink-2">{label}</p>
      <p className="text-[1.4rem] font-semibold text-white">{v == null ? '—' : t('{v1} MB/s', { v1: v.toLocaleString() })}</p>
    </div>
  );
  return (
    <Dialog
      title={title}
      width="40rem"
      onClose={onClose}
      footer={
        <>
          {onRepair && result && result.exitCode !== 0 && (
            <button type="button" onClick={onRepair} className="h-[2.3rem] rounded-[0.45rem] bg-red px-[1rem] text-[0.85rem] font-medium text-white hover:brightness-110">
              {t('Repair errors…')}
            </button>
          )}
          <Button variant="solid" onClick={onClose} className="h-[2.3rem] px-[1.2rem]">
            {t('Close')}
          </Button>
        </>
      }
    >
      {bench && (
        <div className="mb-[0.9rem] flex gap-[0.7rem]">
          {tile(t('Sequential read (1 GiB)'), bench.readMBps)}
          {tile(t('Sequential write (256 MiB)'), bench.writeMBps)}
        </div>
      )}
      {bench && !bench.writeTarget && <p className="mb-[0.7rem] text-[0.8rem] text-ink-2">{t('Write speed needs a mounted filesystem on the drive with at least 1 GB free.')}</p>}
      {!bench && result && (
        <p className={`mb-[0.7rem] text-[0.86rem] font-medium ${ok ? 'text-green' : 'text-amber'}`}>{ok ? t('Finished without errors.') : t('Finished with exit code {v1} — see the output below.', { v1: result.exitCode ?? '—' })}</p>
      )}
      <pre className="scrollbar-thin max-h-[22rem] overflow-auto rounded-[0.45rem] border border-line bg-[#050d18] p-[0.8rem] font-mono text-[0.74rem] leading-[1.15rem] whitespace-pre-wrap text-ink">{(bench?.output ?? result?.output ?? '').trim() || '(no output)'}</pre>
    </Dialog>
  );
}
