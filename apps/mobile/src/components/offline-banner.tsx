// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { relativeMinutesAgo } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useOnlineStatus } from '@/lib/query-cache';
import { colors, spacing } from '@/lib/theme';

export function OfflineBanner({ lastUpdatedAt }: { lastUpdatedAt?: number | null }) {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.text}>
        {t('You are offline — showing saved data.')}{' '}
        {lastUpdatedAt ? relativeMinutesAgo(lastUpdatedAt) : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.panel3,
    borderBottomWidth: 1,
    borderBottomColor: colors.amber,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  text: {
    color: colors.amber,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});
