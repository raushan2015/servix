// Author: RAUSHAN KUMAR CHAUDHARY
import type { RuntimeToolLimit } from '@servix/types';
import { CalendarDays, Clock, Gauge } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import type { MobileAgentTheme } from '../agent-themes';
import { GradientBar } from './gradient-bar';

function windowLabel(limit: RuntimeToolLimit): string {
  if (limit.window === '5h') return t('5-hour limit');
  if (limit.window === 'weekly') return t('Weekly limit');
  return t('{window} limit', { window: limit.label });
}

function resetIn(iso: string | null, now: number): string | null {
  if (!iso || !now) return null;
  const diffMin = Math.round((Date.parse(iso) - now) / 60_000);
  if (!Number.isFinite(diffMin) || diffMin <= 0) return null;
  if (diffMin < 60) return t('resets in {m}m', { m: diffMin });
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) return mins > 0 ? t('resets in {h}h {m}m', { h: hours, m: mins }) : t('resets in {h}h', { h: hours });
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH > 0 ? t('resets in {d}d {h}h', { d: days, h: remH }) : t('resets in {d}d', { d: days });
}

function tone(pct: number): { stops: [string, string, string]; text: string } {
  if (pct >= 70) {
    return { stops: ['#34d399', '#2dd4bf', '#22d3ee'], text: '#6ee7b7' };
  }
  if (pct >= 35) {
    return { stops: ['#fbbf24', '#fde047', '#fb923c'], text: '#fcd34d' };
  }
  return { stops: ['#f43f5e', '#ef4444', '#ec4899'], text: '#fda4af' };
}

function WindowIcon({ window }: { window: RuntimeToolLimit['window'] }) {
  if (window === '5h') return <Clock size={12} color="#67e8f9" />;
  if (window === 'weekly') return <CalendarDays size={12} color="#c4b5fd" />;
  return <Gauge size={12} color="#5eead4" />;
}

/** Colorful 5-hour and weekly availability bars reported by an AI agent CLI. */
export function AgentLimits({ limits, now, theme }: { limits: RuntimeToolLimit[]; now: number; theme: MobileAgentTheme }) {
  if (!limits.length) return null;

  const groups: { name: string | null; items: RuntimeToolLimit[] }[] = [];
  for (const item of limits) {
    const existing = groups.find((g) => g.name === item.group);
    if (existing) existing.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.limitsBg, borderColor: theme.limitsBorder }]}>
      {groups.map((g, idx) => (
        <View key={g.name ?? '__default'} style={[styles.group, idx > 0 && styles.groupDivider]}>
          {g.name ? (
            <Text style={[styles.groupTitle, { color: theme.accentLight }]} numberOfLines={1}>
              {g.name}
            </Text>
          ) : null}
          {g.items.map((limit) => {
            const pct = Math.max(0, Math.min(100, Math.round(limit.availablePct)));
            const barTone = tone(pct);
            const label = windowLabel(limit);
            const reset = resetIn(limit.resetsAt, now);
            return (
              <View key={`${limit.group ?? ''}-${limit.window}-${limit.label}`} style={styles.row}>
                <View style={styles.headerRow}>
                  <View style={styles.labelWrap}>
                    <WindowIcon window={limit.window} />
                    <Text style={styles.labelText} numberOfLines={1}>
                      {label}
                    </Text>
                  </View>
                  <View style={styles.rightWrap}>
                    {reset ? <Text style={styles.resetText}>{reset}</Text> : null}
                    <Text style={[styles.pctText, { color: barTone.text }]}>{t('{pct}% left', { pct })}</Text>
                  </View>
                </View>
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel={g.name ? `${g.name} — ${label}` : label}
                  accessibilityValue={{ min: 0, max: 100, now: pct, text: t('{pct}% available', { pct }) }}
                  style={styles.track}
                >
                  {pct > 0 ? (
                    <View style={[styles.fill, { width: `${Math.max(4, pct)}%` }]}>
                      <GradientBar stops={barTone.stops} height={9} />
                    </View>
                  ) : null}
                  <View pointerEvents="none" style={[styles.tick, { left: '25%' }]} />
                  <View pointerEvents="none" style={[styles.tick, { left: '50%' }]} />
                  <View pointerEvents="none" style={[styles.tick, { left: '75%' }]} />
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.sm + 2,
    gap: 10,
  },
  group: {
    gap: 8,
  },
  groupDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.10)',
    paddingTop: 8,
  },
  groupTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  row: {
    gap: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  labelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  labelText: {
    color: colors.ink,
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  rightWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 0,
  },
  resetText: {
    color: colors.muted,
    fontSize: 10.5,
  },
  pctText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    position: 'relative',
    height: 9,
    width: '100%',
    borderRadius: radii.pill,
    backgroundColor: '#071426',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  tick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
});
