// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export interface SparklineSvgProps {
  values: number[];
  color: string;
  max?: number;
  height?: number;
  label: string;
}

/**
 * Axis-less area sparkline drawn with `react-native-svg`, matching `apps/web/src/components/charts/sparkline.tsx`.
 */
export function SparklineSvg({ values, color, max, height = 46, label }: SparklineSvgProps) {
  const id = useId();
  const top = max ?? Math.max(1, ...values) * 1.15;
  const n = Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => `${((i / n) * 100).toFixed(2)},${(100 - Math.min(1, v / top) * 92).toFixed(2)}`);
  const line = pts.length > 1 ? `M${pts.join(' L')}` : '';

  return (
    <View accessibilityLabel={label} style={{ height, width: '100%' }}>
      <Svg width="100%" height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <Stop offset="100%" stopColor={color} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        {line ? (
          <>
            <Path d={`${line} L100,100 L0,100 Z`} fill={`url(#spark-${id})`} />
            <Path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
          </>
        ) : null}
      </Svg>
    </View>
  );
}
