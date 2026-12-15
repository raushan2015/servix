// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostProcess, ProcessList, ProcessSignal } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

type SortKey = 'cpu' | 'mem' | 'pid';

export function ProcessesSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('accounts:manage');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('cpu');
  const [selected, setSelected] = useState<HostProcess | null>(null);
  const [confirmKill, setConfirmKill] = useState<ProcessSignal | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const procQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'processes'],
    queryFn: () => api<ProcessList>('/server/processes'),
    enabled: Boolean(serverId && canRead),
    refetchInterval: 10_000,
  });

  const signalMutation = useMutation({
    mutationFn: (body: { pids: number[]; signal: ProcessSignal }) =>
      api('/server/processes/signal', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: `PID ${body.pids.join(',')}`,
        remoteActionLabel: `Send SIG${body.signal} to PID ${body.pids.join(',')}`,
      }),
    onSuccess: (_res, vars) => {
      setConfirmKill(null);
      setSelected(null);
      setFeedback({
        tone: 'ok',
        text: t('Sent SIG{sig} to PID {pid}.', {
          sig: vars.signal,
          pid: vars.pids[0] ?? 0,
        }),
      });
      void invalidate(['server', scopeId, 'settings', 'processes']);
    },
    onError: (err) => {
      setConfirmKill(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Failed to signal process.'),
      });
    },
  });

  const data = procQuery.data;
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (data?.processes ?? []).filter((p) => {
      if (p.kernelThread && !q) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.command.toLowerCase().includes(q) ||
        p.user.toLowerCase().includes(q) ||
        String(p.pid).includes(q)
      );
    });
    return [...list]
      .sort((a, b) => {
        if (sortBy === 'mem') return b.memPct - a.memPct;
        if (sortBy === 'pid') return a.pid - b.pid;
        return b.cpuPct - a.cpuPct;
      })
      .slice(0, 60);
  }, [data?.processes, search, sortBy]);

  return (
    <SettingsSectionShell
      loading={procQuery.isPending && !data}
      error={procQuery.isError && !data ? procQuery.error : null}
      onRetry={() => void procQuery.refetch()}
      refreshing={procQuery.isRefetching}
      onRefresh={() => void procQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Total'), value: String(data.counts.total) },
              { label: t('Running'), value: String(data.counts.running), tone: 'ok' },
              {
                label: t('Zombie'),
                value: String(data.counts.zombie),
                tone: data.counts.zombie > 0 ? 'warn' : 'default',
              },
            ]}
          />

          <TextField
            placeholder={t('Filter by name, PID, user, or command…')}
            value={search}
            onChangeText={setSearch}
          />

          <FilterPills<SortKey>
            value={sortBy}
            onChange={setSortBy}
            options={[
              { key: 'cpu', label: t('Top CPU') },
              { key: 'mem', label: t('Top Memory') },
              { key: 'pid', label: 'PID' },
            ]}
          />

          <Card padded={false}>
            {visible.map((p, idx) => (
              <ListRow
                key={p.pid}
                title={`${p.name} (PID ${p.pid})`}
                subtitle={`${p.user} · CPU ${p.cpuPct.toFixed(1)}% · RAM ${p.memPct.toFixed(1)}% (${bytes(p.rss)})`}
                trailing={<StatusPill label={p.state} tone={p.state === 'R' ? 'success' : 'neutral'} />}
                borderBottom={idx < visible.length - 1}
                onPress={() => setSelected(p)}
              />
            ))}
          </Card>
        </>
      ) : null}

      <Sheet
        visible={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.name} (PID ${selected.pid})` : t('Process')}
      >
        {selected ? (
          <View style={sectionStyles.sheetStack}>
            <Card padded={false}>
              <ListRow title={t('User')} subtitle={selected.user} borderBottom />
              <ListRow title="CPU / RAM" subtitle={`${selected.cpuPct.toFixed(1)}% · ${bytes(selected.rss)}`} borderBottom />
              <ListRow title={t('Threads / Nice')} subtitle={`${selected.threads} · nice ${selected.nice}`} borderBottom />
              <ListRow title={t('Command')} subtitle={selected.command || selected.name} />
            </Card>
            {canManage && selected.pid > 1 ? (
              <View style={sectionStyles.rowActions}>
                <Button
                  label="SIGTERM"
                  size="sm"
                  variant="secondary"
                  onPress={() => setConfirmKill('TERM')}
                />
                <Button
                  label="SIGKILL"
                  size="sm"
                  variant="danger"
                  onPress={() => setConfirmKill('KILL')}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={Boolean(confirmKill && selected)}
        title={t('Signal process?')}
        message={t('Send SIG{sig} to {name} (PID {pid})?', {
          sig: confirmKill ?? 'TERM',
          name: selected?.name ?? '',
          pid: selected?.pid ?? 0,
        })}
        confirmLabel={t('Send Signal')}
        danger
        loading={signalMutation.isPending}
        onCancel={() => setConfirmKill(null)}
        onConfirm={() => {
          if (selected && confirmKill) {
            signalMutation.mutate({ pids: [selected.pid], signal: confirmKill });
          }
        }}
      />
    </SettingsSectionShell>
  );
}
