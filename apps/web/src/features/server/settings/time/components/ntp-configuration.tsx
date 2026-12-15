// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Settings, Play, RotateCcw, Check } from 'lucide-react';
import { useState } from 'react';
import { Panel } from '../../components/panel';
import { Toggle } from '@/components/form/toggle';
import { TextArea } from '@/components/form/fields';
import { Btn } from '../../components/btn';
import { useFeedback } from '../../use-feedback';
import type { TimeSyncOverview } from '@servix/types';
import { useSetNtpEnabled } from '../api/actions/use-set-ntp-enabled';
import { useSetNtpServers } from '../api/actions/use-set-ntp-servers';
import { useSyncTime } from '../api/actions/use-sync-time';
import { useTimeOverview } from '../api/use-time-overview';
import { t } from '@/lib/i18n';

export function NtpConfiguration({ config }: { config?: TimeSyncOverview['config'] }) {
  const fb = useFeedback();
  const [servers, setServers] = useState<string | null>(null);
  const setEnabled = useSetNtpEnabled();
  const setServersM = useSetNtpServers();
  const sync = useSyncTime();

  if (!config) return null;

  const dirty = servers != null && servers.trim() !== config.servers.join('\n').trim();
  const applyServers = async (list: string[]) => {
    try {
      await setServersM.mutateAsync({ servers: list.map((s) => ({ address: s, enabled: true })) });
      fb.setNotice(t('NTP servers saved'));
    } catch (e) {
      fb.setError((e as Error).message || t('Could not save NTP servers'));
    }
  };

  return (
    <Panel
      icon={Settings}
      title={t('NTP Configuration')}
      subtitle={t('Configure time synchronization settings for your server.')}
    >
      <div className="flex flex-col p-[0.8rem] gap-[1.2rem]">
        {/* Time Synchronization Toggle */}
        <div className="flex items-start gap-4">
          <div className="w-[12rem] max-lg:max-w-full shrink-0 text-[0.85rem] text-ink">{t('Time Synchronization')}</div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <Toggle
                checked={config.enabled}
                onChange={(on: boolean) => {
                  setEnabled.mutate(
                    { enabled: on },
                    {
                      onSuccess: () => fb.setNotice(on ? t('Time synchronization enabled') : t('Time synchronization disabled')),
                      onError: (e: Error) => fb.setError(e.message || t('Could not change the setting')),
                    },
                  );
                }}
                label={t('Time Synchronization')}
              />
              <span className={config.enabled ? 'text-green font-medium' : 'text-ink-2'}>{config.enabled ? t('Enabled') : t('Disabled')}</span>
            </div>
            <span className="text-[0.72rem] text-ink-2">{t('Automatically synchronize time with the configured NTP servers ({v1}).', { v1: config.syncInterval.toLowerCase() })}</span>
          </div>
        </div>

        {/* NTP Servers TextArea */}
        <div className="flex items-start gap-4">
          <div className="w-[12rem] max-lg:max-w-full shrink-0 text-[0.85rem] text-ink">{t('NTP Servers')}</div>
          <div className="flex w-full flex-col gap-1">
            <TextArea
              className="font-mono text-[0.75rem]"
              defaultValue={config.servers.join('\n')}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setServers(e.target.value)}
              rows={4}
            />
            <span className="text-[0.72rem] text-ink-2">{t('One server per line (host name or IP). Current daemon:')} {config.configPath ?? 'auto-detected'}.</span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-4">
          <Btn
            icon={<Play className="h-4 w-4" />}
            onClick={() =>
              sync.mutate(undefined, {
                onSuccess: () => fb.setNotice(t('Synchronization started')),
                onError: (e: Error) => fb.setError(e.message || t('Could not synchronize now')),
              })
            }
          >
            {t('Synchronize Now')}
          </Btn>
          <div className="flex items-center gap-2">
            <Btn
              icon={<RotateCcw className="h-4 w-4" />}
              onClick={() => applyServers(config.defaults)}
              disabled={!config.defaults.length}
            >
              {t('Reset to Defaults')}
            </Btn>
            <Btn
              variant="primary"
              icon={<Check className="h-4 w-4" />}
              disabled={!dirty}
              onClick={() => applyServers((servers ?? '').split('\n').map((s) => s.trim()).filter(Boolean))}
            >
              {t('Apply Changes')}
            </Btn>
          </div>
        </div>
      </div>
    </Panel>
  );
}
