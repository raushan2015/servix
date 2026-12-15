// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CONNECT_PHASE1_SCOPES, type ConnectProbeResult, type ConnectScope } from '@servix/types';
import { CheckCircle2, KeyRound, Lock, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { ApiError } from '@/lib/api';
import { t, tk } from '@/lib/i18n';
import { useCreateConnectionRequest } from '../api/actions/use-create-request';
import { useProbePeer } from '../api/actions/use-probe-peer';

const SCOPE_LABELS: Partial<Record<ConnectScope, string>> = {
  'monitoring:read': tk('System, CPU, memory, storage & network metrics'),
  'systems:read': tk('Servix platform services & alerts'),
  'docker:summary': tk('Docker engine & container summaries'),
  'vms:summary': tk('Virtual machine summaries'),
  'services:read': tk('Operating system service health'),
};

export function AddServerModal({
  initialAddress = '',
  initialPort,
  onClose,
}: {
  initialAddress?: string;
  initialPort?: number;
  onClose: () => void;
}) {
  const defaultPort =
    initialPort ??
    (typeof window !== 'undefined' && window.location.port ? Number(window.location.port) : 3210);

  const [address, setAddress] = useState(initialAddress);
  const [port, setPort] = useState(String(defaultPort));
  const [probe, setProbe] = useState<ConnectProbeResult | null>(null);
  const [authMode, setAuthMode] = useState<'password' | 'pairing'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [pairingCode, setPairingCode] = useState('');
  const [scopes, setScopes] = useState<ConnectScope[]>([...CONNECT_PHASE1_SCOPES]);
  const [fingerprintConfirmed, setFingerprintConfirmed] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState(false);

  const probeMut = useProbePeer();
  const requestMut = useCreateConnectionRequest();

  const handleProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbe(null);
    setFingerprintConfirmed(false);
    setNeedsTwoFactor(false);
    const parsedPort = port.trim() ? Number(port) : undefined;
    const res = await probeMut.mutateAsync({ address: address.trim(), port: parsedPort });
    setProbe(res);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probe) return;
    try {
      await requestMut.mutateAsync({
        address: probe.address,
        expectedFingerprint: probe.peer.fingerprint,
        requestedScopes: scopes.length ? scopes : ['monitoring:read'],
        ...(authMode === 'pairing'
          ? { pairingCode: pairingCode.trim() }
          : {
              email: email.trim(),
              password,
              ...(twoFactorCode.trim() ? { twoFactorCode: twoFactorCode.trim() } : {}),
            }),
      });
      setPassword('');
      setTwoFactorCode('');
      setSubmittedRequest(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TWO_FACTOR_REQUIRED') {
        setNeedsTwoFactor(true);
      }
    }
  };

  const toggleScope = (scope: ConnectScope) => {
    setScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const errMsg =
    (probeMut.error instanceof Error ? probeMut.error.message : null) ??
    (requestMut.error instanceof Error ? requestMut.error.message : null);

  return (
    <Dialog
      title={t('Add Server')}
      subtitle={t('Connect another independent Servix installation over LAN, VPN, or HTTPS.')}
      width="38rem"
      onClose={onClose}
      footer={
        submittedRequest ? (
          <button
            type="button"
            onClick={onClose}
            className="h-[2.2rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90"
          >
            {t('Done')}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={onClose}
              className="h-[2.2rem] rounded-[0.4rem] border border-line-strong px-[0.9rem] text-[0.82rem] text-ink-2 hover:text-white"
            >
              {t('Cancel')}
            </button>
            {!probe ? (
              <button
                type="submit"
                form="servix-probe-form"
                disabled={probeMut.isPending || !address.trim()}
                className="h-[2.2rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
              >
                {probeMut.isPending ? t('Verifying server…') : t('Verify Server')}
              </button>
            ) : (
              <button
                type="submit"
                form="servix-connect-form"
                disabled={
                  requestMut.isPending ||
                  !probe.peer.compatible ||
                  probe.existingTrustStatus === 'trusted' ||
                  !fingerprintConfirmed ||
                  (authMode === 'password' ? !email.trim() || !password : !pairingCode.trim())
                }
                className="h-[2.2rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
              >
                {requestMut.isPending ? t('Sending request…') : t('Connect')}
              </button>
            )}
          </>
        )
      }
    >
      {submittedRequest ? (
        <div className="space-y-[0.9rem] py-[0.5rem]">
          <div className="flex items-start gap-[0.75rem] rounded-[0.5rem] border border-green/35 bg-green/10 p-[0.9rem]">
            <CheckCircle2 className="mt-[0.1rem] h-[1.2rem] w-[1.2rem] shrink-0 text-green" />
            <div>
              <p className="text-[0.92rem] font-semibold text-white">{t('Pending Approval')}</p>
              <p className="mt-[0.25rem] text-[0.82rem] text-ink-2">
                {t('Your connection request was sent to {name}. An administrator on {name} must review and accept the request before monitoring begins.', {
                  name: probe?.peer.displayName ?? address,
                })}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-[1rem]">
          {errMsg && (
            <div className="rounded-[0.45rem] border border-red/40 bg-red/10 px-[0.85rem] py-[0.6rem] text-[0.8rem] text-red">
              {errMsg}
            </div>
          )}

          <form id="servix-probe-form" onSubmit={(e) => void handleProbe(e)} className="grid grid-cols-1 gap-[0.75rem] sm:grid-cols-[minmax(0,1fr)_7.5rem]">
            <div>
              <label className="mb-[0.3rem] block text-[0.76rem] font-medium text-ink-2">
                {t('Server IP, hostname, or URL')}
              </label>
              <input
                data-autofocus
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setFingerprintConfirmed(false);
                  if (probe) setProbe(null);
                }}
                placeholder="192.168.1.101 or https://prod.example.com"
                className="h-[2.3rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.75rem] text-[0.84rem] text-ink outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-[0.3rem] block text-[0.76rem] font-medium text-ink-2">{t('Port')}</label>
              <input
                value={port}
                onChange={(e) => {
                  setPort(e.target.value);
                  setFingerprintConfirmed(false);
                  if (probe) setProbe(null);
                }}
                inputMode="numeric"
                placeholder="3210"
                className="h-[2.3rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.75rem] text-[0.84rem] text-ink outline-none focus:border-brand"
              />
            </div>
          </form>

          {probe && (
            <form id="servix-connect-form" onSubmit={(e) => void handleConnect(e)} className="space-y-[0.95rem]">
              <div className="rounded-[0.5rem] border border-line-strong bg-panel-2/70 p-[0.85rem]">
                <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
                  <div>
                    <p className="text-[0.9rem] font-semibold text-white">{probe.peer.displayName}</p>
                    <p className="text-[0.75rem] text-ink-2">
                      {probe.address} · Servix {probe.peer.appVersion} · {t('Protocol v{v}', { v: probe.peer.protocolVersion })}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-[0.3rem] rounded-[0.35rem] border border-green/35 bg-green/10 px-[0.5rem] py-[0.15rem] text-[0.7rem] font-medium text-green">
                    <ShieldCheck className="h-[0.8rem] w-[0.8rem]" />
                    {probe.peer.transportSecurity === 'https'
                      ? t('HTTPS + Ed25519 Verified')
                      : t('X25519 + AES-256-GCM Encrypted')}
                  </span>
                </div>

                <div className="mt-[0.65rem] rounded-[0.35rem] border border-line bg-panel p-[0.55rem]">
                  <p className="text-[0.68rem] font-medium uppercase tracking-[0.05em] text-muted">
                    {t('Verified Cryptographic Fingerprint')}
                  </p>
                  <p className="mt-[0.15rem] break-all font-mono text-[0.74rem] text-brand-2">
                    {probe.peer.fingerprint}
                  </p>
                  {probe.peer.transportSecurity !== 'https' && (
                    <p className="mt-[0.35rem] text-[0.72rem] text-amber">
                      {t('Compare this fingerprint on the target server under Settings › Servix Connect before sending credentials over HTTP.')}
                    </p>
                  )}
                  <label className="mt-[0.45rem] flex items-center gap-[0.45rem] text-[0.76rem] text-ink-2">
                    <input
                      type="checkbox"
                      checked={fingerprintConfirmed}
                      onChange={(e) => setFingerprintConfirmed(e.target.checked)}
                      className="accent-brand"
                    />
                    {t('I verified and trust this target server identity fingerprint')}
                  </label>
                </div>

                {!probe.peer.compatible && (
                  <p className="mt-[0.55rem] flex items-center gap-[0.4rem] text-[0.78rem] text-red">
                    <ShieldAlert className="h-[0.9rem] w-[0.9rem] shrink-0" />
                    {t('Incompatible Servix Connect protocol version. Update both servers first.')}
                  </p>
                )}
                {probe.existingTrustStatus === 'trusted' && (
                  <p className="mt-[0.55rem] text-[0.78rem] text-amber">
                    {t('This server is already connected.')}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-[0.5rem] flex gap-[0.4rem]">
                  <button
                    type="button"
                    onClick={() => setAuthMode('password')}
                    className={`inline-flex items-center gap-[0.35rem] rounded-[0.35rem] border px-[0.7rem] py-[0.3rem] text-[0.76rem] ${
                      authMode === 'password'
                        ? 'border-brand bg-brand/20 text-white'
                        : 'border-line text-ink-2 hover:text-white'
                    }`}
                  >
                    <Lock className="h-[0.8rem] w-[0.8rem]" />
                    {t('Remote Admin Credentials')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('pairing')}
                    className={`inline-flex items-center gap-[0.35rem] rounded-[0.35rem] border px-[0.7rem] py-[0.3rem] text-[0.76rem] ${
                      authMode === 'pairing'
                        ? 'border-brand bg-brand/20 text-white'
                        : 'border-line text-ink-2 hover:text-white'
                    }`}
                  >
                    <KeyRound className="h-[0.8rem] w-[0.8rem]" />
                    {t('One-Time Pairing Code')}
                  </button>
                </div>

                {authMode === 'password' ? (
                  <div className="space-y-[0.65rem]">
                    <p className="text-[0.74rem] text-muted">
                      {t('Credentials are end-to-end encrypted with the target server’s verified public key and are never stored or logged.')}
                    </p>
                    <div className="grid grid-cols-1 gap-[0.65rem] sm:grid-cols-2">
                      <div>
                        <label className="mb-[0.25rem] block text-[0.75rem] text-ink-2">{t('Admin Email')}</label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@example.com"
                          className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
                        />
                      </div>
                      <div>
                        <label className="mb-[0.25rem] block text-[0.75rem] text-ink-2">{t('Password')}</label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
                        />
                      </div>
                    </div>
                    {needsTwoFactor && (
                      <div>
                        <label className="mb-[0.25rem] block text-[0.75rem] font-medium text-amber">
                          {t('Two-Factor Authentication Code (6-digit TOTP or backup code)')}
                        </label>
                        <input
                          value={twoFactorCode}
                          onChange={(e) => setTwoFactorCode(e.target.value)}
                          placeholder="123456"
                          className="h-[2.2rem] w-full rounded-[0.4rem] border border-amber/50 bg-field px-[0.7rem] font-mono text-[0.86rem] text-ink outline-none focus:border-brand"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <p className="mb-[0.4rem] text-[0.74rem] text-muted">
                      {t('Generate a temporary pairing code on the target server under Settings › Servix Connect (recommended for Passkey or SSO accounts).')}
                    </p>
                    <input
                      value={pairingCode}
                      onChange={(e) => setPairingCode(e.target.value)}
                      placeholder="SVX-XXXX-XXXX-XXXX"
                      className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] font-mono text-[0.84rem] text-ink uppercase outline-none focus:border-brand"
                    />
                  </div>
                )}
              </div>

              <div>
                <p className="mb-[0.35rem] text-[0.76rem] font-medium text-ink-2">{t('Requested Read-Only Scopes')}</p>
                <div className="grid grid-cols-1 gap-[0.3rem] rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.6rem]">
                  {CONNECT_PHASE1_SCOPES.map((s) => (
                    <label key={s} className="flex items-center gap-[0.45rem] text-[0.78rem] text-ink">
                      <input
                        type="checkbox"
                        checked={scopes.includes(s)}
                        onChange={() => toggleScope(s)}
                        className="accent-brand"
                      />
                      <span className="font-mono text-[0.72rem] text-brand-2">{s}</span>
                      <span className="text-ink-2">— {t(SCOPE_LABELS[s] ?? s)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </Dialog>
  );
}
