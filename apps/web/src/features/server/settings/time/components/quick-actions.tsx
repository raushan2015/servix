// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Settings, Play, Info, FileText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Panel } from '../../components/panel';
import { Btn } from '../../components/btn';
import { useFeedback } from '../../use-feedback';
import { useSyncTime } from '../api/actions/use-sync-time';
import { useTimeOverview } from '../api/use-time-overview';
import type { TimeSyncOverview } from '@servix/types';
import { t } from '@/lib/i18n';

export function QuickActions({ data }: { data?: TimeSyncOverview }) {
  const fb = useFeedback();
  const router = useRouter();
  const sync = useSyncTime();
  const { refetch } = useTimeOverview();

  return (
    <Panel
      icon={Settings}
      title={t('Quick Actions')}
      subtitle={t('Common time synchronization tasks.')}
    >
      <div className="flex p-[0.8rem] gap-[0.5rem] flex-wrap">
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
        <Btn
          icon={<Info className="h-4 w-4" />}
          onClick={() => {
            void refetch();
            fb.setNotice(
              data
                ? t('{ntpStatus} — offset {timeOffset}{v3}', { ntpStatus: data.ntpStatus, timeOffset: data.timeOffset, v3: data.lastSync && data.lastSync !== 'Never' ? ` — last sync ${data.lastSync}` : '' })
                : t('Refreshing status…'),
            );
          }}
        >
          {t('Show Status')}
        </Btn>
        <Btn icon={<FileText className="h-4 w-4" />} onClick={() => router.push('/server/settings/logs')}>
          {t('View Service Logs')}
        </Btn>
        <Btn
          icon={<Settings className="h-4 w-4" />}
          onClick={() => router.push(data?.config?.configPath ? `/server/settings/configuration-files?path=${encodeURIComponent(data.config.configPath)}` : '/server/settings/configuration-files')}
        >
          {t('Open Configuration')}
        </Btn>
      </div>
    </Panel>
  );
}
