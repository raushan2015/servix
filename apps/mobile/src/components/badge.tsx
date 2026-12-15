// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/lib/theme';

export type BadgeTone = 'brand' | 'green' | 'amber' | 'red' | 'purple' | 'muted';

export interface BadgeProps {
  label: string | number;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Badge({ label, tone = 'brand', style, testID }: BadgeProps) {
  return (
    <View testID={testID} style={[styles.badge, bgByTone[tone], style]}>
      <Text style={[styles.text, textByTone[tone]]}>{String(label)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});

const bgByTone = StyleSheet.create({
  brand: { backgroundColor: colors.navPill, borderColor: colors.brand },
  green: { backgroundColor: colors.panel2, borderColor: colors.green2 },
  amber: { backgroundColor: colors.panel2, borderColor: colors.amber },
  red: { backgroundColor: colors.panel2, borderColor: colors.red },
  purple: { backgroundColor: colors.panel2, borderColor: colors.purple },
  muted: { backgroundColor: colors.panel2, borderColor: colors.lineStrong },
});

const textByTone = StyleSheet.create({
  brand: { color: colors.brand2 },
  green: { color: colors.green },
  amber: { color: colors.amber },
  red: { color: colors.red },
  purple: { color: colors.purple },
  muted: { color: colors.ink2 },
});
