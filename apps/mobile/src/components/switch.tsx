// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '@/lib/theme';

export interface SwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  testID?: string;
}

export function Switch({
  value,
  onValueChange,
  label,
  description,
  disabled = false,
  testID,
}: SwitchProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.row, disabled && styles.disabled]}
    >
      {label || description ? (
        <View style={styles.texts}>
          {label ? <Text style={styles.label}>{label}</Text> : null}
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
      ) : null}
      <View style={[styles.track, value ? styles.trackOn : styles.trackOff]}>
        <View style={[styles.thumb, value ? styles.thumbOn : styles.thumbOff]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  texts: {
    flex: 1,
  },
  label: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '500',
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 2,
  },
  track: {
    width: 44,
    height: 26,
    borderRadius: radii.pill,
    padding: 3,
    justifyContent: 'center',
  },
  trackOn: {
    backgroundColor: colors.brand,
  },
  trackOff: {
    backgroundColor: colors.lineStrong,
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
  },
  thumbOn: {
    alignSelf: 'flex-end',
  },
  thumbOff: {
    alignSelf: 'flex-start',
  },
  disabled: {
    opacity: 0.5,
  },
});
