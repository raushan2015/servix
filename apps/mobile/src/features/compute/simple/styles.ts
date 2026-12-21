// Author: RAUSHAN KUMAR CHAUDHARY
import { StyleSheet } from 'react-native';
import { colors, radii, spacing } from '@/lib/theme';

const surface = { backgroundColor: colors.panel2, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.lineStrong };
export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.app },
  content: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  card: { ...surface, padding: spacing.lg, gap: spacing.md },
  tile: { ...surface, flexGrow: 1, flexBasis: '45%', padding: spacing.md, gap: spacing.sm },
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center', justifyContent: 'space-between' },
  item: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.lineStrong, paddingTop: spacing.md },
  title: { fontSize: 27, fontWeight: '700', color: colors.ink },
  heading: { fontSize: 19, fontWeight: '700', color: colors.ink },
  bold: { fontSize: 16, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink2 },
  hint: { fontSize: 13, lineHeight: 18, color: colors.ink2 },
  warn: { color: colors.amber, fontSize: 14 },
  good: { color: colors.green, fontSize: 14, fontWeight: '600' },
  bar: { height: 11, borderRadius: radii.pill, overflow: 'hidden', flexDirection: 'row', backgroundColor: colors.lineStrong },
  local: { backgroundColor: colors.brand },
  shared: { backgroundColor: colors.green },
  option: { ...surface, minHeight: 46, justifyContent: 'center', flexGrow: 1, flexBasis: '45%', padding: spacing.sm },
  selected: { borderColor: colors.brand, backgroundColor: colors.navPill },
  nav: { flexDirection: 'row', backgroundColor: colors.topbar, borderTopWidth: 1, borderTopColor: colors.line },
  tab: { flex: 1, paddingVertical: spacing.md, gap: spacing.xs, alignItems: 'center' },
  tabLabel: { textAlign: 'center', fontSize: 11.5, fontWeight: '600' },
});
