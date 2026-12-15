// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmCreateOptions } from '@servix/types';
import { VM_KEYMAPS } from '@servix/validation';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { t } from '@/lib/i18n';
import type { MoreOptions } from './more-options';

/** The VNC screen (driver, port, password, keyboard) and a sound card QEMU makes. */
export function DisplayOptions({
  m,
  set,
  host,
  errors,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  host: VmCreateOptions | undefined;
  errors: Record<string, string>;
}) {
  const spice = m.consoleProtocol === 'spice';
  return (
    <>
      <Field
        label={t('VM console protocol')}
        error={errors.consoleProtocol}
        hint={
          host && !host.spice
            ? t('QEMU on this server has no SPICE support.')
            : t('The console here always uses VNC. SPICE is served as well, for a SPICE program on your computer.')
        }
      >
        <SelectInput
          value={m.consoleProtocol}
          onChange={(e) => set({ consoleProtocol: e.target.value as MoreOptions['consoleProtocol'] })}
        >
          <option value="vnc">VNC</option>
          <option value="spice" disabled={host && !host.spice}>
            SPICE
          </option>
        </SelectInput>
      </Field>
      <Field
        label={t('VM console enable copy/paste')}
        hint={t('Needs the spice-vdagent program inside the VM.')}
      >
        <span className="flex h-[2.35rem] items-center">
          <Toggle
            label={t('VM console enable copy/paste')}
            checked={m.copyPaste}
            onChange={(v) => set({ copyPaste: v })}
          />
        </span>
      </Field>
      <Field label={t('VM console video driver')} error={errors.video}>
        <SelectInput
          value={m.video}
          onChange={(e) => set({ video: e.target.value as MoreOptions['video'] })}
        >
          <option value="">{t('Automatic')}</option>
          <option value="qxl">QXL</option>
          <option value="virtio">Virtio</option>
          <option value="vga">VGA</option>
          <option value="cirrus">Cirrus</option>
          <option value="vmvga">vmvga</option>
        </SelectInput>
      </Field>
      <Field
        label={t('Displays and RAM')}
        error={errors.displays ?? errors.videoMemoryMb}
        hint={t('Several displays: QXL and Virtio. Video memory: QXL only.')}
      >
        <span className="grid grid-cols-2 gap-[0.5rem]">
          <SelectInput
            aria-label={t('Displays')}
            value={m.video === 'qxl' || m.video === 'virtio' ? m.displays : ''}
            disabled={m.video !== 'qxl' && m.video !== 'virtio'}
            onChange={(e) => set({ displays: e.target.value })}
          >
            <option value="">{t('1 display')}</option>
            {[2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {t('{count} displays', { count: n })}
              </option>
            ))}
          </SelectInput>
          <SelectInput
            aria-label={t('Video memory')}
            value={m.video === 'qxl' ? m.videoMemoryMb : ''}
            disabled={m.video !== 'qxl'}
            onChange={(e) => set({ videoMemoryMb: e.target.value })}
          >
            <option value="">{t('Automatic')}</option>
            {[16, 32, 64, 128, 256].map((n) => (
              <option key={n} value={n}>
                {n} MB
              </option>
            ))}
          </SelectInput>
        </span>
      </Field>
      <Field
        label={t('VM console port')}
        error={errors.vncPort}
        hint={
          spice
            ? t('The SPICE port. Empty: a free port is picked at each start. It listens on this server only.')
            : t('Empty: a free port is picked at each start. VNC listens on this server only.')
        }
      >
        <TextInput
          type="number"
          min={5900}
          max={65535}
          value={m.vncPort}
          placeholder={t('Automatic')}
          onChange={(e) => set({ vncPort: e.target.value })}
          invalid={!!errors.vncPort}
        />
      </Field>
      <Field
        label={t('VM console password')}
        error={errors.vncPassword}
        hint={t('Optional, at most 8 characters. The console here asks for it too.')}
      >
        <TextInput
          type="password"
          autoComplete="new-password"
          maxLength={8}
          value={m.vncPassword}
          onChange={(e) => set({ vncPassword: e.target.value })}
          invalid={!!errors.vncPassword}
        />
      </Field>
      <Field label={t('VM console keyboard')} error={errors.keymap}>
        <SelectInput value={m.keymap} onChange={(e) => set({ keymap: e.target.value })}>
          <option value="">{t('No keymap')}</option>
          {VM_KEYMAPS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label={t('Sound card')} error={errors.soundModel} hint={t('A sound card QEMU makes: heard in a SPICE program on your computer.')}>
        <SelectInput value={m.soundModel} onChange={(e) => set({ soundModel: e.target.value as MoreOptions['soundModel'] })}>
          <option value="">{t('None')}</option>
          <option value="ich9">{t('Intel HDA (ich9)')}</option>
          <option value="ich6">{t('Intel HDA (ich6)')}</option>
          <option value="ac97">{t('AC97 (older systems)')}</option>
        </SelectInput>
      </Field>
    </>
  );
}
