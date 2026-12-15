// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostOverview } from '@servix/types';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { StatusPill } from '@/components/status-pill';
import { hhmm, uptimeLong } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';

export interface SystemSummaryCardProps {
  overview: HostOverview;
  onRefresh: () => void;
  refreshing: boolean;
  lastUpdatedAt?: number;
  readOnly?: boolean;
}

export function SystemSummaryCard({
  overview,
  onRefresh,
  refreshing,
  lastUpdatedAt,
  readOnly = false,
}: SystemSummaryCardProps) {
  const { system, board, gpus } = overview;
  const primaryGpu = gpus?.[0];
  const gpuSummary = primaryGpu
    ? `${primaryGpu.model}${primaryGpu.utilizationPct != null ? ` · ${primaryGpu.utilizationPct}%` : ''}`
    : t('Unavailable');

  return (
    <Card style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titles}>
          <Text style={styles.hostname}>{system.hostname}</Text>
          <Text style={styles.osText}>
            {system.osName} · {system.arch}
          </Text>
        </View>
        <StatusPill label={t('Online')} tone="success" />
      </View>

      <View style={styles.grid}>
        <View style={styles.cell}>
          <Text style={styles.label}>{t('Uptime')}</Text>
          <Text style={styles.value}>{uptimeLong(system.uptimeSeconds)}</Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.label}>{t('IP Address')}</Text>
          <Text style={styles.value}>{system.primaryIp ?? '—'}</Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.label}>{t('Kernel')}</Text>
          <Text style={styles.value}>{system.kernel}</Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.label}>{t('Platform')}</Text>
          <Text style={styles.value}>
            {board.manufacturer ? `${board.manufacturer} ${board.model ?? ''}`.trim() : system.platform}
          </Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.label}>{t('GPU')}</Text>
          <Text style={styles.value} numberOfLines={1}>
            {gpuSummary}
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.agentText}>
          {t('Agent {version}', { version: overview.agentVersion })}
          {lastUpdatedAt ? ` · ${t('Updated {time}', { time: hhmm(new Date(lastUpdatedAt).toISOString()) })}` : ''}
        </Text>
        {!readOnly ? (
          <Button
            label={refreshing ? t('Refreshing…') : t('Refresh Metrics')}
            variant="secondary"
            size="sm"
            loading={refreshing}
            onPress={onRefresh}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titles: {
    flex: 1,
  },
  hostname: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  osText: {
    color: colors.ink2,
    fontSize: 11,
    marginTop: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: {
    minWidth: '45%',
    flex: 1,
  },
  label: {
    color: colors.muted,
    fontSize: 10.5,
  },
  value: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  agentText: {
    color: colors.muted,
    fontSize: 12,
  },
});
