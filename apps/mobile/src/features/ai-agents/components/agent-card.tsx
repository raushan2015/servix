// Author: RAUSHAN KUMAR CHAUDHARY
import type { AiAgentTool } from '@servix/types';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { agentTheme } from '../agent-themes';
import { AgentLimits } from './agent-limits';
import { GradientBar } from './gradient-bar';

export interface AgentCardProps {
  tool: AiAgentTool;
  now: number;
  onPress: () => void;
}

function resolveStatus(tool: AiAgentTool): { label: string; tone: StatusTone } {
  if (!tool.installed) return { label: t('Not installed'), tone: 'neutral' };
  if (tool.broken) return { label: t('Needs repair'), tone: 'danger' };
  if (tool.signedIn) return { label: tool.server ? t('Running') : t('Signed in'), tone: 'success' };
  if (tool.updateAvailable) return { label: t('Update'), tone: 'warning' };
  return { label: tool.server ? t('Not running') : t('Sign-in needed'), tone: 'warning' };
}

/** Colorful mobile card for one AI agent CLI, including live 5-hour and weekly limit bars. */
export function AgentCard({ tool, now, onPress }: AgentCardProps) {
  const theme = agentTheme(tool.key);
  const status = resolveStatus(tool);
  const current = !tool.broken && !!tool.version && !!tool.latest && !tool.updateAvailable;
  const limits = tool.limits ?? [];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tool.name}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { borderColor: theme.borderColor }, pressed && styles.pressed]}
    >
      <GradientBar stops={theme.stops} height={3.5} />
      <View style={styles.body}>
        <View style={styles.header}>
          <View style={[styles.badge, { backgroundColor: theme.pillBg, borderColor: theme.pillBorder }]}>
            <Text style={[styles.markText, { color: theme.accentLight }]}>{theme.mark}</Text>
          </View>
          <View style={styles.titleCol}>
            <Text style={styles.name} numberOfLines={1}>
              {tool.name}
            </Text>
            <Text style={[styles.vendor, { color: theme.accentLight }]} numberOfLines={1}>
              {tool.vendor}
            </Text>
          </View>
          <StatusPill label={status.label} tone={status.tone} />
        </View>

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{t('Installed')}</Text>
            <Text
              style={[
                styles.metaVal,
                { color: tool.broken ? '#fda4af' : tool.installed ? '#bae6fd' : colors.muted },
              ]}
              numberOfLines={1}
            >
              {tool.installed ? (tool.broken ? t('Needs repair') : (tool.version ?? t('yes'))) : '—'}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{t('Newest release')}</Text>
            <Text
              style={[
                styles.metaVal,
                { color: tool.updateAvailable ? '#fcd34d' : current ? '#6ee7b7' : colors.ink2 },
              ]}
              numberOfLines={1}
            >
              {current ? t('{latest} — up to date', { latest: tool.latest ?? '' }) : (tool.latest ?? t('not announced'))}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{tool.server ? t('Service') : t('Account')}</Text>
            <Text
              style={[styles.metaVal, { color: tool.signedIn ? colors.white : colors.muted }]}
              numberOfLines={1}
            >
              {tool.signedIn ? (tool.server ? t('running') : (tool.account ?? t('signed in'))) : '—'}
            </Text>
          </View>
        </View>

        <AgentLimits limits={limits} now={now} theme={theme} />

        {tool.plans.length > 0 ? (
          <View style={styles.plansRow}>
            {tool.plans.slice(0, 4).map((p) => (
              <View
                key={p}
                style={[styles.planPill, { backgroundColor: theme.pillBg, borderColor: theme.pillBorder }]}
              >
                <Text style={[styles.planText, { color: theme.accentLight }]} numberOfLines={1}>
                  {p}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.9,
  },
  body: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  markText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  name: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  vendor: {
    fontSize: 12,
    fontWeight: '600',
  },
  metaList: {
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  metaKey: {
    color: colors.muted,
    fontSize: 12,
  },
  metaVal: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  plansRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  planPill: {
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  planText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
