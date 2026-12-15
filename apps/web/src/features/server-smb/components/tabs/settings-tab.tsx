// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGlobalSettings, SmbService } from '@servix/types';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useSmbService } from '../../api/actions/use-smb-service';
import { useUpdateSmbSettings } from '../../api/actions/use-update-smb-settings';
import { t } from '@/lib/i18n';

/** Server-wide Samba settings and the service itself. */
export function SettingsTab({ settings, service, onExport, onImport }: { settings?: SmbGlobalSettings; service: SmbService; onExport: () => void; onImport: () => void }) {
  const save = useUpdateSmbSettings();
  const svc = useSmbService();
  const [draft, setDraft] = useState<SmbGlobalSettings | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  if (!settings) return <p className="px-[0.95rem] text-[0.84rem] text-ink-2">{t('Loading…')}</p>;
  const s = draft ?? settings;
  const set = <K extends keyof SmbGlobalSettings>(k: K, v: SmbGlobalSettings[K]) => setDraft({ ...s, [k]: v });
  const act = async (p: Promise<unknown>, ok: string) => {
    setMsg(undefined);
    try {
      await p;
      setMsg({ ok: true, text: ok });
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setMsg({ ok: false, text: e.message });
    }
  };
  const sbtn = 'h-[2.1rem] rounded-[0.4rem] border border-line-strong px-[0.9rem] text-[0.82rem] text-ink hover:border-brand/60 disabled:opacity-40';
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-[0.95rem] pb-[0.8rem]">
      <div className="mb-[0.9rem] flex flex-wrap items-center gap-[0.5rem] text-[0.82rem] text-ink">
        <span className="mr-[0.4rem]">
          {t('Samba')} {service.version} · {service.running ? <span className="text-green">{t('running')}</span> : <span className="text-amber">{t('stopped')}</span>} · {service.configPath}
        </span>
        {!service.running && (
          <button type="button" className={sbtn} disabled={svc.isPending} onClick={() => void act(svc.mutateAsync({ action: 'start' }), t('Samba started.'))}>
            {t('Start')}
          </button>
        )}
        {service.running && (
          <>
            <button type="button" className={sbtn} disabled={svc.isPending} onClick={() => void act(svc.mutateAsync({ action: 'restart' }), t('Samba restarted.'))}>
              {t('Restart')}
            </button>
            <button type="button" className={sbtn} disabled={svc.isPending} onClick={() => setConfirmStop(true)}>
              {t('Stop')}
            </button>
          </>
        )}
        <button type="button" className={sbtn} onClick={onExport}>
          {t('Export smb.conf')}
        </button>
        <button type="button" className={sbtn} onClick={onImport}>
          {t('Import smb.conf')}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void act(
            save.mutateAsync(s).then(() => setDraft(null)),
            t('Saved — Samba reloaded.'),
          );
        }}
        className="grid max-w-[46rem] grid-cols-2 gap-[0.8rem]"
      >
        <Field label={t('Workgroup')}>
          <TextInput value={s.workgroup} maxLength={15} onChange={(e) => set('workgroup', e.target.value.toUpperCase())} />
        </Field>
        <Field label={t('Server name (NetBIOS)')} hint={t('Empty = the host name.')}>
          <TextInput value={s.netbiosName} maxLength={15} onChange={(e) => set('netbiosName', e.target.value)} placeholder={t('Host name')} />
        </Field>
        <Field label={t('Description')}>
          <TextInput value={s.serverString} maxLength={100} onChange={(e) => set('serverString', e.target.value)} />
        </Field>
        <Field label={t('Lowest protocol')} hint={t('SMB2_10 or newer is recommended; NT1 (SMB1) is insecure.')}>
          <SelectInput value={s.minProtocol} onChange={(e) => set('minProtocol', e.target.value as SmbGlobalSettings['minProtocol'])}>
            {['NT1', 'SMB2_02', 'SMB2_10', 'SMB3', 'SMB3_11'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Encryption')} hint={t('Required blocks older clients and guests.')}>
          <SelectInput value={s.encryption} onChange={(e) => set('encryption', e.target.value as SmbGlobalSettings['encryption'])}>
            <option value="default">{t('Default (client decides)')}</option>
            <option value="desired">{t('Desired')}</option>
            <option value="required">{t('Required')}</option>
            <option value="off">{t('Off')}</option>
          </SelectInput>
        </Field>
        <Field label={t('Log level')} hint={t('0 = errors only … 10 = debug.')}>
          <SelectInput value={String(s.logLevel)} onChange={(e) => set('logLevel', Number(e.target.value))}>
            {[0, 1, 2, 3, 5, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </SelectInput>
        </Field>
        <label className="lg:col-span-2 flex items-center gap-[0.5rem] text-[0.84rem] text-ink">
          <input type="checkbox" checked={s.guestAccess} onChange={(e) => set('guestAccess', e.target.checked)} /> {t('Unknown usernames become guests (needed for guest shares)')}
        </label>
        <div className="lg:col-span-2 flex items-center gap-[0.8rem]">
          <button type="submit" disabled={!draft || save.isPending} className="h-[2.2rem] rounded-[0.4rem] bg-brand-deep px-[1rem] text-[0.84rem] text-white hover:bg-brand disabled:opacity-40">
            {save.isPending ? t('Saving…') : t('Save settings')}
          </button>
          {msg && <p className={`text-[0.8rem] ${msg.ok ? 'text-green' : 'text-red'}`}>{msg.text}</p>}
        </div>
      </form>
      {confirmStop && (
        <ConfirmDialog
          title={t('Stop')}
          body={t('Stop Samba? Everyone connected is disconnected.')}
          confirm={t('Stop')}
          onConfirm={() => act(svc.mutateAsync({ action: 'stop' }), t('Samba stopped.'))}
          onClose={() => setConfirmStop(false)}
        />
      )}
    </div>
  );
}
