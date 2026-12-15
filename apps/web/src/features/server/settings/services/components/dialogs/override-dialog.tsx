// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/form/form-dialog';
import { useSaveServiceOverride } from '../../api/actions/use-save-service-override';
import { useServiceDetail, useServiceOverride } from '../../api/queries';
import { t } from '@/lib/i18n';

const EXAMPLE = '[Service]\n# Examples:\n# Environment=LOG_LEVEL=debug\n# LimitNOFILE=65536\n# Restart=always\n';

/** Edit a service's drop-in override (like `systemctl edit`); empty removes it. */
export function OverrideDialog({ name, onDone, onClose }: { name: string; onDone: (msg: string) => void; onClose: () => void }) {
  const cur = useServiceOverride(name);
  const unitText = useServiceDetail(name).data?.unitText ?? 'Loading…';
  const save = useSaveServiceOverride();
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (cur.data ? cur.data.text || EXAMPLE : '');
  const onlyComments = !value.split('\n').some((l) => l.trim() && !l.trim().startsWith('#') && l.trim() !== '[Service]');
  return (
    <FormDialog
      id="service-override"
      title={t('Override for {name}', { name })}
      subtitle={cur.data?.path ?? t('Loading…')}
      submit={onlyComments && cur.data?.text ? t('Remove Override') : t('Save & Reload')}
      width="52rem"
      disabled={!cur.data || save.isPending}
      onSubmit={() => save.mutateAsync({ name, text: onlyComments ? '' : value }).then(() => onDone(onlyComments ? `Removed the ${name} override. Restart ${name} to apply.` : `Saved the ${name} override. Restart ${name} to apply it.`))}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-[0.7rem]">
        <label className="block">
          <span className="mb-[0.3rem] block text-[0.78rem] text-ink-2">{t('Override (settings here win over the unit file)')}</span>
          <textarea aria-label={t('Override')} value={value} onChange={(e) => setText(e.target.value)} spellCheck={false} className="h-[20rem] w-full rounded-[0.4rem] border border-line-strong bg-[#040f22] p-[0.5rem] font-mono text-[0.72rem] leading-[1.05rem] text-white outline-none focus:border-brand" />
        </label>
        <div>
          <span className="mb-[0.3rem] block text-[0.78rem] text-ink-2">{t('Current unit (read-only)')}</span>
          <pre className="h-[20rem] overflow-auto rounded-[0.4rem] border border-line bg-[#040f22] p-[0.5rem] font-mono text-[0.66rem] leading-[0.98rem] text-ink">{unitText}</pre>
        </div>
      </div>
      <p className="text-[0.74rem] text-ink-2">{t('To replace a list setting such as ExecStart, first clear it with an empty line (ExecStart=) and then give the new value.')}</p>
    </FormDialog>
  );
}
