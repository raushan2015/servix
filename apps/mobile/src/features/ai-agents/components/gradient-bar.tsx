// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export interface GradientBarProps {
  stops: [string, string, string];
  height: number;
  fallbackColor?: string;
  style?: StyleProp<ViewStyle>;
}

/** Horizontal 3-stop gradient strip rendered via `react-native-svg`. */
export function GradientBar({ stops, height, fallbackColor, style }: GradientBarProps) {
  const rawId = useId();
  const gradId = `grad_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <View style={[styles.wrap, { height, backgroundColor: fallbackColor ?? stops[0] }, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={stops[0]} />
            <Stop offset="50%" stopColor={stops[1]} />
            <Stop offset="100%" stopColor={stops[2]} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    overflow: 'hidden',
  },
});
