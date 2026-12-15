// Author: RAUSHAN KUMAR CHAUDHARY
import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '@/lib/theme';

export interface SectionProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Section({ title, subtitle, action, children, style, testID }: SectionProps) {
  return (
    <View testID={testID} style={[styles.section, style]}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {action ? <View>{action}</View> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titles: {
    flex: 1,
  },
  title: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 1,
  },
});
