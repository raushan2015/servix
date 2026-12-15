// Author: RAUSHAN KUMAR CHAUDHARY
import type { ContainerItem, ContainerState } from '@servix/types';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Box, Play, RotateCw, Square } from 'lucide-react-native';
import { Badge } from '@/components/badge';
import { Card } from '@/components/card';
import { type StatusTone } from '@/components/status-pill';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export function containerStateTone(state: ContainerState): StatusTone {
  switch (state) {
    case 'running':
      return 'success';
    case 'paused':
    case 'restarting':
      return 'warning';
    case 'dead':
      return 'danger';
    default:
      return 'neutral';
  }
}

function getContainerColor(name: string): { bg: string; fg: string } {
  const lower = name.toLowerCase();
  if (lower.includes('redis')) return { bg: '#3b151c', fg: '#f87171' };
  if (lower.includes('postgres') || lower.includes('db') || lower.includes('sql')) {
    return { bg: '#13284c', fg: '#60a5fa' };
  }
  if (lower.includes('immich') || lower.includes('photo')) return { bg: '#381539', fg: '#f472b6' };
  if (lower.includes('nextcloud') || lower.includes('cloud')) return { bg: '#0c2d48', fg: '#38bdf8' };
  if (lower.includes('n8n') || lower.includes('flow')) return { bg: '#3a1b24', fg: '#fb7185' };
  if (lower.includes('traefik') || lower.includes('nginx') || lower.includes('proxy')) {
    return { bg: '#0f3328', fg: '#34d399' };
  }
  return { bg: '#211844', fg: '#a78bfa' };
}

export interface ContainerRowProps {
  container: ContainerItem;
  canOperate: boolean;
  busyAction?: boolean;
  onPress: () => void;
  onAction: (action: 'start' | 'stop' | 'restart' | 'pause' | 'unpause') => void;
}

export function ContainerRow({
  container,
  canOperate,
  busyAction = false,
  onPress,
  onAction,
}: ContainerRowProps) {
  const isRunning = container.state === 'running';
  const palette = getContainerColor(container.name);

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={onPress} style={styles.mainPress}>
          <View style={[styles.avatarBox, { backgroundColor: palette.bg }]}>
            <Box size={16} color={palette.fg} />
          </View>

          <View style={styles.infoCol}>
            <View style={styles.titleRow}>
              <Text style={styles.name} numberOfLines={1}>
                {container.name}
              </Text>
              {container.update === 'available' ? (
                <Badge label={t('Update')} tone="amber" />
              ) : null}
            </View>

            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.stateDot,
                  { backgroundColor: isRunning ? colors.green : colors.muted },
                ]}
              />
              <Text
                style={[
                  styles.stateText,
                  { color: isRunning ? colors.green : colors.muted },
                ]}
              >
                {isRunning ? t('Running') : t('Stopped')}
              </Text>
              {container.cpuPct != null ? (
                <Text style={styles.metricText}>CPU {container.cpuPct.toFixed(1)}%</Text>
              ) : null}
              {container.memUsed != null ? (
                <Text style={styles.metricText}>MEM {bytes(container.memUsed)}</Text>
              ) : null}
            </View>

            <Text style={styles.image} numberOfLines={1}>
              {container.image}
              {container.ports.length > 0 ? ` · ${container.ports[0]}` : ''}
            </Text>
          </View>
        </Pressable>

        {canOperate ? (
          <View style={styles.actionsCol}>
            {isRunning ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Stop')}
                  disabled={busyAction}
                  onPress={() => onAction('stop')}
                  style={styles.iconActionBtn}
                >
                  <Square size={12} color={colors.ink} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Restart')}
                  disabled={busyAction}
                  onPress={() => onAction('restart')}
                  style={styles.iconActionBtn}
                >
                  <RotateCw size={12} color={colors.ink2} />
                </Pressable>
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Start')}
                disabled={busyAction}
                onPress={() => onAction('start')}
                style={[styles.iconActionBtn, styles.startActionBtn]}
              >
                <Play size={12} color={colors.green} />
              </Pressable>
            )}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatarBox: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  stateDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  stateText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  metricText: {
    color: colors.ink2,
    fontSize: 10.5,
    fontWeight: '500',
  },
  image: {
    color: colors.muted,
    fontSize: 10,
  },
  actionsCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  iconActionBtn: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startActionBtn: {
    borderColor: colors.green,
  },
});
