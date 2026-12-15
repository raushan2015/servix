// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostHistory, HostOverview } from '@servix/types';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/card';
import { StatusPill } from '@/components/status-pill';
import { ramGb, rate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { GaugeRingSvg } from './gauge-ring-svg';
import { SparklineSvg } from './sparkline-svg';

export interface ResourceCardsProps {
  overview: HostOverview;
  history?: HostHistory;
}

export function ResourceCards({ overview, history }: ResourceCardsProps) {
  const { cpu, memory, network } = overview;
  const pts = history?.points ?? [];
  const cpuSeries = pts.map((p) => p.cpu);
  const memSeries = pts.map((p) => p.mem);
  const rxSeries = pts.map((p) => p.rx);

  return (
    <View style={styles.stack}>
      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.infoCol}>
            <Text style={styles.cardTitle}>{t('Processor')}</Text>
            <Text style={styles.modelText} numberOfLines={1}>
              {cpu.model}
            </Text>
            <Text style={styles.metaText}>
              {t('{cores} cores · {threads} threads', { cores: cpu.cores, threads: cpu.threads })}
              {cpu.temperatureC != null ? ` · ${Math.round(cpu.temperatureC)}°C` : ''}
            </Text>
            <Text style={styles.metaText}>
              {t('Load')}: {(cpu.load ?? []).map((l) => l.toFixed(2)).join(' / ') || '—'}
            </Text>
          </View>
          <GaugeRingSvg pct={cpu.usagePct} color={colors.brand} label={t('Processor')} />
        </View>
        <SparklineSvg values={cpuSeries} max={100} color={colors.brand} label={t('CPU usage history')} />
      </Card>

      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.infoCol}>
            <Text style={styles.cardTitle}>{t('Memory')}</Text>
            <Text style={styles.modelText}>
              {ramGb(memory.used)} / {ramGb(memory.total)}
            </Text>
            <Text style={styles.metaText}>
              {t('Available')}: {ramGb(memory.available)}
              {memory.swapTotal > 0 ? ` · ${t('Swap')}: ${ramGb(memory.swapUsed)}/${ramGb(memory.swapTotal)}` : ''}
            </Text>
          </View>
          <GaugeRingSvg pct={memory.usedPct} color={colors.purple} label={t('Memory')} />
        </View>
        <SparklineSvg values={memSeries} max={100} color={colors.purple} label={t('Memory usage history')} />
      </Card>

      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.infoCol}>
            <Text style={styles.cardTitle}>{t('Network')}</Text>
            <Text style={styles.modelText}>
              {network?.iface ?? t('Interface')} {network?.ipv4 ? `(${network.ipv4})` : ''}
            </Text>
            <Text style={styles.metaText}>
              ↓ {rate(network?.rxRate ?? 0)} · ↑ {rate(network?.txRate ?? 0)}
            </Text>
          </View>
          <StatusPill
            label={network?.state === 'up' ? t('Connected') : t('Down')}
            tone={network?.state === 'up' ? 'success' : 'danger'}
          />
        </View>
        <SparklineSvg values={rxSeries} color={colors.cyan} label={t('Network traffic history')} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  infoCol: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  modelText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '500',
  },
  metaText: {
    color: colors.muted,
    fontSize: 10.5,
  },
});
