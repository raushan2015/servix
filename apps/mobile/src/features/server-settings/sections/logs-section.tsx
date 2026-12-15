// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogLevel, LogQueryResult, LogSource, LogStats } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/card';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { qs } from '@/lib/query-keys';
import { colors } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function LogsSection({ serverId }: { serverId: string }) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const [sourceId, setSourceId] = useState<string>('journal');
  const [level, setLevel] = useState<'all' | LogLevel>('all');
  const [search, setSearch] = useState('');

  const sourcesQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'logs', 'sources'],
    queryFn: () => api<LogSource[]>('/server/logs/sources'),
    enabled: Boolean(serverId && canRead),
  });
  const statsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'logs', 'stats'],
    queryFn: () => api<LogStats>('/server/logs/stats'),
    enabled: Boolean(serverId && canRead),
  });
  const entriesQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'logs', 'entries', sourceId, level, search],
    queryFn: () =>
      api<LogQueryResult>(
        `/server/logs/entries${qs({
          source: sourceId,
          level: level === 'all' ? undefined : level,
          q: search.trim() || undefined,
          limit: 120,
        })}`,
      ),
    enabled: Boolean(serverId && canRead),
  });

  const sources = sourcesQuery.data ?? [];
  const stats = statsQuery.data;
  const entries = entriesQuery.data?.entries ?? [];

  return (
    <SettingsSectionShell
      loading={sourcesQuery.isPending && !sourcesQuery.data}
      error={entriesQuery.isError && !entriesQuery.data ? entriesQuery.error : null}
      onRetry={() => void entriesQuery.refetch()}
      refreshing={entriesQuery.isRefetching}
      onRefresh={() => {
        void statsQuery.refetch();
        void entriesQuery.refetch();
      }}
    >
      {stats ? (
        <StatMiniGrid
          items={[
            { label: t('24h Total'), value: String(stats.total) },
            {
              label: t('Errors'),
              value: String(stats.levels.error + stats.levels.critical),
              tone: stats.levels.error + stats.levels.critical > 0 ? 'error' : 'ok',
            },
            {
              label: t('Warnings'),
              value: String(stats.levels.warning),
              tone: stats.levels.warning > 0 ? 'warn' : 'default',
            },
          ]}
        />
      ) : null}

      {sources.length > 0 ? (
        <FilterPills<string>
          value={sourceId}
          onChange={setSourceId}
          options={sources.slice(0, 12).map((s) => ({ key: s.id, label: s.label }))}
        />
      ) : null}

      <FilterPills<'all' | LogLevel>
        value={level}
        onChange={setLevel}
        options={[
          { key: 'all', label: t('All') },
          { key: 'error', label: t('Error') },
          { key: 'warning', label: t('Warning') },
          { key: 'info', label: t('Info') },
        ]}
      />

      <TextField
        placeholder={t('Search log messages…')}
        value={search}
        onChangeText={setSearch}
      />

      <Card style={sectionStyles.cardPad}>
        {entries.length === 0 ? (
          <Text style={sectionStyles.mutedText}>{t('No matching log entries.')}</Text>
        ) : (
          entries.slice(0, 80).map((entry) => {
            const tone =
              entry.level === 'error' || entry.level === 'critical'
                ? 'danger'
                : entry.level === 'warning'
                  ? 'warning'
                  : 'neutral';
            return (
              <View
                key={entry.id}
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                  paddingBottom: 6,
                  marginBottom: 6,
                  gap: 3,
                }}
              >
                <View style={sectionStyles.rowActions}>
                  <StatusPill label={entry.level.toUpperCase()} tone={tone} />
                  <Text style={sectionStyles.mutedText} numberOfLines={1}>
                    {entry.service} · {entry.at ? entry.at.slice(11, 19) : ''}
                  </Text>
                </View>
                <Text style={sectionStyles.monoText}>{entry.message}</Text>
              </View>
            );
          })
        )}
      </Card>
    </SettingsSectionShell>
  );
}
