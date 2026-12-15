// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Play, RotateCw, ShieldAlert, Square } from 'lucide-react-native';
import type { HostService, HostServiceState } from '@servix/types';
import { Card } from '@/components/card';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { IconButton } from '@/components/icon-button';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface ServiceRowProps {
  service: HostService;
  canManage: boolean;
  onPress: () => void;
  onAction: (action: 'start' | 'stop' | 'restart') => void;
  onToggleStartup: (enabled: boolean) => void;
  busy?: boolean;
}

function stateTone(state: HostServiceState): StatusTone {
  switch (state) {
    case 'running':
      return 'success';
    case 'failed':
      return 'danger';
    case 'exited':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function ServiceRow({
  service,
  canManage,
  onPress,
  onAction,
  onToggleStartup,
  busy = false,
}: ServiceRowProps) {
  const isRunning = service.state === 'running';
  const isBootEnabled = service.startup === 'enabled';
  const canToggleBoot =
    canManage &&
    !service.protected &&
    (service.startup === 'enabled' || service.startup === 'disabled');

  return (
    <Card padded={false} style={styles.card}>
      <Pressable onPress={onPress} style={({ pressed }) => [styles.body, pressed && styles.pressed]}>
        <View style={styles.topRow}>
          <View style={styles.titleWrap}>
            <Text style={styles.name} numberOfLines={1}>
              {service.name}
            </Text>
            <Text style={styles.unit} numberOfLines={1}>
              {service.description || service.unit}
            </Text>
          </View>
          <StatusPill label={t(service.state)} tone={stateTone(service.state)} />
        </View>

        <View style={styles.metaRow}>
          <View style={styles.badges}>
            <View style={styles.startupBadge}>
              <Text style={styles.startupText}>
                {t('Boot')}: {t(service.startup)}
              </Text>
            </View>
            {service.protected ? (
              <View style={styles.protectedBadge}>
                <ShieldAlert size={11} color={colors.amber} />
                <Text style={styles.protectedText}>{t('Protected')}</Text>
              </View>
            ) : null}
          </View>

          {canManage ? (
            <View style={styles.controls}>
              <Switch
                label={t('Start at boot')}
                value={isBootEnabled}
                disabled={!canToggleBoot || busy}
                onValueChange={onToggleStartup}
              />
              {isRunning ? (
                <>
                  <IconButton
                    icon={<RotateCw size={15} color={colors.ink} />}
                    label={`${t('Restart')} ${service.name}`}
                    disabled={busy}
                    onPress={() => onAction('restart')}
                  />
                  {!service.protected ? (
                    <IconButton
                      icon={<Square size={15} color={colors.red} />}
                      label={`${t('Stop')} ${service.name}`}
                      variant="danger"
                      disabled={busy}
                      onPress={() => onAction('stop')}
                    />
                  ) : null}
                </>
              ) : (
                <IconButton
                  icon={<Play size={15} color={colors.green} />}
                  label={`${t('Start')} ${service.name}`}
                  disabled={busy}
                  onPress={() => onAction('start')}
                />
              )}
            </View>
          ) : null}
        </View>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  body: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.85,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.ink,
    fontWeight: '600',
    fontSize: 15,
  },
  unit: {
    color: colors.muted,
    fontSize: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  startupBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  startupText: {
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 11,
  },
  protectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.amber,
  },
  protectedText: {
    color: colors.amber,
    fontWeight: '600',
    fontSize: 11,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
