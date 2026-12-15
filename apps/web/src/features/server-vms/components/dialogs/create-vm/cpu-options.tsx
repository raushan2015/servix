// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { t } from '@/lib/i18n';
import type { MoreOptions } from './more-options';

/** CPU mode, pinned cores and the memory ceiling. */
export function CpuOptions({
  m,
  set,
  cores,
  memoryMb,
  vcpus,
  errors,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  /** Processor threads of the server, one list per core. */
  cores: number[][];
  memoryMb: string;
  /** The vCPUs the VM gets (the pinned cores, else the vCPUs field). */
  vcpus: number;
  errors: Record<string, string>;
}) {
  const product = (Number(m.sockets) || 0) * (Number(m.cores) || 0) * (Number(m.threads) || 0);
  const pinned = new Set(m.pinnedCpus);
  const toggle = (cpu: number) =>
    set({
      pinnedCpus: pinned.has(cpu)
        ? m.pinnedCpus.filter((c) => c !== cpu)
        : [...m.pinnedCpus, cpu].sort((a, b) => a - b),
    });
  return (
    <>
      <Field
        label={t('CPU mode')}
        error={errors.cpuMode}
        hint={t('Host passthrough gives the VM the processor of this server as it is: the fastest.')}
      >
        <SelectInput
          value={m.cpuMode}
          onChange={(e) => set({ cpuMode: e.target.value as MoreOptions['cpuMode'] })}
        >
          <option value="">{t('Automatic (host passthrough)')}</option>
          <option value="host-passthrough">{t('Host passthrough')}</option>
          <option value="emulated">{t('Emulated (QEMU64)')}</option>
        </SelectInput>
      </Field>
      <Field
        label={t('Migratable')}
        error={errors.migratable}
        hint={t('Off also passes processor features that would tie the VM to this server.')}
      >
        <SelectInput
          value={m.cpuMode === 'emulated' ? '' : m.migratable}
          disabled={m.cpuMode === 'emulated'}
          onChange={(e) => set({ migratable: e.target.value as MoreOptions['migratable'] })}
        >
          <option value="">{t('Automatic')}</option>
          <option value="on">{t('On')}</option>
          <option value="off">{t('Off')}</option>
        </SelectInput>
      </Field>
      <div className="sm:col-span-2">
        <div className="mb-[0.35rem] flex flex-wrap items-center justify-between gap-[0.6rem]">
          <span className="text-[0.8rem] text-ink-2">{t('Pinned cores')}</span>
          {m.pinnedCpus.length > 0 && (
            <button
              type="button"
              onClick={() => set({ pinnedCpus: [] })}
              className="text-[0.74rem] text-brand-2 hover:underline"
            >
              {t('Deselect all')}
            </button>
          )}
        </div>
        {cores.length ? (
          <div className="grid grid-cols-2 gap-[0.5rem] sm:grid-cols-4">
            {cores.map((threads) => (
              <div
                key={threads.join('-')}
                className="rounded-[0.4rem] border border-line-strong bg-field px-[0.5rem] py-[0.3rem]"
              >
                {threads.map((cpu) => (
                  <button
                    key={cpu}
                    type="button"
                    role="checkbox"
                    aria-checked={pinned.has(cpu)}
                    onClick={() => toggle(cpu)}
                    className="flex w-full flex-nowrap items-center justify-between gap-[0.5rem] py-[0.2rem] text-[0.78rem] text-ink hover:text-white"
                  >
                    <span>{t('cpu {n}', { n: cpu })}</span>
                    <span
                      className={`h-[0.7rem] w-[0.7rem] rounded-full border ${pinned.has(cpu) ? 'border-brand bg-brand' : 'border-line-strong bg-transparent'}`}
                    />
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[0.76rem] text-muted">{t('The processors of this server could not be read.')}</p>
        )}
        <span
          className={`mt-[0.3rem] block text-[0.72rem] ${errors.pinnedCpus ? 'text-red' : 'text-muted'}`}
        >
          {errors.pinnedCpus ??
            (m.pinnedCpus.length
              ? t('The VM gets {count} vCPUs, each tied to one of the chosen processors.', {
                  count: m.pinnedCpus.length,
                })
              : t('None chosen: the VM runs on whichever processors are free.'))}
        </span>
      </div>
      <div className="sm:col-span-2">
        <span className="mb-[0.35rem] flex flex-nowrap items-center justify-between gap-[0.6rem] text-[0.8rem] text-ink-2">
          {t('CPU topology')}
          <Toggle
            label={t('CPU topology')}
            checked={m.topology}
            onChange={(v) =>
              // Two threads per core when the pinned cores come in pairs (hyper-threading).
              set(v ? { topology: true, sockets: '1', threads: vcpus % 2 === 0 && cores.some((c) => c.length > 1) ? '2' : '1', cores: String(vcpus % 2 === 0 && cores.some((c) => c.length > 1) ? vcpus / 2 : vcpus) } : { topology: false })
            }
          />
        </span>
        {m.topology && (
          <div className="grid grid-cols-3 gap-x-[0.8rem] sm:gap-x-[1rem]">
            {(
              [
                ['sockets', t('Sockets')],
                ['cores', t('Cores')],
                ['threads', t('Threads per core')],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block">
                <span className="mb-[0.25rem] block text-[0.74rem] text-ink">{label}</span>
                <TextInput type="number" min={1} max={key === 'threads' ? 2 : 128} value={m[key]} onChange={(e) => set({ [key]: e.target.value })} invalid={!!errors.topology} />
              </label>
            ))}
          </div>
        )}
        <span className={`mt-[0.3rem] block text-[0.72rem] ${errors.topology || (m.topology && product !== vcpus) ? 'text-red' : 'text-muted'}`}>
          {errors.topology ??
            (m.topology
              ? product !== vcpus
                ? t('Sockets × cores × threads must be {n}, the number of vCPUs.', { n: vcpus })
                : t('How the system inside sees its {n} vCPUs. Two threads per core fit pinned cores that are hyper-thread pairs.', { n: vcpus })
              : t('Off: one socket with a core for each vCPU. Some systems (Windows 10 Home: two sockets at most) and games care.'))}
        </span>
      </div>
      <Field
        label={t('Max memory (MB)')}
        error={errors.maxMemoryMb}
        hint={t('How far the memory can be raised while the VM runs. Empty: the same as Memory.')}
      >
        <TextInput
          type="number"
          min={256}
          step={256}
          value={m.maxMemoryMb}
          placeholder={memoryMb}
          onChange={(e) => set({ maxMemoryMb: e.target.value })}
          invalid={!!errors.maxMemoryMb}
        />
      </Field>
    </>
  );
}
