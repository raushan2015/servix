// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmBootDevice, VmDetail } from '@servix/types';
import { ArrowDown, ArrowUp, Power } from 'lucide-react';
import { useState } from 'react';
import { useSetVmBoot } from '../../api/actions/use-set-vm-boot';
import { t } from '@/lib/i18n';

const LABEL: Record<VmBootDevice, string> = {
  get hd() { return t('Disk'); },
  get cdrom() { return t('CD drive'); },
  get network() { return t('Network (PXE)'); },
};
const ALL: VmBootDevice[] = ['hd', 'cdrom', 'network'];

/** What the VM starts from, in order; each change is saved at once and applies at the next start. */
export function VmBootOrder({ vm }: { vm: VmDetail }) {
  const save = useSetVmBoot();
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const { order, menu } = vm.boot;
  const on = vm.state === 'running' || vm.state === 'paused';
  const btn =
    'flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-[0.3rem] border border-line-strong text-ink hover:border-brand/60 disabled:opacity-30';

  async function set(next: VmBootDevice[], nextMenu = menu) {
    setMsg(undefined);
    try {
      await save.mutateAsync({ name: vm.name, order: next, menu: nextMenu });
      setMsg({
        ok: true,
        text: on ? t('Saved — applies after the next full shutdown and start.') : t('Saved.'),
      });
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setMsg({ ok: false, text: e.message });
    }
  }
  const move = (i: number, by: number) => {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    return set(next);
  };

  return (
    <div className="rounded-[0.45rem] border border-line bg-panel-2/60 p-[0.6rem] text-[0.72rem]">
      <p className="mb-[0.35rem] flex flex-nowrap items-center gap-[0.4rem] text-ink">
        <Power className="h-[0.85rem] w-[0.85rem] text-brand-2" />
        <span className="mr-auto">{t('Start order')}</span>
        <label className="flex flex-nowrap items-center gap-[0.35rem] text-ink-2">
          <input
            type="checkbox"
            checked={menu}
            disabled={save.isPending}
            onChange={(e) => void set(order, e.target.checked)}
            className="accent-brand"
          />
          {t('Show a boot menu (3 s)')}
        </label>
      </p>
      <ol className="flex flex-col gap-[0.3rem]">
        {ALL.map((d) => {
          const i = order.indexOf(d);
          const used = i >= 0;
          return (
            <li
              key={d}
              className="flex flex-nowrap items-center gap-[0.5rem]"
              style={{ order: used ? i : 10 }}
            >
              <label className="flex min-w-0 flex-1 flex-nowrap items-center gap-[0.45rem]">
                <input
                  type="checkbox"
                  checked={used}
                  // The VM has to start from something.
                  disabled={save.isPending || (used && order.length === 1)}
                  onChange={() => void set(used ? order.filter((x) => x !== d) : [...order, d])}
                  className="accent-brand"
                />
                <span className={used ? 'text-white' : 'text-ink-2'}>
                  {used ? `${i + 1}. ` : ''}
                  {LABEL[d]}
                </span>
              </label>
              <button
                type="button"
                aria-label={t('Start from {v1} earlier', { v1: LABEL[d] })}
                disabled={!used || i === 0 || save.isPending}
                onClick={() => void move(i, -1)}
                className={btn}
              >
                <ArrowUp className="h-[0.75rem] w-[0.75rem]" />
              </button>
              <button
                type="button"
                aria-label={t('Start from {v1} later', { v1: LABEL[d] })}
                disabled={!used || i === order.length - 1 || save.isPending}
                onClick={() => void move(i, 1)}
                className={btn}
              >
                <ArrowDown className="h-[0.75rem] w-[0.75rem]" />
              </button>
            </li>
          );
        })}
      </ol>
      {msg && (
        <p className={`mt-[0.4rem] ${msg.ok ? 'text-green' : 'text-red'}`} role="status">
          {msg.text}
        </p>
      )}
    </div>
  );
}
