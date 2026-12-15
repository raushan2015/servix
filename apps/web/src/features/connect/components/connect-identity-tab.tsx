// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CONNECT_ROLE_LABELS, type ConnectIdentityView, type ConnectPairingCodeView, type ConnectRoleLabel } from '@servix/types';
import { AlertTriangle, Check, Copy, KeyRound, RefreshCw, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { t, tk } from '@/lib/i18n';
import { useCreatePairingCode } from '../api/actions/use-create-pairing-code';
import { useResetConnectIdentity } from '../api/actions/use-reset-identity';
import { useRotateConnectIdentity } from '../api/actions/use-rotate-identity';
import { useUpdateConnectIdentity } from '../api/actions/use-update-identity';

const ROLE_OPTIONS: { value: ConnectRoleLabel; label: string }[] = [
  { value: 'production', label: tk('Production') },
  { value: 'development', label: tk('Development') },
  { value: 'staging', label: tk('Staging') },
  { value: 'backup', label: tk('Backup') },
  { value: 'custom', label: tk('Custom') },
];

export function ConnectIdentityTab({
  identity,
  canManage,
  canApprove,
}: {
  identity: ConnectIdentityView;
  canManage: boolean;
  canApprove: boolean;
}) {
  const [displayName, setDisplayName] = useState(identity.displayName);
  const [roleLabel, setRoleLabel] = useState<ConnectRoleLabel | ''>(identity.roleLabel ?? '');
  const [customRoleLabel, setCustomRoleLabel] = useState(identity.customRoleLabel ?? '');
  const [discoveryEnabled, setDiscoveryEnabled] = useState(identity.discoveryEnabled);
  const [heartbeatIntervalSec, setHeartbeatIntervalSec] = useState(String(identity.heartbeatIntervalSec));
  const [pairingCode, setPairingCode] = useState<ConnectPairingCodeView | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'rotate' | 'reset' | null>(null);

  const updateMut = useUpdateConnectIdentity();
  const pairingMut = useCreatePairingCode();
  const rotateMut = useRotateConnectIdentity();
  const resetMut = useResetConnectIdentity();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const hb = Number(heartbeatIntervalSec);
    await updateMut.mutateAsync({
      displayName: displayName.trim(),
      roleLabel: roleLabel ? (roleLabel as (typeof CONNECT_ROLE_LABELS)[number]) : null,
      customRoleLabel: roleLabel === 'custom' ? customRoleLabel.trim() || null : null,
      discoveryEnabled,
      ...(Number.isFinite(hb) && hb >= 10 && hb <= 300 ? { heartbeatIntervalSec: Math.round(hb) } : {}),
    });
  };

  const handleCreatePairingCode = async () => {
    const res = await pairingMut.mutateAsync();
    setPairingCode(res);
    setCopiedCode(false);
  };

  const errMsg =
    (updateMut.error instanceof Error ? updateMut.error.message : null) ??
    (rotateMut.error instanceof Error ? rotateMut.error.message : null) ??
    (resetMut.error instanceof Error ? resetMut.error.message : null);

  return (
    <div className="grid grid-cols-1 gap-[1rem] lg:grid-cols-2">
      {identity.cloneDetected && (
        <div className="flex flex-wrap items-center justify-between gap-[0.8rem] rounded-card border border-red/45 bg-red/10 p-[1rem] lg:col-span-2">
          <div className="flex items-start gap-[0.65rem]">
            <AlertTriangle className="mt-[0.1rem] h-[1.2rem] w-[1.2rem] shrink-0 text-red" />
            <div>
              <p className="text-[0.9rem] font-semibold text-white">
                {t('Hardware change / cloned installation detected')}
              </p>
              <p className="mt-[0.2rem] text-[0.78rem] text-ink-2">
                {t('This installation’s underlying host machine ID changed since its Servix Connect identity was created. Reset the installation identity so cloned servers never share keys or peer credentials.')}
              </p>
            </div>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setConfirmAction('reset')}
              className="h-[2.1rem] rounded-[0.4rem] bg-red px-[0.9rem] text-[0.8rem] font-medium text-white hover:bg-red/90"
            >
              {t('Reset Installation Identity')}
            </button>
          )}
        </div>
      )}

      {errMsg && (
        <div className="rounded-[0.45rem] border border-red/40 bg-red/10 px-[0.85rem] py-[0.6rem] text-[0.8rem] text-red lg:col-span-2">
          {errMsg}
        </div>
      )}

      <section className="rounded-card border border-line bg-panel p-[1.1rem]">
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Installation Identity')}</h2>
        <p className="mt-[0.2rem] text-[0.76rem] text-ink-2">
          {t('Persistent cryptographic machine identity used to verify this installation across IP and hostname changes.')}
        </p>

        <dl className="mt-[0.85rem] divide-y divide-line-soft text-[0.8rem]">
          <div className="grid grid-cols-1 gap-[0.15rem] py-[0.45rem] sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Installation ID')}</dt>
            <dd className="break-all font-mono text-ink">{identity.installationId}</dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.15rem] py-[0.45rem] sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Fingerprint')}</dt>
            <dd className="break-all font-mono text-[0.75rem] text-brand-2">{identity.fingerprint}</dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.15rem] py-[0.45rem] sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Version & Protocol')}</dt>
            <dd className="text-ink">
              Servix {identity.appVersion} · v{identity.protocolVersion}
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.15rem] py-[0.45rem] sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Advertised Addresses')}</dt>
            <dd className="break-all font-mono text-[0.74rem] text-ink">
              {identity.advertisedAddresses.join(', ') || '—'}
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.15rem] py-[0.45rem] sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Created')}</dt>
            <dd className="text-ink">{new Date(identity.createdAt).toLocaleString()}</dd>
          </div>
          {identity.rotatedAt && (
            <div className="grid grid-cols-1 gap-[0.15rem] py-[0.45rem] sm:grid-cols-[10rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Last Rotated')}</dt>
              <dd className="text-ink">{new Date(identity.rotatedAt).toLocaleString()}</dd>
            </div>
          )}
        </dl>

        {canManage && (
          <div className="mt-[0.95rem] flex flex-wrap gap-[0.5rem] border-t border-line-soft pt-[0.85rem]">
            <button
              type="button"
              onClick={() => setConfirmAction('rotate')}
              className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.38rem] border border-line-strong px-[0.75rem] text-[0.78rem] text-ink hover:border-brand/60 hover:text-white"
            >
              <RefreshCw className="h-[0.85rem] w-[0.85rem]" />
              {t('Rotate Identity Keys')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction('reset')}
              className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.38rem] border border-red/40 px-[0.75rem] text-[0.78rem] text-red hover:bg-red/10"
            >
              <RotateCcw className="h-[0.85rem] w-[0.85rem]" />
              {t('Reset Identity')}
            </button>
          </div>
        )}
      </section>

      <div className="space-y-[1rem]">
        <section className="rounded-card border border-line bg-panel p-[1.1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Connection Settings')}</h2>
          <form onSubmit={(e) => void handleSave(e)} className="mt-[0.8rem] space-y-[0.75rem]">
            <div>
              <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Server Display Name')}</label>
              <input
                disabled={!canManage}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.75rem] text-[0.82rem] text-ink outline-none focus:border-brand disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 gap-[0.7rem] sm:grid-cols-2">
              <div>
                <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Server Role Label')}</label>
                <select
                  disabled={!canManage}
                  value={roleLabel}
                  onChange={(e) => setRoleLabel(e.target.value as ConnectRoleLabel | '')}
                  className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.75rem] text-[0.82rem] text-ink outline-none focus:border-brand disabled:opacity-60"
                >
                  <option value="">{t('None')}</option>
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {t(r.label)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Heartbeat Interval (seconds)')}</label>
                <input
                  disabled={!canManage}
                  value={heartbeatIntervalSec}
                  onChange={(e) => setHeartbeatIntervalSec(e.target.value)}
                  inputMode="numeric"
                  className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.75rem] text-[0.82rem] text-ink outline-none focus:border-brand disabled:opacity-60"
                />
              </div>
            </div>

            {roleLabel === 'custom' && (
              <div>
                <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Custom Role Label')}</label>
                <input
                  disabled={!canManage}
                  value={customRoleLabel}
                  onChange={(e) => setCustomRoleLabel(e.target.value)}
                  className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.75rem] text-[0.82rem] text-ink outline-none focus:border-brand disabled:opacity-60"
                />
              </div>
            )}

            <label className="flex items-center gap-[0.55rem] pt-[0.2rem] text-[0.82rem] text-ink">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={discoveryEnabled}
                onChange={(e) => setDiscoveryEnabled(e.target.checked)}
                className="accent-brand"
              />
              {t('Enable local network mDNS discovery (_servix._tcp.local.)')}
            </label>

            {canManage && (
              <div className="flex items-center gap-[0.6rem] pt-[0.2rem]">
                <button
                  type="submit"
                  disabled={updateMut.isPending || !displayName.trim()}
                  className="h-[2.1rem] rounded-[0.4rem] bg-brand px-[0.95rem] text-[0.8rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
                >
                  {updateMut.isPending ? t('Saving…') : t('Save Settings')}
                </button>
                {updateMut.isSuccess && (
                  <span className="inline-flex items-center gap-[0.25rem] text-[0.78rem] text-green">
                    <Check className="h-[0.85rem] w-[0.85rem]" />
                    {t('Saved')}
                  </span>
                )}
              </div>
            )}
          </form>
        </section>

        {canApprove && (
          <section className="rounded-card border border-line bg-panel p-[1.1rem]">
            <h2 className="text-[0.95rem] font-semibold text-white">{t('One-Time Pairing Code')}</h2>
            <p className="mt-[0.2rem] text-[0.76rem] text-ink-2">
              {t('Generate a 10-minute code so another Servix server can submit a connection request here without entering your password.')}
            </p>
            <div className="mt-[0.75rem] flex flex-wrap items-center gap-[0.6rem]">
              <button
                type="button"
                disabled={pairingMut.isPending}
                onClick={() => void handleCreatePairingCode()}
                className="inline-flex h-[2.05rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-brand/45 bg-brand/15 px-[0.85rem] text-[0.78rem] font-medium text-white hover:bg-brand/25 disabled:opacity-50"
              >
                <KeyRound className="h-[0.85rem] w-[0.85rem]" />
                {pairingMut.isPending ? t('Generating…') : t('Generate Pairing Code')}
              </button>
            </div>
            {pairingCode && (
              <div className="mt-[0.75rem] flex items-center justify-between gap-[0.6rem] rounded-[0.45rem] border border-green/35 bg-green/10 px-[0.85rem] py-[0.6rem]">
                <div>
                  <p className="font-mono text-[0.95rem] font-semibold tracking-[0.06em] text-white">
                    {pairingCode.code}
                  </p>
                  <p className="text-[0.7rem] text-ink-2">
                    {t('Expires at {time}', { time: new Date(pairingCode.expiresAt).toLocaleTimeString() })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(pairingCode.code);
                    setCopiedCode(true);
                  }}
                  className="inline-flex h-[1.9rem] items-center gap-[0.3rem] rounded-[0.35rem] border border-line-strong bg-panel px-[0.6rem] text-[0.74rem] text-ink hover:text-white"
                >
                  {copiedCode ? <Check className="h-[0.8rem] w-[0.8rem] text-green" /> : <Copy className="h-[0.8rem] w-[0.8rem]" />}
                  {copiedCode ? t('Copied') : t('Copy')}
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {confirmAction === 'rotate' && (
        <ConfirmDialog
          title={t('Rotate Identity Keys')}
          body={t('Generate a new Ed25519 and X25519 keypair? Your installation fingerprint will change and peers may require re-verification.')}
          confirm={t('Rotate Keys')}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => rotateMut.mutateAsync()}
        />
      )}

      {confirmAction === 'reset' && (
        <ConfirmDialog
          title={t('Reset Installation Identity')}
          body={t('Generate a brand-new Installation ID and cryptographic keys, and revoke all existing trusted peer relationships? Use this after cloning a VM or restoring a backup onto new hardware.')}
          confirm={t('Reset Identity')}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => resetMut.mutateAsync()}
        />
      )}
    </div>
  );
}
