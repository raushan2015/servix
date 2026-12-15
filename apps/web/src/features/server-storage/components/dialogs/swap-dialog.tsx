// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { Badge } from '@/features/server/settings/components/status-dot';
import { useAddSwapFile } from '../../api/actions/use-add-swap-file';
import { useRemoveSwap } from '../../api/actions/use-remove-swap';
import { useSetSwappiness } from '../../api/actions/use-set-swappiness';
import { useSwapOverview } from '../../api/queries';
import { bytes } from '../../storage-format';
import { t } from '@/lib/i18n';

const GB = 1024 ** 3;
const KIND = { file: 'Swap file', partition: 'Swap partition', zram: 'Compressed memory (zram)' } as const;
const FIELD = 'h-[1.9rem] rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';

/** Swap: the areas the server swaps to, adding a swap file, removing one, and how readily it swaps. */
export function SwapDialog({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const swap = useSwapOverview(true);
  const add = useAddSwapFile();
  const remove = useRemoveSwap();
  const setSwappiness = useSetSwappiness();
  const [gb, setGb] = useState('');
  const [value, setValue] = useState<string | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const d = swap.data;
  const size = Math.round(Number(gb) * GB);
  const sizeOk = Number.isFinite(size) && size >= 64 * 1024 * 1024 && !!d && size + GB <= d.freeBytes;
  const pct = d && d.totalBytes ? Math.round((d.usedBytes / d.totalBytes) * 100) : 0;
  const next = value === null ? null : Number(value);
  const fail = (fallback: string) => (e: Error) => {
    if (e.message !== 'Cancelled') setError(e.message || fallback);
  };
  const start = () => {
    setError(undefined);
    setNotice(undefined);
  };

  if (task) return <HostTaskDialog title={task.title} taskId={task.id} onDone={() => void swap.refetch()} onClose={() => setTask(null)} />;
  return (
    <Dialog
      title={t('Swap')}
      subtitle={t('Disk space the server uses when memory runs short. Too little of it and programs are stopped when memory is full.')}
      width="44rem"
      onClose={onClose}
      footer={
        <div className="flex w-full justify-end">
          <Btn onClick={onClose}>{t('Close')}</Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-[0.8rem] text-[0.8rem]">
        {swap.isLoading && <p className="text-ink-2">{t("Reading the server's swap…")}</p>}
        {swap.error && <p className="text-red">{(swap.error as Error).message}</p>}
        {d && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.6rem]">
              {[
                ['Swap in use', d.totalBytes ? `${bytes(d.usedBytes)} of ${bytes(d.totalBytes)} (${pct}%)` : 'No swap'],
                ['Memory', `${bytes(d.memoryAvailableBytes)} of ${bytes(d.memoryBytes)} available`],
                ['Free on the system drive', bytes(d.freeBytes)],
              ].map(([label, text]) => (
                <div key={label} className="rounded-[0.4rem] border border-line bg-ink/10 px-[0.7rem] py-[0.5rem]">
                  <p className="text-[0.7rem] text-ink-2">{label}</p>
                  <p className="mt-[0.15rem] truncate font-medium text-white">{text}</p>
                </div>
              ))}
            </div>
            {pct >= 80 && <p className="text-[0.76rem] text-amber">{t('The swap is nearly full. Add a swap file below, or the server will start stopping programs when memory runs out.')}</p>}

            <div className="rounded-[0.4rem] border border-line">
              {d.areas.length === 0 && <p className="p-[0.8rem] text-center text-ink-2">{t('This server has no swap.')}</p>}
              {d.areas.map((a) => (
                <div key={a.path} className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.45rem] last:border-0">
                  <span className="min-w-0 flex-1 truncate font-mono text-white">{a.path}</span>
                  <span className="w-[10.5rem] text-[0.74rem] text-ink-2">{KIND[a.kind]}</span>
                  <span className="w-[9rem] text-[0.74rem] text-ink-2">
                    {t('{v1} of {v2}', { v1: bytes(a.usedBytes), v2: bytes(a.sizeBytes) })}
                  </span>
                  {a.persistent ? <Badge tone="gray">{t('At every start')}</Badge> : <Badge tone="amber">{t('Until restart')}</Badge>}
                  <Btn
                    size="xs"
                    variant="danger"
                    disabled={!canManage || a.kind === 'zram' || remove.isPending}
                    title={a.kind === 'zram' ? t('Set up by the system, not by this page') : a.kind === 'file' ? t('What it holds goes back into memory, then the file is deleted') : t('What it holds goes back into memory; the partition itself is untouched')}
                    onClick={() => {
                      start();
                      remove.mutateAsync({ path: a.path }).then(setTask).catch(fail(t('The swap area could not be removed')));
                    }}
                  >
                    {t('Remove')}
                  </Btn>
                </div>
              ))}
            </div>

            <form
              className="flex items-center gap-[0.5rem]"
              onSubmit={(e) => {
                e.preventDefault();
                start();
                add
                  .mutateAsync({ sizeBytes: size })
                  .then((r) => {
                    setNotice(t('A {gb} GB swap file was added at {path} and is in use.', { gb, path: r.path }));
                    setGb('');
                  })
                  .catch(fail(t('The swap file could not be added')));
              }}
            >
              <span className="text-ink-2">{t('Add a swap file of')}</span>
              <input aria-label={t('Swap file size in GB')} value={gb} onChange={(e) => setGb(e.target.value)} placeholder={String(Math.max(1, Math.min(8, Math.round(d.memoryBytes / GB / 4))))} className={`${FIELD} w-[5rem]`} />
              <span className="min-w-0 flex-1 truncate text-ink-2">
                {t('GB at')} <span className="font-mono text-white">{d.suggestedPath}</span>
              </span>
              <Btn type="submit" variant="primary" disabled={!canManage || !sizeOk || add.isPending}>
                {add.isPending ? t('Adding…') : t('Add swap file')}
              </Btn>
            </form>

            <form
              className="flex items-center gap-[0.5rem] border-t border-white/5 pt-[0.7rem]"
              onSubmit={(e) => {
                e.preventDefault();
                start();
                setSwappiness
                  .mutateAsync({ value: next! })
                  .then(() => {
                    setNotice(t('Swappiness is now {next}, also after a restart.', { next }));
                    setValue(null);
                  })
                  .catch(fail(t('The setting could not be changed')));
              }}
            >
              <span className="text-ink-2">{t('Swappiness')}</span>
              <input aria-label={t('Swappiness')} value={value ?? String(d.swappiness)} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} className={`${FIELD} w-[4.5rem]`} />
              <span className="min-w-0 flex-1 text-[0.74rem] text-ink-2">{t('0–200. Lower keeps programs in memory longer; 60 is the usual value, 10 suits a server with plenty of memory.')}</span>
              <Btn type="submit" disabled={!canManage || next === null || !Number.isInteger(next) || next < 0 || next > 200 || next === d.swappiness || setSwappiness.isPending}>
                {t('Save')}
              </Btn>
            </form>
            {notice && <p className="text-[0.76rem] text-green">{notice}</p>}
            {error && <p className="text-[0.76rem] text-red">{error}</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}
