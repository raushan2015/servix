// Author: RAUSHAN KUMAR CHAUDHARY
import { StatTile } from '../../components/stat-tile';
import { Clock, RefreshCw, BarChart2, Globe } from 'lucide-react';
import type { TimeSyncOverview } from '@servix/types';
import { Btn } from '../../components/btn';
import { t } from '@/lib/i18n';

export function TimeSummaryCards({ data, onChangeZone }: { data?: TimeSyncOverview; onChangeZone?: () => void }) {
  if (!data) return null;

  return (
    <>
      <StatTile
        icon={Clock}
        tone="blue"
        label={t('Current System Time')}
        value={data.systemTime}
        sub={
          <div className="flex flex-col">
            <span>{data.timezoneFull}</span>
            <span className="text-brand-2">{data.dateFull}</span>
          </div>
        }
      />
      <StatTile
        icon={RefreshCw}
        tone={data.ntpStatus === 'Synchronized' ? 'green' : 'amber'}
        label={t('NTP Status')}
        value={<span className={data.ntpStatus === 'Synchronized' ? 'text-green' : 'text-amber'}>{data.ntpStatus}</span>}
        sub={
          <div className="flex flex-col">
            <span>{t('Last sync: {lastSync}', { lastSync: data.lastSync })}</span>
            <span>{t('Next sync: {nextSync}', { nextSync: data.nextSync })}</span>
          </div>
        }
      />
      <StatTile
        icon={BarChart2}
        tone="blue"
        label={t('Time Offset')}
        value={data.timeOffset}
        sub={
          <div className="flex flex-col">
            <span>{t('Difference from server')}</span>
            <span className="text-brand-2">{data.offsetStatus}</span>
          </div>
        }
      />
      <StatTile
        icon={Globe}
        tone="blue"
        label={t('Time Zone')}
        value={data.timezoneShort}
        sub={data.utcOffset}
        extra={
          <Btn size="xs" variant="outline" onClick={onChangeZone}>
            {t('Change Time Zone')}
          </Btn>
        }
      />
    </>
  );
}
