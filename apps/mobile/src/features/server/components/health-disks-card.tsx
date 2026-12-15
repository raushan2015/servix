// Author: RAUSHAN KUMAR CHAUDHARY
import type { HealthState, HostDisk, HostHealthItem } from '@servix/types';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Section } from '@/components/section';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { spacing } from '@/lib/theme';

function healthTone(state: HealthState): StatusTone {
  switch (state) {
    case 'ok':
      return 'success';
    case 'warning':
      return 'warning';
    case 'critical':
      return 'danger';
    default:
      return 'neutral';
  }
}

function normalizeSmartLabel(text: string | null | undefined, state?: HealthState): string {
  const lower = (text ?? '').trim().toLowerCase();
  if (
    state === 'unknown' ||
    !lower ||
    lower === 'no smart data' ||
    lower === 'unknown' ||
    lower === 'unavailable' ||
    lower === 'smart unavailable'
  ) {
    return t('SMART Unavailable');
  }
  return text!;
}

export interface HealthDisksCardProps {
  health: HostHealthItem[];
  disks: HostDisk[];
}

export function HealthDisksCard({ health, disks }: HealthDisksCardProps) {
  return (
    <View style={styles.stack}>
      <Section title={t('System Health')}>
        <Card padded={false}>
          {health.map((item, idx) => {
            const displayValue =
              item.key === 'drives' ? normalizeSmartLabel(item.value, item.state) : item.value;
            return (
              <ListRow
                key={item.key}
                title={t(item.label)}
                subtitle={displayValue}
                borderBottom={idx < health.length - 1}
                trailing={<StatusPill label={displayValue} tone={healthTone(item.state)} />}
              />
            );
          })}
        </Card>
      </Section>

      <Section title={t('Storage Drives')} subtitle={t('{count} drives detected', { count: disks.length })}>
        <Card padded={false}>
          {disks.length === 0 ? (
            <View style={styles.emptyPad}>
              <Text>{t('No storage drives reported.')}</Text>
            </View>
          ) : (
            disks.map((disk, idx) => {
              const usage =
                disk.used != null && disk.capacity != null
                  ? t('Filesystem {used} / {total} · Raw {raw}', {
                      used: bytes(disk.used),
                      total: bytes(disk.capacity),
                      raw: bytes(disk.size),
                    })
                  : t('Raw {raw}', { raw: bytes(disk.size) });
              return (
                <ListRow
                  key={disk.name}
                  title={`${disk.name} (${disk.kind.toUpperCase()})`}
                  subtitle={`${disk.model ?? disk.interface} · ${usage}${disk.temperatureC != null ? ` · ${disk.temperatureC}°C` : ''}`}
                  borderBottom={idx < disks.length - 1}
                  trailing={
                    <StatusPill
                      label={normalizeSmartLabel(disk.healthText, disk.health)}
                      tone={healthTone(disk.health)}
                    />
                  }
                />
              );
            })
          )}
        </Card>
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  emptyPad: {
    padding: spacing.lg,
  },
});
