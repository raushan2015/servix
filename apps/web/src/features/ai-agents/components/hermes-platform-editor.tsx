// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingActionResult, HermesPlatformInfo, HermesWhatsAppOnboardingStatus } from '@servix/types';
import { CheckCircle2, ExternalLink, FlaskConical, QrCode, RefreshCw, ShieldAlert } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { t } from '@/lib/i18n';
import { useApplyHermesWhatsApp } from '../api/actions/use-apply-hermes-whatsapp';
import { useCancelHermesWhatsApp } from '../api/actions/use-cancel-hermes-whatsapp';
import { useStartHermesWhatsApp } from '../api/actions/use-start-hermes-whatsapp';
import { useTestHermesPlatform } from '../api/actions/use-test-hermes-platform';
import { useUpdateHermesPlatform } from '../api/actions/use-update-hermes-platform';
import { useHermesWhatsAppStatus } from '../api/queries';

/** Per-platform configuration form + live connection test + WhatsApp Web QR onboarding flow. */
export function HermesPlatformEditor({
  platform,
  gatewayRunning,
  onSaved,
}: {
  platform: HermesPlatformInfo;
  gatewayRunning: boolean;
  onSaved?: () => void;
}) {
  const update = useUpdateHermesPlatform();
  const test = useTestHermesPlatform();
  const [enabled, setEnabled] = useState(platform.enabled);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(platform.envVars.filter((f) => f.isList && f.value !== null).map((f) => [f.key, f.value ?? ''])),
  );
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testResult, setTestResult] = useState<HermesMessagingActionResult | null>(null);

  // WhatsApp Web QR pairing state
  const startWa = useStartHermesWhatsApp();
  const applyWa = useApplyHermesWhatsApp();
  const cancelWa = useCancelHermesWhatsApp();
  const [waMode, setWaMode] = useState<'bot' | 'self-chat'>(platform.whatsappSetup?.mode || 'bot');
  const [waAllowed, setWaAllowed] = useState(() => values.WHATSAPP_ALLOWED_USERS ?? '');
  const [pairingId, setPairingId] = useState<string | null>(null);
  const waStatus = useHermesWhatsAppStatus(pairingId);
  const waData: HermesWhatsAppOnboardingStatus | undefined = waStatus.data ?? (startWa.data?.pairingId === pairingId ? startWa.data : undefined);
  const [qrState, setQrState] = useState<{ payload: string; url: string } | null>(null);
  const qrDataUrl = waData?.qrPayload && qrState?.payload === waData.qrPayload ? qrState.url : null;

  useEffect(() => {
    const payload = waData?.qrPayload;
    if (!payload) return;
    let alive = true;
    void QRCode.toDataURL(payload, { width: 220, margin: 1 })
      .then((url) => {
        if (alive) setQrState({ payload, url });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [waData?.qrPayload]);

  const basicFields = platform.envVars.filter((f) => !f.advanced);
  const advancedFields = platform.envVars.filter((f) => f.advanced);
  const error = update.error ?? test.error ?? startWa.error ?? applyWa.error ?? cancelWa.error;

  const save = (restart: boolean) => {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) {
      const trimmed = v.trim();
      if (trimmed) env[k] = trimmed;
    }
    const clearEnv = Object.entries(cleared)
      .filter(([, on]) => on)
      .map(([k]) => k);
    update.mutate(
      { platform: platform.id, enabled, env, clearEnv, autoRestart: restart },
      {
        onSuccess: () => {
          setCleared({});
          onSaved?.();
        },
      },
    );
  };

  const renderField = (field: HermesPlatformInfo['envVars'][number]) => {
    const isCleared = !!cleared[field.key];
    return (
      <div key={field.key} className="space-y-[0.25rem]">
        <div className="flex items-center justify-between gap-[0.5rem]">
          <span className="text-[0.76rem] font-medium text-ink">
            {field.prompt}
            {field.required && <span className="ml-[0.2rem] text-red">*</span>}
          </span>
          <div className="flex items-center gap-[0.45rem]">
            {field.isSet && !isCleared && (
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-[0.42rem] py-[0.04rem] text-[0.62rem] text-emerald-300">
                {field.redactedValue ?? t('Configured')}
              </span>
            )}
            {field.isSet && !field.isList && (
              <button
                type="button"
                onClick={() => {
                  setCleared((prev) => ({ ...prev, [field.key]: !prev[field.key] }));
                  setValues((prev) => ({ ...prev, [field.key]: '' }));
                }}
                className="text-[0.68rem] text-muted hover:text-amber-300"
              >
                {isCleared ? t('Keep existing') : t('Clear')}
              </button>
            )}
            {field.url && (
              <a href={field.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-[0.2rem] text-[0.68rem] text-cyan-300 hover:underline">
                {t('Docs')} <ExternalLink className="h-[0.65rem] w-[0.65rem]" />
              </a>
            )}
          </div>
        </div>
        <TextInput
          type={field.isPassword ? 'password' : 'text'}
          disabled={isCleared}
          value={values[field.key] ?? ''}
          onChange={(e) => {
            setCleared((prev) => ({ ...prev, [field.key]: false }));
            setValues((prev) => ({ ...prev, [field.key]: e.target.value }));
          }}
          placeholder={
            isCleared
              ? t('Will be removed on save')
              : field.isSet && !field.isList
                ? t('Leave blank to keep existing value')
                : field.isList
                  ? t('Comma-separated IDs (recommended for security)')
                  : field.key
          }
          className="font-mono text-[0.76rem]"
        />
        {field.description && <p className="text-[0.69rem] leading-[0.95rem] text-muted">{field.description}</p>}
      </div>
    );
  };

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save(false);
      }}
      className="space-y-[0.8rem] rounded-[0.5rem] border border-line bg-surface p-[0.85rem]"
    >
      <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
        <div className="min-w-0">
          <div className="flex items-center gap-[0.5rem]">
            <h4 className="text-[0.9rem] font-semibold text-white">{platform.name}</h4>
            {platform.docsUrl && (
              <a href={platform.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-[0.2rem] text-[0.7rem] text-cyan-300 hover:underline">
                {t('Setup guide')} <ExternalLink className="h-[0.68rem] w-[0.68rem]" />
              </a>
            )}
          </div>
          {platform.description && <p className="mt-[0.15rem] text-[0.72rem] text-ink-2">{platform.description}</p>}
        </div>
        <div className="flex items-center gap-[0.45rem]">
          <span className="text-[0.74rem] text-ink-2">{enabled ? t('Enabled') : t('Disabled')}</span>
          <Toggle checked={enabled} onChange={setEnabled} label={t('Enable {name}', { name: platform.name })} />
        </div>
      </div>

      {platform.errorMessage && (
        <p className="flex items-start gap-[0.4rem] rounded-[0.4rem] border border-rose-400/40 bg-rose-500/10 px-[0.7rem] py-[0.45rem] text-[0.75rem] text-rose-200">
          <ShieldAlert className="mt-[0.1rem] h-[0.85rem] w-[0.85rem] shrink-0" />
          <span>{platform.errorMessage}</span>
        </p>
      )}

      {error && (
        <p className="rounded-[0.4rem] border border-red/40 bg-red/10 px-[0.7rem] py-[0.45rem] text-[0.75rem] text-red">
          {error.message}
        </p>
      )}

      {testResult && (
        <p
          className={`flex items-start gap-[0.4rem] rounded-[0.4rem] border px-[0.7rem] py-[0.45rem] text-[0.75rem] ${
            !testResult.ok
              ? 'border-rose-400/40 bg-rose-500/10 text-rose-200'
              : testResult.authPosture === 'deny_all' || testResult.authPosture === 'open'
                ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="mt-[0.1rem] h-[0.85rem] w-[0.85rem] shrink-0" />
          <span>{testResult.message}</span>
        </p>
      )}

      {platform.id === 'whatsapp' && (
        <div className="space-y-[0.65rem] rounded-[0.45rem] border border-emerald-400/25 bg-emerald-500/5 p-[0.75rem]">
          <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
            <div>
              <p className="text-[0.8rem] font-medium text-white">{t('WhatsApp Web QR Pairing')}</p>
              <p className="text-[0.7rem] text-ink-2">{t('Scan a QR code with WhatsApp on your phone to link Hermes without API keys.')}</p>
            </div>
            {!pairingId ? (
              <button
                type="button"
                disabled={startWa.isPending}
                onClick={() =>
                  startWa.mutate(
                    { mode: waMode, allowedUsers: waAllowed, resetSession: false },
                    { onSuccess: (res) => setPairingId(res.pairingId) },
                  )
                }
                className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.38rem] border border-emerald-400/45 bg-emerald-500/15 px-[0.7rem] text-[0.74rem] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <QrCode className="h-[0.82rem] w-[0.82rem]" /> {startWa.isPending ? t('Starting…') : t('Link WhatsApp QR')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const id = pairingId;
                  setPairingId(null);
                  cancelWa.mutate(id);
                }}
                className="inline-flex h-[1.95rem] items-center rounded-[0.38rem] border border-white/15 bg-white/5 px-[0.65rem] text-[0.72rem] text-ink-2 hover:text-white"
              >
                {t('Cancel pairing')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-[0.55rem] sm:grid-cols-2">
            <Field label={t('Mode')}>
              <SelectInput value={waMode} onChange={(e) => setWaMode(e.target.value as 'bot' | 'self-chat')}>
                <option value="bot">{t('Dedicated bot account')}</option>
                <option value="self-chat">{t('Self-chat (personal number)')}</option>
              </SelectInput>
            </Field>
            <Field label={t('Allowed WhatsApp numbers (optional)')}>
              <TextInput
                value={waAllowed}
                onChange={(e) => setWaAllowed(e.target.value)}
                placeholder="+15551234567"
                className="font-mono text-[0.76rem]"
              />
            </Field>
          </div>

          {pairingId && waData && (
            <div className="flex flex-col items-center gap-[0.55rem] rounded-[0.4rem] border border-white/10 bg-[#07111e] p-[0.75rem]">
              <p className="text-[0.74rem] font-medium text-cyan-200">
                {waData.status === 'installing'
                  ? t('Preparing WhatsApp bridge dependencies…')
                  : waData.status === 'starting'
                    ? t('Starting WhatsApp Web session…')
                    : waData.status === 'waiting'
                      ? t('Scan this QR code in WhatsApp → Linked Devices')
                      : waData.status === 'connected'
                        ? t('Linked account: {account}', { account: waData.accountName || waData.accountPhone || waData.accountId || t('Connected') })
                        : waData.error || t('Pairing ended')}
              </p>
              {qrDataUrl && waData.status === 'waiting' && (
                <img src={qrDataUrl} alt={t('WhatsApp pairing QR code')} className="h-[13.5rem] w-[13.5rem] rounded-[0.35rem] bg-white p-[0.4rem]" />
              )}
              {waData.status === 'connected' && (
                <div className="flex flex-wrap items-center gap-[0.5rem]">
                  <button
                    type="button"
                    disabled={applyWa.isPending}
                    onClick={() =>
                      applyWa.mutate(
                        { pairingId, mode: waMode, allowedUsers: waAllowed, autoStartGateway: true },
                        {
                          onSuccess: () => {
                            setPairingId(null);
                            onSaved?.();
                          },
                        },
                      )
                    }
                    className="inline-flex h-[2rem] items-center rounded-[0.38rem] bg-brand-deep px-[0.85rem] text-[0.76rem] font-medium text-white hover:bg-brand disabled:opacity-50"
                  >
                    {applyWa.isPending ? t('Saving…') : t('Save & start gateway')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      startWa.mutate(
                        { mode: waMode, allowedUsers: waAllowed, resetSession: true },
                        { onSuccess: (res) => setPairingId(res.pairingId) },
                      )
                    }
                    className="inline-flex h-[2rem] items-center rounded-[0.38rem] border border-white/15 bg-white/5 px-[0.7rem] text-[0.74rem] text-ink-2 hover:text-white"
                  >
                    {t('Re-pair new device')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-[0.65rem]">{basicFields.map(renderField)}</div>

      {advancedFields.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-[0.74rem] font-medium text-cyan-300 hover:underline"
          >
            {showAdvanced ? t('Hide advanced options') : t('Show {count} advanced options', { count: advancedFields.length })}
          </button>
          {showAdvanced && <div className="mt-[0.6rem] space-y-[0.65rem] border-t border-line pt-[0.6rem]">{advancedFields.map(renderField)}</div>}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-[0.5rem] border-t border-line pt-[0.7rem]">
        <button
          type="button"
          disabled={test.isPending}
          onClick={() => test.mutate(platform.id, { onSuccess: setTestResult })}
          className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.38rem] border border-white/15 bg-white/5 px-[0.75rem] text-[0.76rem] font-medium text-ink hover:border-cyan-400/50 disabled:opacity-50"
        >
          <FlaskConical className="h-[0.82rem] w-[0.82rem]" /> {test.isPending ? t('Testing…') : t('Test connection')}
        </button>

        <div className="flex flex-wrap items-center gap-[0.45rem]">
          {gatewayRunning && (
            <button
              type="button"
              disabled={update.isPending}
              onClick={() => save(true)}
              className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.38rem] border border-cyan-400/40 bg-cyan-500/15 px-[0.8rem] text-[0.76rem] font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <RefreshCw className="h-[0.78rem] w-[0.78rem]" /> {t('Save & restart gateway')}
            </button>
          )}
          <button
            type="submit"
            disabled={update.isPending}
            className="inline-flex h-[2rem] items-center rounded-[0.38rem] bg-brand-deep px-[0.9rem] text-[0.76rem] font-medium text-white hover:bg-brand disabled:opacity-50"
          >
            {update.isPending ? t('Saving…') : t('Save settings')}
          </button>
        </div>
      </div>
    </form>
  );
}
