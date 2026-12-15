// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/lib/theme';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function StatusPill({ label, tone = 'neutral', style, testID }: StatusPillProps) {
  return (
    <View testID={testID} style={[styles.pill, bgByTone[tone], style]}>
      <View style={[styles.dot, dotByTone[tone]]} />
      <Text style={[styles.label, textByTone[tone]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});

const bgByTone = StyleSheet.create({
  success: { backgroundColor: colors.panel2, borderColor: colors.green2 },
  warning: { backgroundColor: colors.panel2, borderColor: colors.amber },
  danger: { backgroundColor: colors.panel2, borderColor: colors.red },
  info: { backgroundColor: colors.navPill, borderColor: colors.blue },
  neutral: { backgroundColor: colors.panel2, borderColor: colors.lineStrong },
});

const dotByTone = StyleSheet.create({
  success: { backgroundColor: colors.green },
  warning: { backgroundColor: colors.amber },
  danger: { backgroundColor: colors.red },
  info: { backgroundColor: colors.blue },
  neutral: { backgroundColor: colors.muted },
});

const textByTone = StyleSheet.create({
  success: { color: colors.green },
  warning: { color: colors.amber },
  danger: { color: colors.red },
  info: { color: colors.brand2 },
  neutral: { color: colors.ink2 },
});
