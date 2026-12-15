// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootloaderConfig } from '@servix/types';
import { Check, Pencil, RefreshCw, RotateCcw, Settings } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { ConfigCode } from './config-code';
import { t as tr } from '@/lib/i18n';

const NAMES: Record<BootloaderConfig['bootloader'], string> = { grub: 'GRUB', 'systemd-boot': 'systemd-boot', get syslinux() { return tr('Syslinux'); }, get unknown() { return tr('Bootloader'); } };

/** Bootloader file, default entry and timeout, with Save / Reset to Default / Update GRUB. */
export function BootloaderCard({
  cfg,
  busy,
  canManage,
  onEdit,
  onSave,
  onReset,
  onUpdate,
}: {
  cfg?: BootloaderConfig;
  busy: 'save' | 'reset' | 'update' | null;
  canManage: boolean;
  onEdit: () => void;
  onSave: (v: { defaultId?: string; timeout?: number }) => void;
  onReset: () => void;
  onUpdate: () => void;
}) {
  // Edits belong to the values they started from; new values from the server replace them.
  const base = `${cfg?.defaultId ?? ''}|${cfg?.timeout ?? ''}`;
  const [edit, setEdit] = useState({ base, def: cfg?.defaultId ?? '', timeout: cfg?.timeout != null ? String(cfg.timeout) : '' });
  const cur = edit.base === base ? edit : { base, def: cfg?.defaultId ?? '', timeout: cfg?.timeout != null ? String(cfg.timeout) : '' };
  const { def, timeout } = cur;
  const setDef = (v: string) => setEdit({ ...cur, def: v });
  const setTimeout_ = (v: string) => setEdit({ ...cur, timeout: v });
  const name = NAMES[cfg?.bootloader ?? 'unknown'];
  const t = Number(timeout);
  const timeoutOk = timeout === '' || (Number.isInteger(t) && t >= 0 && t <= 600);
  const changed = (def && def !== (cfg?.defaultId ?? '')) || (timeout !== '' && t !== cfg?.timeout);
  const unknown = !cfg || cfg.bootloader === 'unknown';

  return (
    <Panel
      icon={Settings}
      title={tr('{name} Configuration', { name })}
      subtitle={cfg?.configPath ? tr('Manage {name} bootloader configuration and default boot options ({configPath}).', { name, configPath: cfg.configPath }) : tr('Manage {name} bootloader configuration and default boot options.', { name })}
      className="[grid-area:grub]"
      actions={
        <Btn variant="primary" size="md" disabled={!cfg?.editable || !canManage} onClick={onEdit} icon={<Pencil className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('Edit Configuration')}
        </Btn>
      }
    >
      <div className="mx-[0.6rem] mt-[0.5rem] flex min-h-0 flex-1 flex-col">
        <ConfigCode text={cfg?.content ?? ''} empty={unknown ? tr('No supported bootloader (GRUB, systemd-boot or syslinux) was found on this server.') : tr('Reading configuration…')} />
      </div>
      <div className="mx-[0.6rem] mt-[0.55rem] grid shrink-0 grid-cols-[6.8rem_minmax(0,1fr)_auto_5.3rem] max-lg:grid-cols-[auto_minmax(0,1fr)] max-lg:gap-y-[0.5rem] items-center gap-x-[0.6rem] text-[0.76rem] text-ink">
        <label htmlFor="boot-default">{tr('Default Boot Entry')}</label>
        <select id="boot-default" value={def} disabled={unknown} onChange={(e) => setDef(e.target.value)} className="h-[2rem] min-w-0 rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white">
          {!def && <option value="">—</option>}
          {cfg?.entries.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title.split(' › ').pop()}
              {e.kernel && !e.title.includes(e.kernel) ? ` (${e.kernel})` : ''}
            </option>
          ))}
        </select>
        <label htmlFor="boot-timeout" className="lg:pl-[0.5rem]">
          {name === 'Bootloader' ? tr('Menu') : name} {tr('Timeout (seconds)')}
        </label>
        <input id="boot-timeout" inputMode="numeric" value={timeout} disabled={unknown} onChange={(e) => setTimeout_(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-invalid={!timeoutOk} className="h-[2rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white" />
      </div>
      <div className="mx-[0.6rem] mt-[0.5rem] mb-[0.55rem] flex shrink-0 justify-end gap-[0.6rem] lg:pl-[10.5rem]">
        <Btn variant="primary" size="md" className="flex-1" disabled={!changed || !timeoutOk || !canManage || busy != null} onClick={() => onSave({ defaultId: def && def !== cfg?.defaultId ? def : undefined, timeout: timeout !== '' && t !== cfg?.timeout ? t : undefined })} icon={<Check className="h-[1rem] w-[1rem]" />}>
          {busy === 'save' ? tr('Saving…') : tr('Save Changes')}
        </Btn>
        <Btn size="md" className="flex-1" disabled={!cfg?.hasBackup || !canManage || busy != null} title={cfg?.hasBackup ? tr('Restore the file as it was before Servix changed it') : tr('Servix has not changed this file')} onClick={onReset} icon={<RotateCcw className="h-[0.95rem] w-[0.95rem]" />}>
          {busy === 'reset' ? tr('Resetting…') : tr('Reset to Default')}
        </Btn>
        <Btn size="md" className="flex-1" disabled={!cfg?.updateCommand || !canManage || busy != null} title={cfg?.updateCommand ?? tr('{name} needs no regeneration', { name })} onClick={onUpdate} icon={<RefreshCw className={`h-[0.95rem] w-[0.95rem] ${busy === 'update' ? 'animate-spin' : ''}`} />}>
          {busy === 'update' ? tr('Updating…') : tr('Update {v1}', { v1: name === 'GRUB' ? 'GRUB' : 'Menu' })}
        </Btn>
      </div>
    </Panel>
  );
}
