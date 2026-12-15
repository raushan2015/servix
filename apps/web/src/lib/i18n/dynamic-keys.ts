// Author: RAUSHAN KUMAR CHAUDHARY
import { tk } from './index';

/**
 * Texts that cannot be marked with tk() where they are defined: lists whose entries are also used as the
 * exact values of a type ('Email' | 'Slack' | …), where tk() — a plain string — would not compile.
 * They are shown with t(x); listing them here is what lets lang-sync find them.
 */
export const DYNAMIC_TRANSLATION_KEYS = [
  // src/features/server/settings/backup/components/zfs-pool-card.tsx
  tk('Drives'),
  tk('Datasets'),
  tk('Snapshots'),
  // src/features/server/settings/monitoring/components/settings-row.tsx
  tk('Email'),
  tk('Slack'),
  tk('Discord'),
  tk('Telegram'),
  tk('Push (Web)'),
];
