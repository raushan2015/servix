// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { useHostServiceDetail, useHostServiceLogs } from '../api/queries';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface ServiceDetailSheetProps {
  serverId: string;
  serviceName: string | null;
  onClose: () => void;
}

export function ServiceDetailSheet({ serverId, serviceName, onClose }: ServiceDetailSheetProps) {
  const detailQuery = useHostServiceDetail(serverId, serviceName);
  const logsQuery = useHostServiceLogs(serverId, serviceName, 100);
  const detail = detailQuery.data;

  return (
    <Sheet
      visible={Boolean(serviceName)}
      onClose={onClose}
      title={serviceName ?? t('Service Details')}
      subtitle={detail?.description || detail?.unit}
    >
      {detailQuery.isLoading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={80} />
          <Skeleton height={140} />
        </View>
      ) : detail ? (
        <View style={styles.container}>
          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>{t('State')}</Text>
              <Text style={styles.metaValue}>
                {t(detail.state)} ({detail.sub})
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>{t('Startup')}</Text>
              <Text style={styles.metaValue}>{t(detail.startup)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>{t('Main PID')}</Text>
              <Text style={styles.metaValue}>{detail.mainPid ?? '—'}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>{t('Memory')}</Text>
              <Text style={styles.metaValue}>
                {detail.memoryBytes !== null ? bytes(detail.memoryBytes) : '—'}
              </Text>
            </View>
          </View>

          {detail.execStart ? (
            <View style={styles.codeBlock}>
              <Text style={styles.sectionTitle}>{t('Command')}</Text>
              <Text style={styles.codeText}>{detail.execStart}</Text>
            </View>
          ) : null}

          <View style={styles.logsSection}>
            <Text style={styles.sectionTitle}>{t('Recent Logs')}</Text>
            <ScrollView style={styles.logsScroll} nestedScrollEnabled>
              <Text style={styles.logsText} selectable>
                {logsQuery.data?.lines.length
                  ? logsQuery.data.lines.join('\n')
                  : t('No log lines recorded for this service.')}
              </Text>
            </ScrollView>
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: {
    gap: spacing.md,
  },
  container: {
    gap: spacing.md,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaItem: {
    width: '47%',
    backgroundColor: colors.panel2,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 2,
  },
  metaLabel: {
    color: colors.muted,
    fontSize: 11,
  },
  metaValue: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 13,
  },
  sectionTitle: {
    color: colors.muted,
    fontWeight: '600',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  codeBlock: {
    backgroundColor: colors.topbar,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  codeText: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 11,
  },
  logsSection: {
    gap: 4,
  },
  logsScroll: {
    maxHeight: 220,
    backgroundColor: colors.topbar,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  logsText: {
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 11,
    lineHeight: 16,
  },
});
