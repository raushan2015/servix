// Author: RAUSHAN KUMAR CHAUDHARY
import React, { type ReactNode } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Card } from '@/components/card';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/skeleton';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface FeedbackBannerState {
  tone: 'ok' | 'error';
  text: string;
}

export interface SettingsSectionShellProps {
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  feedback?: FeedbackBannerState | null;
  onDismissFeedback?: () => void;
  children: ReactNode;
}

export function SettingsSectionShell({
  loading = false,
  error,
  onRetry,
  refreshing = false,
  onRefresh,
  feedback,
  onDismissFeedback,
  children,
}: SettingsSectionShellProps) {
  if (loading) {
    return (
      <ScrollView contentContainerStyle={sectionStyles.content}>
        <Skeleton height={86} />
        <Skeleton height={130} />
        <Skeleton height={160} />
      </ScrollView>
    );
  }

  if (error) {
    return (
      <View style={sectionStyles.errorWrap}>
        <ErrorState
          title={t('Could not load settings')}
          message={error instanceof Error ? error.message : t('Request failed')}
          onRetry={onRetry}
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={sectionStyles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            tintColor={colors.brand}
            refreshing={refreshing}
            onRefresh={onRefresh}
          />
        ) : undefined
      }
    >
      {feedback ? (
        <View
          accessibilityRole="alert"
          style={[
            sectionStyles.feedbackBar,
            feedback.tone === 'error'
              ? sectionStyles.feedbackError
              : sectionStyles.feedbackOk,
          ]}
        >
          <Text
            style={[
              sectionStyles.feedbackText,
              { color: feedback.tone === 'error' ? colors.red : colors.green },
            ]}
          >
            {feedback.text}
          </Text>
          {onDismissFeedback ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Dismiss')}
              onPress={onDismissFeedback}
            >
              <Text
                style={[
                  sectionStyles.feedbackDismiss,
                  { color: feedback.tone === 'error' ? colors.red : colors.green },
                ]}
              >
                ✕
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
}

export function StatMiniGrid({
  items,
}: {
  items: { label: string; value: string; tone?: 'default' | 'ok' | 'warn' | 'error' }[];
}) {
  return (
    <View style={sectionStyles.statGrid}>
      {items.map((item) => {
        const valColor =
          item.tone === 'ok'
            ? colors.green
            : item.tone === 'warn'
              ? colors.amber
              : item.tone === 'error'
                ? colors.red
                : colors.white;
        return (
          <Card key={item.label} style={sectionStyles.statCard}>
            <Text style={sectionStyles.statLabel} numberOfLines={1}>
              {item.label}
            </Text>
            <Text style={[sectionStyles.statValue, { color: valColor }]} numberOfLines={1}>
              {item.value}
            </Text>
          </Card>
        );
      })}
    </View>
  );
}

export function FilterPills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={sectionStyles.pillsRow}
    >
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            accessibilityRole="button"
            onPress={() => onChange(opt.key)}
            style={[sectionStyles.pill, active && sectionStyles.pillActive]}
          >
            <Text style={[sectionStyles.pillText, active && sectionStyles.pillTextActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const sectionStyles = StyleSheet.create({
  content: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 32,
  },
  errorWrap: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'center',
  },
  feedbackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: colors.green,
  },
  feedbackError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: colors.red,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  feedbackDismiss: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  statCard: {
    minWidth: '30%',
    flexGrow: 1,
    padding: spacing.sm,
    gap: 2,
  },
  statLabel: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  statValue: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  pillsRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pillActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  pillText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  pillTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  cardPad: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  mutedText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  monoText: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 11.5,
    lineHeight: 16,
  },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    alignItems: 'center',
  },
  sheetStack: {
    gap: spacing.sm,
  },
});
