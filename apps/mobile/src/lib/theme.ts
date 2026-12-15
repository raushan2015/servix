// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Design tokens matching `packages/ui/src/styles.css`.
 * Every screen and component reads colours and radii from here.
 */
export const colors = {
  app: '#020b18',
  topbar: '#040f1d',
  sidebar: '#031121',
  footer: '#010d1c',
  panel: '#061628',
  panel2: '#0d1a2d',
  panel3: '#0b2038',
  field: '#0a192b',
  line: '#152a44',
  lineStrong: '#1d3a5e',
  lineSoft: '#0f2036',

  navActive: '#0d327a',
  navPill: '#0a2348',

  ink: '#eef3fa',
  ink2: '#c3cfe0',
  muted: '#8b9bb5',
  subtle: '#5d6e89',
  white: '#ffffff',

  brand: '#2f84fc',
  brand2: '#4fbffd',
  brandDeep: '#1e6bff',
  link: '#3b9cff',
  green: '#17e67f',
  green2: '#22c55e',
  blue: '#1ea3fa',
  purple: '#a059fb',
  purpleDeep: '#6c47ff',
  purpleSoft: '#1f1642',
  amber: '#f9b250',
  red: '#f0435a',
  cyan: '#22d3ee',
} as const;

export const radii = {
  sm: 6,
  md: 8,
  card: 10,
  lg: 14,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const fonts = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  semiBold: 'SpaceGrotesk_600SemiBold',
  bold: 'SpaceGrotesk_700Bold',
} as const;
