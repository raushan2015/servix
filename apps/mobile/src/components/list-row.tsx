// Author: RAUSHAN KUMAR CHAUDHARY
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '@/lib/theme';

export interface ListRowProps {
  title: string;
  subtitle?: string | null;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  borderBottom?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  disabled = false,
  borderBottom = false,
  style,
  testID,
}: ListRowProps) {
  const mainBody = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (!onPress) {
    return (
      <View testID={testID}>
        <View style={[styles.row, borderBottom && styles.borderBottom, style]}>
          {mainBody}
          {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
        </View>
      </View>
    );
  }

  if (trailing) {
    return (
      <View style={[styles.row, borderBottom && styles.borderBottom, style]}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={title}
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [
            styles.mainPressable,
            pressed && !disabled && styles.pressed,
            disabled && styles.disabled,
          ]}
        >
          {mainBody}
        </Pressable>
        <View style={styles.trailing}>{trailing}</View>
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [pressed && !disabled && styles.pressed, disabled && styles.disabled]}
    >
      <View style={[styles.row, borderBottom && styles.borderBottom, style]}>{mainBody}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    gap: 10,
  },
  mainPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  borderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  leading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: colors.ink,
    fontSize: 12.5,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 1,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.5,
  },
});
