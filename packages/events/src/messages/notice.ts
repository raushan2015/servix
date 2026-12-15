// Author: RAUSHAN KUMAR CHAUDHARY
/** How serious a message is: the colour of its badge, of its bar and of a marked value. */
export type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

/** The picture in the badge (scripts/email-images.mjs draws them). */
export type NoticeIcon = 'task' | 'agent' | 'alert' | 'security' | 'digest' | 'mail' | 'bell' | 'server';

/** One fact: "Priority — High". With a tone the value stands in a coloured pill. */
export interface NoticeRow {
  label: string;
  value: string;
  tone?: NoticeTone;
}

/** One number tile: "12 — Completed". */
export interface NoticeStat {
  label: string;
  value: string;
  tone?: NoticeTone;
}

/**
 * What one message to a person says, apart from how it is shown: an email (email-template.ts) and a
 * Telegram message (telegram-format.ts) are both made from it, so they always say the same.
 */
export interface Notice {
  icon: NoticeIcon;
  tone: NoticeTone;
  /** The kind of message, above the title: "Task assigned". */
  label: string;
  title: string;
  /** Plain text, shown as written (line breaks kept). */
  text?: string | null;
  stats?: NoticeStat[];
  rows?: NoticeRow[];
  /** A list with column heads: "Your open tasks". */
  table?: { title?: string; head: string[]; rows: string[][] };
  /** The one thing to do next. */
  action?: { label: string; url: string } | null;
  /** The small print: who sent it and where to turn it off. */
  footer: string;
}
