// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Fingerprint, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import {
  useAddPasskey,
  useDeletePasskey,
  usePasskeys,
  useRenamePasskey,
} from '../api/actions/use-passkeys';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

/** A readable default name for a new passkey: "Chrome on Windows". */
function deviceName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Safari\//.test(ua) && !/Chrome/.test(ua)
        ? 'Safari'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X/.test(ua)
      ? /(iPhone|iPad)/.test(ua)
        ? 'iOS'
        : 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /Linux/.test(ua)
          ? 'Linux'
          : 'this device';
  return `${browser} on ${os}`;
}

/**
 * Passkeys: sign in without a password using this device's screen lock, a
 * phone or a security key. Browsers allow them only over HTTPS (or localhost).
 */
export function PasskeysCard({ className }: { className?: string }) {
  const list = usePasskeys();
  const add = useAddPasskey();
  const rename = useRenamePasskey();
  const remove = useDeletePasskey();
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; name?: string | null } | null>(null);
  const secure = typeof window === 'undefined' || window.isSecureContext;
  const supported = typeof window === 'undefined' || 'PublicKeyCredential' in window;

  return (
    <ProfileCard
      title={t('Passkeys')}
      className={className}
      action={
        <button
          type="button"
          disabled={!secure || !supported || add.isPending}
          onClick={() => add.mutate(deviceName())}
          className="flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] bg-brand-deep px-[0.75rem] text-[0.78rem] font-medium text-white hover:bg-brand disabled:opacity-50"
        >
          <Plus className="h-[0.85rem] w-[0.85rem]" />{' '}
          {add.isPending ? t('Waiting for device…') : t('Add a passkey')}
        </button>
      }
    >
      <p className="mt-[0.5rem] text-[0.8rem] text-ink-2">
        {t("Sign in without a password — with this device's fingerprint, face or PIN, your phone, or a security key.")}
      </p>
      {!secure && (
        <p className="mt-[0.5rem] rounded-[0.35rem] border border-amber/30 bg-amber/5 px-[0.5rem] py-[0.35rem] text-[0.74rem] text-amber">
          {t('Passkeys need a secure connection: open Servix over HTTPS (or on localhost) to add one.')}
        </p>
      )}
      {secure && !supported && (
        <p className="mt-[0.5rem] text-[0.74rem] text-amber">
          {t('This browser does not support passkeys.')}
        </p>
      )}
      {(add.error || rename.error || remove.error) && (
        <p className="mt-[0.5rem] text-[0.74rem] text-red">
          {(add.error ?? rename.error ?? remove.error)!.message}
        </p>
      )}
      <ul className="mt-[0.7rem] space-y-[0.4rem]">
        {(list.data ?? []).map((p) => (
          <li
            key={p.id}
            className="flex items-center gap-[0.6rem] rounded-[0.4rem] border border-line bg-panel-2/40 px-[0.6rem] py-[0.45rem] text-[0.8rem]"
          >
            <Fingerprint className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
            {editing?.id === p.id ? (
              <form
                className="flex flex-1 gap-[0.4rem]"
                onSubmit={(e) => {
                  e.preventDefault();
                  rename.mutate(
                    { id: p.id, name: editing.name.trim() || 'Passkey' },
                    { onSuccess: () => setEditing(null) },
                  );
                }}
              >
                <input
                  aria-label={t('Passkey name')}
                  value={editing.name}
                  maxLength={60}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="h-[1.8rem] flex-1 rounded-[0.3rem] border border-line-strong bg-field px-[0.5rem] text-ink outline-none focus:border-brand"
                />
                <button type="submit" className="text-[0.75rem] text-link">
                  {t('Save')}
                </button>
              </form>
            ) : (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ink">{p.name || t('Passkey')}</span>
                <span className="text-[0.7rem] text-muted">
                  {p.backedUp ? t('Synced passkey') : t('This device only')}
                  {p.createdAt ? t(' · added {v1}', { v1: new Date(p.createdAt).toLocaleDateString() }) : ''}
                </span>
              </span>
            )}
            {editing?.id !== p.id && (
              <>
                <button
                  type="button"
                  aria-label={t('Rename {v1}', { v1: p.name ?? 'passkey' })}
                  onClick={() => setEditing({ id: p.id, name: p.name ?? '' })}
                  className="text-ink-2 hover:text-white"
                >
                  <Pencil className="h-[0.85rem] w-[0.85rem]" />
                </button>
                <button
                  type="button"
                  aria-label={t('Remove {v1}', { v1: p.name ?? 'passkey' })}
                  onClick={() => setConfirming({ id: p.id, name: p.name })}
                  className="text-ink-2 hover:text-red"
                >
                  <Trash2 className="h-[0.85rem] w-[0.85rem]" />
                </button>
              </>
            )}
          </li>
        ))}
        {list.data?.length === 0 && (
          <li className="flex items-center gap-[0.5rem] text-[0.78rem] text-muted">
            <KeyRound className="h-[0.9rem] w-[0.9rem]" /> {t('No passkeys yet.')}
          </li>
        )}
      </ul>
      {confirming && (
        <ConfirmDialog
          title={t('Remove {v1}', { v1: confirming.name ?? 'passkey' })}
          body={t('Remove the passkey "{v1}"? It will no longer sign you in.', { v1: confirming.name ?? 'Passkey' })}
          confirm={t('Remove')}
          onConfirm={() => remove.mutateAsync(confirming.id)}
          onClose={() => setConfirming(null)}
        />
      )}
    </ProfileCard>
  );
}
