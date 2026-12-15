// Author: RAUSHAN KUMAR CHAUDHARY
import type { BtrfsProfile } from '@servix/types';
import { t as tr } from '@/lib/i18n';

/** The ways a Btrfs volume spreads data over its drives. */
export const BTRFS_PROFILES: { profile: BtrfsProfile; label: string; min: number; note: string; usable: (total: number, smallest: number, n: number) => number }[] = [
  { profile: 'raid1', get label() { return tr('RAID 1 — two copies'); }, min: 2, get note() { return tr('Everything is kept on two drives. Survives the loss of one drive; drives may differ in size.'); }, usable: (t) => t / 2 },
  { profile: 'raid1c3', get label() { return tr('RAID 1 — three copies'); }, min: 3, get note() { return tr('Everything is kept on three drives. Survives the loss of two.'); }, usable: (t) => t / 3 },
  { profile: 'raid10', get label() { return tr('RAID 10 — striped mirrors'); }, min: 4, get note() { return tr('Fast, two copies of everything. Survives the loss of one drive.'); }, usable: (t) => t / 2 },
  { profile: 'raid5', get label() { return tr('RAID 5 — one parity drive'); }, min: 3, get note() { return tr('Survives the loss of one drive. Btrfs RAID 5 can lose data on a power cut — use it with a UPS, or prefer RAID 1.'); }, usable: (_t, s, n) => s * (n - 1) },
  { profile: 'raid6', get label() { return tr('RAID 6 — two parity drives'); }, min: 4, get note() { return tr('Survives the loss of two drives. Btrfs RAID 6 can lose data on a power cut — use it with a UPS, or prefer RAID 1.'); }, usable: (_t, s, n) => s * (n - 2) },
  { profile: 'single', get label() { return tr('Single — joined drives, no protection'); }, min: 1, get note() { return tr('All the space of every drive, no safety: a failed drive loses what was on it.'); }, usable: (t) => t },
  { profile: 'raid0', get label() { return tr('RAID 0 — stripe, no protection'); }, min: 2, get note() { return tr('All the space, no safety: one failed drive loses everything.'); }, usable: (_t, s, n) => s * n },
];
