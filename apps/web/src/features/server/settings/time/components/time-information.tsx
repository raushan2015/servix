// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Panel } from '../../components/panel';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import type { TimeSyncOverview } from '@servix/types';
import { ReactNode } from 'react';
import { useFeedback } from '../../use-feedback';
import { useSetTimeZone } from '../api/actions/use-set-time-zone';
import { useTimeZones } from '../api/queries';
import { t } from '@/lib/i18n';

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[12rem_minmax(0,1fr)] items-center border-b border-line-soft py-[0.4rem] text-[0.76rem] last:border-0">
      <span className="text-ink">{k}</span>
      <span className="flex min-w-0 items-center justify-between text-white">{children}</span>
    </div>
  );
}

export function TimeInformation({ data, openPicker = 0 }: { data?: TimeSyncOverview; openPicker?: number }) {
  const fb = useFeedback();
  const zones = useTimeZones();
  const setZone = useSetTimeZone();
  /** The zone picked while "Change" is open, else null. */
  const [picked, setPicked] = useState<string | null>(null);
  const row = useRef<HTMLDivElement>(null);
  // "Asia/Tokyo (JST)" → the zone name.
  const current = data?.timezoneShort.split(' ')[0] ?? '';
  // "Change Time Zone" in the summary cards opens the same picker and brings it into view.
  useEffect(() => {
    if (!openPicker || !current) return;
    setPicked(current);
    row.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new click opens it
  }, [openPicker]);
  if (!data) return null;
  const apply = () => {
    if (!picked || picked === current) return setPicked(null);
    setZone.mutate(
      { timeZone: picked },
      {
        onSuccess: () => {
          fb.setNotice(t('Time zone set to {picked}', { picked }));
          setPicked(null);
        },
        onError: (e: Error) => fb.setError(e.message || t('Could not change the time zone')),
      },
    );
  };

  return (
    <Panel
      icon={Clock}
      title={t('Time Information')}
      subtitle={t('Detailed information about system time and synchronization.')}
    >
      <div className="flex flex-col p-[0.8rem]">
        <div className="flex flex-col">
          <Row k="System Time">{data.systemTime}</Row>
          <Row k="Hardware Clock (RTC)">{data.details.rtcTime}</Row>
          <div ref={row} />
          <Row k="Time Zone">
            {picked == null ? (
              <>
                {data.timezoneFull}
                <Btn size="xs" onClick={() => setPicked(current)}>{t('Change')}</Btn>
              </>
            ) : (
              <>
                <select
                  aria-label={t('Time zone')}
                  autoFocus
                  value={picked}
                  onChange={(e) => setPicked(e.target.value)}
                  className="h-[1.6rem] min-w-0 flex-1 rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.5rem] text-[0.74rem] text-white"
                >
                  {!(zones.data ?? []).includes(picked) && <option value={picked}>{picked}</option>}
                  {(zones.data ?? []).map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
                <span className="ml-2 flex shrink-0 gap-1">
                  <Btn size="xs" variant="primary" disabled={setZone.isPending || picked === current} onClick={apply}>
                    {setZone.isPending ? '…' : t('Apply')}
                  </Btn>
                  <Btn size="xs" onClick={() => setPicked(null)}>{t('Cancel')}</Btn>
                </span>
              </>
            )}
          </Row>
          <Row k="NTP Service">
            {data.details.ntpService}
            <StatusDot tone={data.details.ntpServiceActive ? 'green' : 'red'}>
              {data.details.ntpServiceActive ? t('Active') : t('Inactive')}
            </StatusDot>
          </Row>
          <Row k="Last Synchronization">
            {/* The mockup shows "1 minute ago (Sep 22, 2026 10:23:21)" but data just has "1 minute ago" or similar. We can compose it if available, or just render lastSync */}
            {data.lastSync}
          </Row>
          <Row k="Next Synchronization">{data.nextSync}</Row>
          <Row k="System Uptime">{data.details.uptime}</Row>
        </div>
      </div>
    </Panel>
  );
}
