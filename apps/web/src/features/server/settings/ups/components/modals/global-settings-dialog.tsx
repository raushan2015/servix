// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import { useState } from 'react';
import type { UpsGlobalSettings } from '@servix/types';
import { upsGlobalSettingsSchema } from '@servix/validation';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';
export function GlobalSettingsDialog({
  settings,
  onSave,
  onClose,
}: {
  settings: UpsGlobalSettings;
  onSave: (v: UpsGlobalSettings) => Promise<unknown>;
  onClose: () => void;
}) {
  const [form, setForm] = useState(settings);
  return (
    <FormDialog
      id="global-ups-settings"
      title={t('UPS Global Settings')}
      subtitle={t('Select the NUT server for discovery and configure the background monitor.')}
      submit={t('Save Settings')}
      onClose={onClose}
      onSubmit={() => {
        const result = upsGlobalSettingsSchema.safeParse(form);
        if (!result.success)
          throw new Error(
            result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
          );
        return onSave(result.data);
      }}
    >
      <Field label={t('NUT Server')} required>
        <TextInput
          value={form.host}
          onChange={(e) => setForm({ ...form, host: e.target.value })}
          required
        />
      </Field>
      <Field label={t('Port')} required>
        <TextInput
          type="number"
          min={1}
          max={65535}
          value={form.port}
          onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
          required
        />
      </Field>
      <Field label={t('Polling Interval (sec)')}>
        <TextInput
          type="number"
          min={2}
          max={60}
          value={form.pollInterval}
          onChange={(e) => setForm({ ...form, pollInterval: Number(e.target.value) })}
          required
        />
      </Field>
      <Field
        label={t('Shutdown Delay (sec)')}
        hint={t('Continuous time below a threshold before requesting host shutdown.')}
      >
        <TextInput
          type="number"
          min={0}
          max={3600}
          value={form.shutdownDelay}
          onChange={(e) => setForm({ ...form, shutdownDelay: Number(e.target.value) })}
          required
        />
      </Field>
      <p className="text-xs text-ink-3">
        {t(
          'Protection is enabled separately for each UPS. Communication loss or recovered power cancels its countdown. NUT daemon configuration is managed on the NUT server.',
        )}
      </p>
    </FormDialog>
  );
}
