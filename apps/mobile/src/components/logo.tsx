// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/lib/theme';

const BRAND_LOGO = require('../../assets/icon.png');

export interface LogoMarkProps {
  size?: number;
  glow?: boolean;
}

/**
 * The Servix brand mark — identical to `apps/web/public/images/brand/app-icon-512.png`
 * and `packages/ui/src/components/logo.tsx`.
 */
export function LogoMark({ size = 32, glow = true }: LogoMarkProps) {
  return (
    <Image
      source={BRAND_LOGO}
      style={[
        { width: size, height: size },
        glow && styles.glow,
      ]}
      resizeMode="contain"
    />
  );
}

export interface LogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

const SIZES = {
  xs: { box: 18, word: 13, tag: 0, gap: 6 },
  sm: { box: 28, word: 18, tag: 7, gap: 8 },
  md: { box: 36, word: 24, tag: 8, gap: 10 },
  lg: { box: 56, word: 36, tag: 11, gap: 12 },
} as const;

/**
 * The SERVIX by TECHSHAN mark and wordmark, matching `packages/ui/src/components/logo.tsx`.
 */
export function Logo({ size = 'md', showTagline = true }: LogoProps) {
  const s = SIZES[size];
  return (
    <View style={[styles.row, { gap: s.gap }]}>
      <LogoMark size={s.box} />
      <View style={styles.textCol}>
        <Text style={[styles.word, { fontSize: s.word, lineHeight: s.word }]}>SERVIX</Text>
        {showTagline && size !== 'xs' ? (
          <Text style={[styles.tag, { fontSize: s.tag, lineHeight: s.tag + 2 }]}>by TECHSHAN</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  glow:
    Platform.OS === 'web'
      ? ({
          filter: 'drop-shadow(0 0 8px rgba(56, 160, 255, 0.45))',
        } as object)
      : {
          shadowColor: '#38a0ff',
          shadowOpacity: 0.45,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 0 },
        },
  textCol: {
    justifyContent: 'center',
  },
  word: {
    color: colors.white,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  tag: {
    color: colors.ink2,
    fontWeight: '500',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: 2,
  },
});
