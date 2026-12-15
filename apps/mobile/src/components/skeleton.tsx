// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii } from '@/lib/theme';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Skeleton({ width = '100%', height = 18, style, testID }: SkeletonProps) {
  return <View testID={testID} style={[styles.skeleton, { width, height }, style]} />;
}

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: colors.panel3,
    borderRadius: radii.sm,
    opacity: 0.7,
  },
});
