// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '@/lib/theme';

export interface GaugeRingSvgProps {
  pct: number;
  color: string;
  label: string;
  size?: number;
}

/**
 * Ring gauge drawn with `react-native-svg`, matching `apps/web/src/components/charts/gauge-ring.tsx`.
 */
export function GaugeRingSvg({ pct, color, label, size = 64 }: GaugeRingSvgProps) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));

  return (
    <View accessibilityLabel={`${label} ${clamped}%`} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 76 76">
        <Circle cx="38" cy="38" r={r} fill="none" stroke={colors.lineStrong} strokeWidth="7" />
        <Circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * c} ${c}`}
          transform="rotate(-90 38 38)"
        />
      </Svg>
      <View style={styles.center}>
        <Text style={styles.pctText}>{clamped}%</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pctText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
});
