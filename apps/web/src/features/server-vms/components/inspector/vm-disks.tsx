// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmDetail, VmIso } from '@servix/types';
import { Disc3, HardDrive, Plus } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { useAddVmDisk } from '../../api/actions/use-add-vm-disk';
import { useRemoveVmDisk } from '../../api/actions/use-remove-vm-disk';
import { useResizeVmDisk } from '../../api/actions/use-resize-vm-disk';
import { useSetVmMedia } from '../../api/actions/use-set-vm-media';
import { t } from '@/lib/i18n';

type Disk = VmDetail['disks'][number];
type Ask = { kind: 'add' } | { kind: 'resize'; disk: Disk } | { kind: 'remove'; disk: Disk } | null;

const gb = (bytes: number | null) =>
  bytes == null ? '' : `${Number((bytes / 1024 ** 3).toFixed(bytes % 1024 ** 3 ? 1 : 0))} GB`;
const NEXT_START = 'after the next full shutdown and start of the VM';
const wholeGb = (v: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error('Enter a whole number of GB');
  return n;
};

/** Disks (add, grow, remove) and the CD drive (insert an ISO, eject) of a VM. */
export function VmDisks({ vm, isos }: { vm: VmDetail; isos: VmIso[] }) {
  const add = useAddVmDisk();
  const resize = useResizeVmDisk();
  const remove = useRemoveVmDisk();
  const media = useSetVmMedia();
  const [ask, setAsk] = useState<Ask>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const close = () => setAsk(null);
  const btn =
    'h-[1.5rem] rounded-[0.3rem] border border-line-strong px-[0.5rem] text-[0.68rem] text-ink hover:border-brand/60 disabled:opacity-40';

  async function setIso(path: string) {
    setMsg(undefined);
    try {
      const r = await media.mutateAsync({ name: vm.name, isoPath: path || null });
      setMsg({
        ok: true,
        text: r.live
          ? path
            ? t('ISO inserted.')
            : t('CD drive emptied.')
          : t('Saved — the CD drive changes {NEXT_START}.', { NEXT_START }),
      });
    } catch (e) {
      if (e instanceof Error) setMsg({ ok: false, text: e.message });
    }
  }

  return (
    <div className="rounded-[0.45rem] border border-line bg-panel-2/60 p-[0.6rem] text-[0.72rem]">
      <p className="mb-[0.35rem] flex flex-nowrap items-center gap-[0.4rem] text-ink">
        <HardDrive className="h-[0.85rem] w-[0.85rem] text-brand-2" />
        <span className="mr-auto">{t('Disks')}</span>
        <button
          type="button"
          onClick={() => setAsk({ kind: 'add' })}
          className={`${btn} flex items-center gap-[0.25rem]`}
        >
          <Plus className="h-[0.7rem] w-[0.7rem]" /> {t('Add disk')}
        </button>
      </p>
      <ul className="space-y-[0.3rem]">
        {vm.disks.map((d) => (
          <li key={d.target} className="flex items-center gap-x-[0.5rem] gap-y-[0.2rem] text-ink-2">
            <span className="w-[2.2rem] shrink-0 text-white">{d.target}</span>
            <span className="min-w-0 flex-1 basis-[6rem] truncate" title={d.source}>
              {d.source.split('/').pop()}
              {d.pending && (
                <span className="ml-[0.4rem] text-amber">
                  {d.pending === 'add' ? t('added at the next start') : t('removed at the next start')}
                </span>
              )}
            </span>
            <span className="shrink-0 text-ink">{gb(d.capacity)}</span>
            <button
              type="button"
              disabled={d.pending === 'remove'}
              onClick={() => setAsk({ kind: 'resize', disk: d })}
              className={btn}
            >
              {t('Resize')}
            </button>
            <button
              type="button"
              disabled={d.pending === 'remove'}
              onClick={() => setAsk({ kind: 'remove', disk: d })}
              className={`${btn} text-red`}
            >
              {t('Remove')}
            </button>
          </li>
        ))}
        {!vm.disks.length && <li className="text-ink-2">{t('No disks.')}</li>}
      </ul>
      <label className="mt-[0.55rem] flex items-center gap-[0.4rem] border-t border-line pt-[0.5rem] text-ink">
        <Disc3 className="h-[0.85rem] w-[0.85rem] shrink-0 text-brand-2" />
        <span className="shrink-0">{t('CD drive')}</span>
        <select
          aria-label={t('ISO in the CD drive')}
          value={vm.cdrom?.source ?? ''}
          disabled={media.isPending}
          onChange={(e) => void setIso(e.target.value)}
          className="h-[1.7rem] min-w-0 flex-1 basis-[8rem] rounded-[0.3rem] border border-line-strong bg-field px-[0.4rem] text-[0.72rem] text-ink outline-none"
        >
          <option value="">{vm.cdrom ? t('Empty') : t('No CD drive (pick an ISO to add one)')}</option>
          {/* An ISO in the drive that is in no storage pool (any more) still has to be shown. */}
          {vm.cdrom?.source && !isos.some((i) => i.path === vm.cdrom!.source) && (
            <option value={vm.cdrom.source}>{vm.cdrom.source.split('/').pop()}</option>
          )}
          {isos.map((i) => (
            <option key={i.path} value={i.path}>
              {i.name}
            </option>
          ))}
        </select>
      </label>
      {msg && (
        <p className={`mt-[0.4rem] ${msg.ok ? 'text-green' : 'text-red'}`} role="status">
          {msg.text}
        </p>
      )}

      {ask?.kind === 'add' && (
        <SimpleInputDialog
          title={t('Add a disk to {name}', { name: vm.name })}
          subtitle={t("A new empty disk is created next to the VM's first disk. Partition and format it inside the VM.")}
          label={t('Size (GB)')}
          placeholder="20"
          initial="20"
          submit={t('Add disk')}
          pending={t('Creating…')}
          onSubmit={async (v) => {
            const r = await add.mutateAsync({ name: vm.name, sizeGb: wholeGb(v) });
            setMsg({
              ok: true,
              text: r.live
                ? t('Disk {target} added.', { target: r.target })
                : t('Disk {target} created — the VM gets it {NEXT_START}.', { target: r.target, NEXT_START }),
            });
          }}
          onClose={close}
        />
      )}
      {ask?.kind === 'resize' && (
        <SimpleInputDialog
          title={t('Resize {target} of {name}', { target: ask.disk.target, name: vm.name })}
          subtitle={t('Now {v1}. Disks can only grow. Afterwards, grow the partition and file system inside the VM.', { v1: gb(ask.disk.capacity) || 'unknown' })}
          label={t('New size (GB)')}
          placeholder="40"
          initial={ask.disk.capacity ? String(Math.ceil(ask.disk.capacity / 1024 ** 3) + 10) : ''}
          submit={t('Resize')}
          pending={t('Resizing…')}
          onSubmit={async (v) => {
            await resize.mutateAsync({
              name: vm.name,
              target: ask.disk.target,
              sizeGb: wholeGb(v),
            });
            setMsg({ ok: true, text: t('Disk {target} is now {v2} GB.', { target: ask.disk.target, v2: wholeGb(v) }) });
          }}
          onClose={close}
        />
      )}
      {ask?.kind === 'remove' && (
        <ConfirmDialog
          title={t('Remove {target} from {name}?', { target: ask.disk.target, name: vm.name })}
          body={t('The disk {source} is detached from the VM. Its file stays in the storage location unless you tick the box.', { source: ask.disk.source })}
          confirm={t('Remove disk')}
          option="Also delete the disk file (all data on it is lost)"
          onConfirm={async (deleteFile) => {
            const r = await remove.mutateAsync({
              name: vm.name,
              target: ask.disk.target,
              deleteFile,
            });
            setMsg({
              ok: true,
              text: r.live
                ? t('Disk {target} removed{v2}.', { target: ask.disk.target, v2: r.deleted ? ' and its file deleted' : '' })
                : t('The running VM did not release {target}: it leaves the VM {NEXT_START}{v3}.', { target: ask.disk.target, NEXT_START, v3: deleteFile ? ', and its file was kept — delete it then' : '' }),
            });
          }}
          onClose={close}
        />
      )}
    </div>
  );
}
