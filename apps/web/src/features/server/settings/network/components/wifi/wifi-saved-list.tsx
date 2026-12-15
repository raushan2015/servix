// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { WifiSaved } from '@servix/types';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../../components/btn';
import { useFeedback } from '../../../use-feedback';
import { useForgetWifi } from '../../api/actions/use-forget-wifi';
import { useSetWifiAutoconnect } from '../../api/actions/use-set-wifi-autoconnect';
import { t } from '@/lib/i18n';

/** Networks the server remembers: whether each is joined by itself, and a way to forget it. */
export function WifiSavedList({ saved, canManage }: { saved: WifiSaved[]; canManage: boolean }) {
  const fb = useFeedback();
  const forget = useForgetWifi();
  const auto = useSetWifiAutoconnect();
  const report = (fallback: string) => (e: Error) => {
    if (e.message !== 'Cancelled') fb.setError(e.message || fallback);
  };
  if (!saved.length) return null;
  return (
    <div>
      <p className="mb-[0.35rem] text-[0.76rem] font-medium text-white">{t('Saved networks')}</p>
      <div className="rounded-[0.35rem] border border-line">
        {saved.map((s) => (
          <div key={s.uuid} className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.4rem] text-[0.76rem] last:border-0">
            <span className="min-w-0 flex-1 truncate text-white">{s.ssid}</span>
            <span className="text-[0.72rem] text-ink-2">{s.activeOn ? t('In use on {activeOn}', { activeOn: s.activeOn }) : t('Not in use')}</span>
            <span className="inline-flex items-center gap-[0.4rem] text-[0.72rem] text-ink-2">
              {t('Join automatically')}
              <Toggle
                label={t('Join {ssid} automatically', { ssid: s.ssid })}
                checked={s.autoconnect}
                disabled={!canManage || auto.isPending}
                onChange={(v) => void auto.mutateAsync({ uuid: s.uuid, ssid: s.ssid, autoconnect: v }).then(() => fb.setNotice(v ? t('{ssid} is joined by itself when in range', { ssid: s.ssid }) : t('{ssid} is only joined when asked', { ssid: s.ssid }))).catch(report(t('The setting could not be changed')))}
              />
            </span>
            <Btn size="xs" variant="danger" disabled={!canManage || forget.isPending} onClick={() => forget.mutateAsync({ uuid: s.uuid, ssid: s.ssid }).then(() => fb.setNotice(t('{ssid} and its password were forgotten', { ssid: s.ssid }))).catch(report(t('The network could not be forgotten')))}>
              {t('Forget')}
            </Btn>
          </div>
        ))}
      </div>
    </div>
  );
}
