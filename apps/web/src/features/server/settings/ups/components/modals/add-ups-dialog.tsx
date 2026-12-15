// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { UpsDeviceSummary, UpsDiscoveryResult, UpsGlobalSettings } from '@servix/types';
import { upsSaveDeviceSchema } from '@servix/validation';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { useServerApi } from '@/lib/use-server-api';
import { t } from '@/lib/i18n';

type Input = ReturnType<typeof upsSaveDeviceSchema.parse>;
export function AddUpsDialog({
  device,
  defaults,
  onSave,
  onClose,
}: {
  device?: UpsDeviceSummary;
  defaults: UpsGlobalSettings;
  onSave: (payload: Input) => Promise<unknown>;
  onClose: () => void;
}) {
  const { api: serverApi } = useServerApi();
  const [form, setForm] = useState<Input>(() => ({
    id: device?.id,
    name: device?.name ?? '',
    upsName: device?.config.upsName ?? '',
    host: device?.config.host ?? defaults.host,
    port: device?.config.port ?? defaults.port,
    location: device?.config.location ?? '',
    username: device?.config.username ?? '',
    shutdownEnabled: device?.config.shutdownEnabled ?? false,
    shutdownBatteryThreshold: device?.config.shutdownBatteryThreshold ?? 20,
    shutdownRuntimeThreshold: device?.config.shutdownRuntimeThreshold ?? 5,
  }));
  const [password, setPassword] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<UpsDiscoveryResult | null>(null);
  const [error, setError] = useState('');
  const change = <K extends keyof Input>(key: K, value: Input[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  async function discover() {
    setDiscovering(true);
    setError('');
    try {
      setDiscovered(await serverApi<UpsDiscoveryResult>('/server/ups/discover'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Discovery failed'));
    } finally {
      setDiscovering(false);
    }
  }
  return (
    <FormDialog
      id="add-ups-dialog"
      title={device ? t('Configure UPS Device') : t('Add UPS Device')}
      subtitle={t(
        'Connect to a UPS exposed by NUT. Configure USB, serial or SNMP drivers on the NUT server first.',
      )}
      submit={t('Save Configuration')}
      width="38rem"
      onClose={onClose}
      onSubmit={() => {
        const result = upsSaveDeviceSchema.safeParse({
          ...form,
          password: clearPassword ? '' : password || undefined,
        });
        if (!result.success)
          throw new Error(
            result.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
          );
        return onSave(result.data);
      }}
    >
      {!device && (
        <div className="space-y-2 rounded border border-line p-3 text-sm">
          <button
            type="button"
            disabled={discovering}
            onClick={discover}
            className="rounded border border-line px-3 py-1 disabled:opacity-50"
          >
            {discovering ? t('Scanning...') : t('Discover Devices')}
          </button>
          <p className="text-ink-3">
            {t(
              'Scans USB on the managed host and lists devices on the NUT server selected in Global Settings.',
            )}
          </p>
          {error && (
            <p role="alert" className="text-red">
              {error}
            </p>
          )}
          {discovered && discovered.devices.length === 0 && discovered.usbDevices.length === 0 && (
            <p>
              {t('No UPS devices found. Check scanner warnings and the NUT server connection.')}
            </p>
          )}
          {discovered?.warnings.map((warning) => (
            <p key={warning} role="status" className="text-amber-400">
              {warning}
            </p>
          ))}
          {!!discovered?.warnings.length && (
            <Link href="/server/settings/tools" className="inline-block text-sm underline">
              {t('Manage NUT and USB tools in Server Tools')}
            </Link>
          )}
          {!!discovered?.usbDevices.length && (
            <div className="space-y-3">
              <h3 className="font-medium">{t('USB UPS Hardware')}</h3>
              <p className="text-xs text-ink-3">
                {t(
                  'These devices are physically connected to the managed host. Add the configuration below to the host NUT ups.conf, start its driver and upsd, then discover again. Hardware detection alone does not enable monitoring or shutdown protection.',
                )}
              </p>
              {discovered.usbDevices.map((usb) => (
                <div key={usb.id} className="space-y-2 rounded border border-line p-3">
                  <p>
                    {usb.manufacturer} · {usb.product}
                  </p>
                  <p className="text-xs text-ink-3">
                    {t('Driver')}: {usb.driver} · USB {usb.vendorId || '—'}:{usb.productId || '—'}
                    {usb.serial ? ` · ${usb.serial}` : ''}
                  </p>
                  <pre
                    className="overflow-auto rounded bg-surface-2 p-2 text-xs"
                    aria-label={t('Suggested NUT configuration')}
                  >
                    {usb.configuration}
                  </pre>
                </div>
              ))}
            </div>
          )}
          {discovered?.devices.map((d) => (
            <button
              type="button"
              key={d.id}
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  name: d.name.slice(0, 64),
                  upsName: d.upsName,
                  host: d.host,
                  port: d.port,
                }))
              }
              className="block w-full rounded border border-line p-2 text-left"
            >
              {d.name} — {d.upsName}@{d.host}:{d.port}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Device Name')} required>
          <TextInput value={form.name} onChange={(e) => change('name', e.target.value)} required />
        </Field>
        <Field label={t('NUT UPS Name')} required>
          <TextInput
            value={form.upsName}
            onChange={(e) => change('upsName', e.target.value)}
            disabled={!!device}
            placeholder="ups"
            required
          />
        </Field>
        <Field label={t('NUT Server')} required>
          <TextInput
            value={form.host}
            onChange={(e) => change('host', e.target.value)}
            disabled={!!device}
            required
          />
        </Field>
        <Field label={t('Port')} required>
          <TextInput
            type="number"
            min={1}
            max={65535}
            value={form.port}
            onChange={(e) => change('port', Number(e.target.value))}
            disabled={!!device}
            required
          />
        </Field>
        <Field label={t('Location')}>
          <TextInput value={form.location} onChange={(e) => change('location', e.target.value)} />
        </Field>
        <Field label={t('NUT Command Username')}>
          <TextInput
            value={form.username}
            onChange={(e) => change('username', e.target.value)}
            autoComplete="off"
          />
        </Field>
      </div>
      <Field
        label={t('NUT Command Password')}
        hint={
          device?.config.hasPassword
            ? t('A password is saved. Leave blank to keep it.')
            : t('Required only for device commands. Stored on the host agent.')
        }
      >
        <TextInput
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          disabled={clearPassword}
        />
      </Field>
      {device?.config.hasPassword && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={clearPassword}
            onChange={(e) => setClearPassword(e.target.checked)}
          />
          {t('Clear saved command password')}
        </label>
      )}
      <div className="space-y-3 rounded border border-line p-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={form.shutdownEnabled}
            onChange={(e) => change('shutdownEnabled', e.target.checked)}
          />
          {t('Enable automatic host shutdown')}
        </label>
        <p className="text-xs text-ink-3">
          {t(
            'Enable only for a UPS powering this host. While on battery, either threshold or a low-battery alarm starts the shutdown delay. The host agent must remain running. The operating system handles graceful shutdown of services.',
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Shutdown Battery (%)')}>
            <TextInput
              type="number"
              min={5}
              max={95}
              value={form.shutdownBatteryThreshold}
              onChange={(e) => change('shutdownBatteryThreshold', Number(e.target.value))}
              required
            />
          </Field>
          <Field label={t('Shutdown Runtime (min)')}>
            <TextInput
              type="number"
              min={1}
              max={120}
              value={form.shutdownRuntimeThreshold}
              onChange={(e) => change('shutdownRuntimeThreshold', Number(e.target.value))}
              required
            />
          </Field>
        </div>
      </div>
    </FormDialog>
  );
}
