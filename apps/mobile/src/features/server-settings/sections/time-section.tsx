// Author: RAUSHAN KUMAR CHAUDHARY
import type { TimeSettings, TimeSyncOverview } from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function TimeSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const { scopeId, api, can } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [tzSheetOpen, setTzSheetOpen] = useState(false);
  const [tzSearch, setTzSearch] = useState('');

  const timeQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'time'],
    queryFn: () => api<TimeSettings>('/server/time'),
    enabled: Boolean(serverId && canRead),
  });
  const overviewQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'time', 'overview'],
    queryFn: () => api<TimeSyncOverview>('/server/time/overview'),
    enabled: Boolean(serverId && canRead),
  });
  const zonesQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'time', 'zones'],
    queryFn: () => api<string[]>('/server/time/zones'),
    enabled: tzSheetOpen && canRead,
  });

  const syncNow = useMutation({
    mutationFn: () =>
      api('/server/time/sync', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Synchronize system clock via NTP',
      }),
    onSuccess: async () => {
      setFeedback({ tone: 'ok', text: t('Clock synchronized with NTP.') });
      await qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'time'] });
      await qc.refetchQueries({ queryKey: ['server', scopeId, 'settings', 'time'], type: 'active' });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('NTP sync failed.'),
      }),
  });

  const toggleNtp = useMutation({
    mutationFn: (enabled: boolean) =>
      api('/server/time/ntp', {
        method: 'POST',
        body: JSON.stringify({ enabled }),
        requiresStepUp: true,
        targetResource: 'ntp',
        remoteActionLabel: `${enabled ? 'Enable' : 'Disable'} NTP synchronization`,
      }),
    onSuccess: async (_res, enabled) => {
      qc.setQueryData<TimeSettings | undefined>(
        ['server', scopeId, 'settings', 'time'],
        (prev) => (prev ? { ...prev, ntpEnabled: enabled } : prev),
      );
      setFeedback({ tone: 'ok', text: t('NTP synchronization updated.') });
      await qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'time'] });
      await qc.refetchQueries({ queryKey: ['server', scopeId, 'settings', 'time'], type: 'active' });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update NTP.'),
      }),
  });

  const setZone = useMutation({
    mutationFn: (timeZone: string) =>
      api('/server/time/zone', {
        method: 'POST',
        body: JSON.stringify({ timeZone }),
        requiresStepUp: true,
        targetResource: timeZone,
        remoteActionLabel: `Set time zone to ${timeZone}`,
      }),
    onSuccess: async (_res, tz) => {
      qc.setQueryData<TimeSettings | undefined>(
        ['server', scopeId, 'settings', 'time'],
        (prev) => (prev ? { ...prev, timeZone: tz } : prev),
      );
      setTzSheetOpen(false);
      setFeedback({ tone: 'ok', text: t('Time zone changed to {tz}.', { tz }) });
      await qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'time'] });
      await qc.refetchQueries({ queryKey: ['server', scopeId, 'settings', 'time'], type: 'active' });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not change time zone.'),
      }),
  });

  const time = timeQuery.data;
  const overview = overviewQuery.data;
  const filteredZones = useMemo(() => {
    const q = tzSearch.trim().toLowerCase();
    const list = zonesQuery.data ?? [];
    return (q ? list.filter((z) => z.toLowerCase().includes(q)) : list).slice(0, 40);
  }, [tzSearch, zonesQuery.data]);

  return (
    <SettingsSectionShell
      loading={timeQuery.isPending && !time}
      error={timeQuery.isError && !time ? timeQuery.error : null}
      onRetry={() => void timeQuery.refetch()}
      refreshing={timeQuery.isRefetching}
      onRefresh={() => {
        void timeQuery.refetch();
        void overviewQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {time ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Time Zone'), value: time.timeZone },
              { label: 'UTC', value: time.utcOffset || 'UTC' },
              {
                label: t('NTP Status'),
                value: time.synchronized ? t('Synced') : t('Unsynced'),
                tone: time.synchronized ? 'ok' : 'warn',
              },
            ]}
          />

          <Card style={sectionStyles.cardPad}>
            <View style={sectionStyles.rowActions}>
              {canManage ? (
                <>
                  <Button
                    label={t('Sync Now')}
                    size="sm"
                    loading={syncNow.isPending}
                    onPress={() => syncNow.mutate()}
                  />
                  <Button
                    label={t('Change Time Zone')}
                    size="sm"
                    variant="secondary"
                    onPress={() => setTzSheetOpen(true)}
                  />
                </>
              ) : null}
            </View>
            {canManage && time.ntpEnabled != null ? (
              <Switch
                label={t('Automatic NTP Sync')}
                description={time.ntpService ?? t('Network time synchronization')}
                value={time.ntpEnabled}
                onValueChange={(next) => toggleNtp.mutate(next)}
              />
            ) : null}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Clock Details')}</Text>
            </View>
            <ListRow title={t('Server Clock')} subtitle={overview?.systemTime || time.now} borderBottom />
            <ListRow title={t('NTP Daemon')} subtitle={time.ntpService ?? '—'} borderBottom />
            <ListRow title={t('Offset')} subtitle={overview?.timeOffset ?? (time.offsetMs != null ? `${time.offsetMs} ms` : '—')} borderBottom />
            <ListRow title={t('RTC Clock')} subtitle={time.rtc ?? overview?.details.rtcTime ?? '—'} />
          </Card>

          {overview && overview.ntpServers.length > 0 ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('NTP Servers')}</Text>
              </View>
              {overview.ntpServers.map((s, idx) => (
                <ListRow
                  key={`${s.address}-${idx}`}
                  title={s.address}
                  subtitle={`Stratum ${s.stratum} · ${s.offset}`}
                  trailing={
                    <StatusPill
                      label={s.status}
                      tone={s.status === 'Online' ? 'success' : 'neutral'}
                    />
                  }
                  borderBottom={idx < overview.ntpServers.length - 1}
                />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={tzSheetOpen}
        onClose={() => setTzSheetOpen(false)}
        title={t('Select Time Zone')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            placeholder={t('Search (e.g. Asia/Tokyo, UTC, America/New_York)…')}
            value={tzSearch}
            onChangeText={setTzSearch}
          />
          <Card padded={false}>
            {filteredZones.map((z, idx) => (
              <ListRow
                key={z}
                title={z}
                borderBottom={idx < filteredZones.length - 1}
                onPress={() => setZone.mutate(z)}
              />
            ))}
          </Card>
        </View>
      </Sheet>
    </SettingsSectionShell>
  );
}
