// Author: RAUSHAN KUMAR CHAUDHARY
import type { HistoryWindow } from '@servix/types';
import React, { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { hhmm } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';

export interface TimeSeriesLine {
  key: string;
  color: string;
  values: number[];
  area?: boolean;
}

export interface TimeSeriesSvgProps {
  times: string[];
  series: TimeSeriesLine[];
  max: number;
  yLabel: (v: number) => string;
  label: string;
  height?: number;
  window?: HistoryWindow;
}

function formatAxisTick(iso: string, showDate: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  if (!showDate) return hhmm(iso);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${hhmm(iso)}`;
}

/**
 * Multi-series line/area chart over time drawn with `react-native-svg`,
 * matching `apps/web/src/components/charts/time-series.tsx`.
 */
export function TimeSeriesSvg({
  times,
  series,
  max,
  yLabel,
  label,
  height = 140,
  window,
}: TimeSeriesSvgProps) {
  const id = useId();
  const n = Math.max(times.length - 1, 1);
  const x = (i: number) => (i / n) * 100;
  const y = (v: number) => 100 - Math.min(1, v / (max || 1)) * 100;

  const firstTime = times[0];
  const midTime = times[Math.floor(times.length / 2)];
  const lastTime = times[times.length - 1];
  const spanHours =
    firstTime && lastTime
      ? Math.max(0, (new Date(lastTime).getTime() - new Date(firstTime).getTime()) / 3_600_000)
      : 0;
  const showDate = window === '7d' || spanHours >= 24;

  return (
    <View accessibilityLabel={label} style={styles.container}>
      <View style={styles.yLabels}>
        <Text style={styles.tickText}>{yLabel(max)}</Text>
        <Text style={styles.tickText}>{yLabel(max * 0.5)}</Text>
        <Text style={styles.tickText}>{yLabel(0)}</Text>
      </View>

      <View style={styles.chartColumn}>
        <View style={{ height, width: '100%' }}>
          <Svg width="100%" height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              {series.map((s) => (
                <LinearGradient key={s.key} id={`ts-${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={s.color} stopOpacity="0.35" />
                  <Stop offset="100%" stopColor={s.color} stopOpacity="0" />
                </LinearGradient>
              ))}
            </Defs>
            <Line x1="0" y1="0" x2="100" y2="0" stroke={colors.lineSoft} strokeWidth="0.8" />
            <Line x1="0" y1="50" x2="100" y2="50" stroke={colors.lineSoft} strokeWidth="0.8" />
            <Line x1="0" y1="100" x2="100" y2="100" stroke={colors.lineSoft} strokeWidth="0.8" />
            {series.map((s) => {
              if (s.values.length < 2) return null;
              const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
              return (
                <G key={s.key}>
                  {s.area ? <Path d={`${d} L100,100 L0,100 Z`} fill={`url(#ts-${id}-${s.key})`} /> : null}
                  <Path d={d} fill="none" stroke={s.color} strokeWidth="2" />
                </G>
              );
            })}
          </Svg>
          {times.length === 0 ? (
            <View style={styles.emptyOverlay}>
              <Text style={styles.emptyText}>{t('Collecting samples…')}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.xLabels}>
          <Text style={styles.tickText}>{firstTime ? formatAxisTick(firstTime, showDate) : ''}</Text>
          <Text style={styles.tickText}>{midTime ? formatAxisTick(midTime, showDate) : ''}</Text>
          <Text style={styles.tickText}>{lastTime ? formatAxisTick(lastTime, showDate) : ''}</Text>
        </View>
        {window === '7d' && times.length > 1 && spanHours < 30 ? (
          <Text style={styles.spanNote}>
            {t('Showing {hours}h of collected history (7d fills as samples accrue)', {
              hours: Math.max(1, Math.round(spanHours)),
            })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  yLabels: {
    justifyContent: 'space-between',
    paddingBottom: 18,
    minWidth: 42,
  },
  chartColumn: {
    flex: 1,
  },
  xLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  tickText: {
    color: colors.muted,
    fontSize: 10.5,
  },
  spanNote: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 4,
    textAlign: 'right',
  },
  emptyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 12,
  },
});
