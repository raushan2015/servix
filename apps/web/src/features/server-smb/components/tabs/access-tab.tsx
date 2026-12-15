// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGlobalSettings, SmbShare } from '@servix/types';
import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { useUpdateSmbSettings } from '../../api/actions/use-update-smb-settings';
import { t } from '@/lib/i18n';

/** Network rules: which addresses may reach Samba at all, and per-share rules. */
export function AccessTab({ settings, shares, onEditShare }: { settings?: SmbGlobalSettings; shares: SmbShare[]; onEditShare: (s: SmbShare) => void }) {
  const save = useUpdateSmbSettings();
  const [allow, setAllow] = useState<string | null>(null);
  const [deny, setDeny] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  if (!settings) return <p className="px-[0.95rem] text-[0.84rem] text-ink-2">{t('Loading…')}</p>;
  const a = allow ?? settings.hostsAllow;
  const d = deny ?? settings.hostsDeny;
  const guests = shares.filter((s) => s.guestOk).map((s) => s.name);
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-[0.95rem] pb-[0.8rem]">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setMsg(undefined);
          try {
            await save.mutateAsync({ ...settings, hostsAllow: a, hostsDeny: d });
            setAllow(null);
            setDeny(null);
            setMsg({ ok: true, text: t('Saved — Samba reloaded.') });
          } catch (err) {
            if (err instanceof Error && err.message !== 'Cancelled') setMsg({ ok: false, text: err.message });
          }
        }}
        className="grid max-w-[46rem] grid-cols-2 gap-[0.8rem]"
      >
        <Field label={t('Allow only these addresses (whole server)')} hint={t('Space-separated IPs or networks, e.g. 192.168.1.0/24 127.0.0.1. Empty = everyone.')}>
          <TextInput value={a} onChange={(e) => setAllow(e.target.value)} placeholder={t('Any')} />
        </Field>
        <Field label={t('Always block')} hint={t('Checked before the allow list.')}>
          <TextInput value={d} onChange={(e) => setDeny(e.target.value)} placeholder={t('None')} />
        </Field>
        <div className="lg:col-span-2 flex items-center gap-[0.8rem]">
          <button type="submit" disabled={save.isPending || (allow === null && deny === null)} className="h-[2.2rem] rounded-[0.4rem] bg-brand-deep px-[1rem] text-[0.84rem] text-white hover:bg-brand disabled:opacity-40">
            {save.isPending ? t('Saving…') : t('Save rules')}
          </button>
          {msg && <p className={`text-[0.8rem] ${msg.ok ? 'text-green' : 'text-red'}`}>{msg.text}</p>}
        </div>
      </form>
      {guests.length > 0 && settings.encryption !== 'default' && settings.encryption !== 'off' && (
        <p className="mt-[0.8rem] max-w-[46rem] rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.8rem] py-[0.5rem] text-[0.8rem] text-amber">
          {t('Encryption is “{encryption}”, but guests can’t use encrypted sessions — {v2} won’t open for guests. Set encryption to Default in Settings, or remove guest access.', { encryption: settings.encryption, v2: guests.join(', ') })}
        </p>
      )}
      <h3 className="mt-[1.1rem] mb-[0.4rem] text-[0.88rem] font-semibold text-white">{t('Per share')}</h3>
      <table className="w-full max-w-[52rem] text-[0.82rem]">
        <thead>
          <tr className="border-b border-line text-left text-ink">
            <th className="pb-[0.35rem] font-normal">{t('Share')}</th>
            <th className="pb-[0.35rem] font-normal">{t('Guests')}</th>
            <th className="pb-[0.35rem] font-normal">{t('Allow')}</th>
            <th className="pb-[0.35rem] font-normal">{t('Deny')}</th>
            <th className="pb-[0.35rem] font-normal">{t('Hidden from others')}</th>
            <th><span className="sr-only">{t('Actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {shares.map((s) => (
            <tr key={s.name} className="h-[2.1rem] border-b border-line/50">
              <td className="text-white">{s.name}</td>
              <td className={s.guestOk ? 'text-amber' : 'text-ink'}>{s.guestOk ? t('Allowed') : t('No')}</td>
              <td className="text-ink">{s.hostsAllow || t('Any')}</td>
              <td className="text-ink">{s.hostsDeny || t('None')}</td>
              <td className="text-ink">{s.hideUnreadable ? t('Yes') : t('No')}</td>
              <td>
                <button type="button" onClick={() => onEditShare(s)} className="text-[0.8rem] text-link hover:underline">
                  {t('Edit')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
