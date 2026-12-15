// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesPairingApproved, HermesPairingPending, HermesPlatformInfo } from '@servix/types';
import { Check, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import { useApproveHermesPairing } from '../api/actions/use-approve-hermes-pairing';
import { useRevokeHermesPairing } from '../api/actions/use-revoke-hermes-pairing';

/** Manage DM pairing codes and approved messaging users under the isolated `servix-hermes` sandbox. */
export function HermesPairingPanel({
  platforms,
  pending,
  approved,
}: {
  platforms: HermesPlatformInfo[];
  pending: HermesPairingPending[];
  approved: HermesPairingApproved[];
}) {
  const approve = useApproveHermesPairing();
  const revoke = useRevokeHermesPairing();
  const [platform, setPlatform] = useState(() => platforms[0]?.id ?? 'telegram');
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    approve.mutate(
      { platform, code: code.trim() },
      {
        onSuccess: (res) => {
          setFeedback({ ok: res.ok, text: res.message });
          if (res.ok) setCode('');
        },
        onError: (err) => setFeedback({ ok: false, text: err.message }),
      },
    );
  };

  return (
    <div className="space-y-[0.9rem]">
      <div className="flex items-start gap-[0.55rem] rounded-[0.45rem] border border-emerald-400/25 bg-emerald-500/5 px-[0.75rem] py-[0.6rem] text-[0.74rem] text-ink-2">
        <ShieldCheck className="mt-[0.1rem] h-[0.95rem] w-[0.95rem] shrink-0 text-emerald-300" />
        <p>
          {t('Unknown users messaging your bots receive a one-time pairing code unless they are already on the platform allowlist. Approve codes here to grant access inside the isolated servix-hermes runtime.')}
        </p>
      </div>

      {feedback && (
        <p className={`rounded-[0.4rem] border px-[0.75rem] py-[0.45rem] text-[0.76rem] ${feedback.ok ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-rose-400/40 bg-rose-500/10 text-rose-200'}`}>
          {feedback.text}
        </p>
      )}

      <form onSubmit={submitManual} className="space-y-[0.65rem] rounded-[0.5rem] border border-line bg-surface p-[0.8rem]">
        <h4 className="text-[0.8rem] font-semibold text-white">{t('Approve pairing code')}</h4>
        <div className="grid grid-cols-1 gap-[0.6rem] sm:grid-cols-2">
          <Field label={t('Platform')}>
            <SelectInput value={platform} onChange={(e) => setPlatform(e.target.value)}>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Pairing code or request ID')}>
            <TextInput
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABCD2345"
              className="font-mono text-[0.78rem]"
            />
          </Field>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!code.trim() || approve.isPending}
            className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.38rem] bg-brand-deep px-[0.85rem] text-[0.76rem] font-medium text-white hover:bg-brand disabled:opacity-50"
          >
            <Check className="h-[0.82rem] w-[0.82rem]" /> {approve.isPending ? t('Approving…') : t('Approve user')}
          </button>
        </div>
      </form>

      <div className="space-y-[0.45rem]">
        <h4 className="text-[0.8rem] font-semibold text-white">{t('Pending requests ({count})', { count: pending.length })}</h4>
        {pending.length === 0 ? (
          <p className="rounded-[0.45rem] border border-line bg-surface px-[0.75rem] py-[0.6rem] text-[0.74rem] text-muted">
            {t('No pending pairing requests.')}
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-[0.45rem] border border-line bg-surface">
            {pending.map((p) => {
              const target = p.requestId || p.code;
              return (
              <li key={`${p.platform}:${target || p.userId}`} className="flex items-center justify-between gap-[0.6rem] px-[0.75rem] py-[0.55rem]">
                <div className="min-w-0">
                  <p className="text-[0.78rem] font-medium text-white">
                    {p.platform} · <span className="font-mono text-cyan-200">{target}</span>
                  </p>
                  <p className="truncate text-[0.71rem] text-muted">
                    {p.senderName && p.senderName !== p.userId ? `${p.senderName} (${p.userId})` : p.userId}
                    {p.createdAt ? ` · ${p.createdAt}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={approve.isPending || !target}
                  onClick={() => approve.mutate({ platform: p.platform, code: target }, { onSuccess: (res) => setFeedback({ ok: res.ok, text: res.message }), onError: (err) => setFeedback({ ok: false, text: err.message }) })}
                  className="inline-flex h-[1.85rem] items-center gap-[0.3rem] rounded-[0.35rem] border border-emerald-400/40 bg-emerald-500/15 px-[0.65rem] text-[0.72rem] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Check className="h-[0.76rem] w-[0.76rem]" /> {t('Approve')}
                </button>
              </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-[0.45rem]">
        <h4 className="text-[0.8rem] font-semibold text-white">{t('Paired users ({count})', { count: approved.length })}</h4>
        {approved.length === 0 ? (
          <p className="rounded-[0.45rem] border border-line bg-surface px-[0.75rem] py-[0.6rem] text-[0.74rem] text-muted">
            {t('No paired users yet.')}
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-[0.45rem] border border-line bg-surface">
            {approved.map((a) => (
              <li key={`${a.platform}:${a.userId}`} className="flex items-center justify-between gap-[0.6rem] px-[0.75rem] py-[0.55rem]">
                <div className="min-w-0">
                  <p className="text-[0.78rem] font-medium text-white">
                    {a.platform} · <span className="font-mono text-ink">{a.userId}</span>
                  </p>
                  {a.senderName && <p className="truncate text-[0.71rem] text-muted">{a.senderName}</p>}
                </div>
                <button
                  type="button"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate({ platform: a.platform, userId: a.userId }, { onSuccess: (res) => setFeedback({ ok: res.ok, text: res.message }) })}
                  className="inline-flex h-[1.85rem] items-center gap-[0.3rem] rounded-[0.35rem] border border-white/15 bg-white/5 px-[0.6rem] text-[0.72rem] text-ink-2 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-[0.76rem] w-[0.76rem]" /> {t('Revoke')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
