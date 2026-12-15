// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Per-agent vibrant accent styling for the AI Agents page.
 * Each agent gets a distinct top stripe, subtle ambient wash, border tint, plan pills and primary button.
 */
export interface AgentTheme {
  /** Top full-bleed gradient stripe. */
  stripe: string;
  /** Card border + hover glow + ambient top tint. */
  card: string;
  /** Subtle inner highlight box for the limits panel. */
  limitsBox: string;
  /** Group label tint inside the limits panel. */
  groupText: string;
  /** Tinted plan chips. */
  planPill: string;
  /** Primary CTA button ("Open" / "Install") gradient. */
  primaryBtn: string;
  /** Vendor subtitle accent. */
  vendorText: string;
}

const DEFAULT_THEME: AgentTheme = {
  stripe: 'from-sky-400 via-blue-500 to-indigo-500',
  card: 'border-sky-400/25 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(56,189,248,0.12),transparent_62%)] hover:border-sky-400/55 hover:shadow-[0_0_24px_rgba(56,189,248,0.14)]',
  limitsBox: 'border-sky-400/20 bg-sky-950/25',
  groupText: 'text-sky-300',
  planPill: 'border-sky-400/30 bg-sky-500/12 text-sky-200',
  primaryBtn: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:from-sky-400 hover:to-blue-500 shadow-[0_2px_12px_rgba(56,189,248,0.28)]',
  vendorText: 'text-sky-300/90',
};

const THEMES: Record<string, AgentTheme> = {
  'claude-code': {
    stripe: 'from-orange-400 via-amber-400 to-rose-400',
    card: 'border-orange-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(251,146,60,0.14),transparent_62%)] hover:border-orange-400/60 hover:shadow-[0_0_24px_rgba(251,146,60,0.16)]',
    limitsBox: 'border-orange-400/25 bg-orange-950/25',
    groupText: 'text-orange-300',
    planPill: 'border-orange-400/30 bg-orange-500/12 text-orange-200',
    primaryBtn: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-400 hover:to-amber-400 shadow-[0_2px_12px_rgba(249,115,22,0.3)]',
    vendorText: 'text-orange-300/90',
  },
  codex: {
    stripe: 'from-emerald-400 via-teal-400 to-cyan-400',
    card: 'border-emerald-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(16,185,129,0.14),transparent_62%)] hover:border-emerald-400/60 hover:shadow-[0_0_24px_rgba(16,185,129,0.16)]',
    limitsBox: 'border-emerald-400/25 bg-emerald-950/25',
    groupText: 'text-emerald-300',
    planPill: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
    primaryBtn: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-400 hover:to-teal-400 shadow-[0_2px_12px_rgba(16,185,129,0.3)]',
    vendorText: 'text-emerald-300/90',
  },
  'antigravity-cli': {
    stripe: 'from-blue-400 via-cyan-300 to-violet-400',
    card: 'border-cyan-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(56,189,248,0.15),rgba(139,92,246,0.06)_40%,transparent_68%)] hover:border-cyan-400/60 hover:shadow-[0_0_24px_rgba(56,189,248,0.18)]',
    limitsBox: 'border-cyan-400/25 bg-cyan-950/25',
    groupText: 'text-cyan-300',
    planPill: 'border-cyan-400/30 bg-cyan-500/12 text-cyan-200',
    primaryBtn: 'bg-gradient-to-r from-blue-500 via-cyan-500 to-violet-500 text-white hover:from-blue-400 hover:via-cyan-400 hover:to-violet-400 shadow-[0_2px_12px_rgba(56,189,248,0.3)]',
    vendorText: 'text-cyan-300/90',
  },
  'gemini-cli': {
    stripe: 'from-indigo-400 via-violet-400 to-sky-400',
    card: 'border-indigo-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(129,140,248,0.14),transparent_62%)] hover:border-indigo-400/60 hover:shadow-[0_0_24px_rgba(129,140,248,0.16)]',
    limitsBox: 'border-indigo-400/25 bg-indigo-950/25',
    groupText: 'text-indigo-300',
    planPill: 'border-indigo-400/30 bg-indigo-500/12 text-indigo-200',
    primaryBtn: 'bg-gradient-to-r from-indigo-500 to-sky-500 text-white hover:from-indigo-400 hover:to-sky-400 shadow-[0_2px_12px_rgba(99,102,241,0.3)]',
    vendorText: 'text-indigo-300/90',
  },
  'copilot-cli': {
    stripe: 'from-purple-400 via-fuchsia-400 to-pink-400',
    card: 'border-purple-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(192,132,252,0.14),transparent_62%)] hover:border-purple-400/60 hover:shadow-[0_0_24px_rgba(192,132,252,0.16)]',
    limitsBox: 'border-purple-400/25 bg-purple-950/25',
    groupText: 'text-purple-300',
    planPill: 'border-purple-400/30 bg-purple-500/12 text-purple-200',
    primaryBtn: 'bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white hover:from-purple-400 hover:to-fuchsia-400 shadow-[0_2px_12px_rgba(168,85,247,0.3)]',
    vendorText: 'text-purple-300/90',
  },
  pi: {
    stripe: 'from-cyan-400 via-sky-400 to-blue-500',
    card: 'border-sky-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(14,165,233,0.14),transparent_62%)] hover:border-sky-400/60 hover:shadow-[0_0_24px_rgba(14,165,233,0.16)]',
    limitsBox: 'border-sky-400/25 bg-sky-950/25',
    groupText: 'text-sky-300',
    planPill: 'border-sky-400/30 bg-sky-500/12 text-sky-200',
    primaryBtn: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:from-cyan-400 hover:to-blue-500 shadow-[0_2px_12px_rgba(14,165,233,0.3)]',
    vendorText: 'text-sky-300/90',
  },
  hermes: {
    stripe: 'from-amber-400 via-yellow-400 to-orange-400',
    card: 'border-amber-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(245,158,11,0.14),transparent_62%)] hover:border-amber-400/60 hover:shadow-[0_0_24px_rgba(245,158,11,0.16)]',
    limitsBox: 'border-amber-400/25 bg-amber-950/25',
    groupText: 'text-amber-300',
    planPill: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
    primaryBtn: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-400 hover:to-orange-400 shadow-[0_2px_12px_rgba(245,158,11,0.3)]',
    vendorText: 'text-amber-300/90',
  },
  orca: {
    stripe: 'from-rose-400 via-pink-400 to-fuchsia-400',
    card: 'border-rose-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(244,63,94,0.14),transparent_62%)] hover:border-rose-400/60 hover:shadow-[0_0_24px_rgba(244,63,94,0.16)]',
    limitsBox: 'border-rose-400/25 bg-rose-950/25',
    groupText: 'text-rose-300',
    planPill: 'border-rose-400/30 bg-rose-500/12 text-rose-200',
    primaryBtn: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white hover:from-rose-400 hover:to-pink-400 shadow-[0_2px_12px_rgba(244,63,94,0.3)]',
    vendorText: 'text-rose-300/90',
  },
  opencode: {
    stripe: 'from-teal-400 via-cyan-400 to-emerald-400',
    card: 'border-teal-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(20,184,166,0.14),transparent_62%)] hover:border-teal-400/60 hover:shadow-[0_0_24px_rgba(20,184,166,0.16)]',
    limitsBox: 'border-teal-400/25 bg-teal-950/25',
    groupText: 'text-teal-300',
    planPill: 'border-teal-400/30 bg-teal-500/12 text-teal-200',
    primaryBtn: 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white hover:from-teal-400 hover:to-cyan-400 shadow-[0_2px_12px_rgba(20,184,166,0.3)]',
    vendorText: 'text-teal-300/90',
  },
  'cursor-cli': {
    stripe: 'from-sky-400 via-indigo-400 to-violet-400',
    card: 'border-sky-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(56,189,248,0.14),transparent_62%)] hover:border-sky-400/60 hover:shadow-[0_0_24px_rgba(56,189,248,0.16)]',
    limitsBox: 'border-sky-400/25 bg-sky-950/25',
    groupText: 'text-sky-300',
    planPill: 'border-sky-400/30 bg-sky-500/12 text-sky-200',
    primaryBtn: 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white hover:from-sky-400 hover:to-indigo-400 shadow-[0_2px_12px_rgba(56,189,248,0.3)]',
    vendorText: 'text-sky-300/90',
  },
  'qwen-code': {
    stripe: 'from-violet-400 via-purple-400 to-indigo-400',
    card: 'border-violet-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(139,92,246,0.14),transparent_62%)] hover:border-violet-400/60 hover:shadow-[0_0_24px_rgba(139,92,246,0.16)]',
    limitsBox: 'border-violet-400/25 bg-violet-950/25',
    groupText: 'text-violet-300',
    planPill: 'border-violet-400/30 bg-violet-500/12 text-violet-200',
    primaryBtn: 'bg-gradient-to-r from-violet-500 to-purple-500 text-white hover:from-violet-400 hover:to-purple-400 shadow-[0_2px_12px_rgba(139,92,246,0.3)]',
    vendorText: 'text-violet-300/90',
  },
  amp: {
    stripe: 'from-rose-500 via-red-400 to-orange-400',
    card: 'border-rose-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(225,29,72,0.14),transparent_62%)] hover:border-rose-400/60 hover:shadow-[0_0_24px_rgba(225,29,72,0.16)]',
    limitsBox: 'border-rose-400/25 bg-rose-950/25',
    groupText: 'text-rose-300',
    planPill: 'border-rose-400/30 bg-rose-500/12 text-rose-200',
    primaryBtn: 'bg-gradient-to-r from-rose-500 to-red-500 text-white hover:from-rose-400 hover:to-red-400 shadow-[0_2px_12px_rgba(225,29,72,0.3)]',
    vendorText: 'text-rose-300/90',
  },
  'kiro-cli': {
    stripe: 'from-purple-400 via-violet-400 to-fuchsia-400',
    card: 'border-purple-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(168,85,247,0.14),transparent_62%)] hover:border-purple-400/60 hover:shadow-[0_0_24px_rgba(168,85,247,0.16)]',
    limitsBox: 'border-purple-400/25 bg-purple-950/25',
    groupText: 'text-purple-300',
    planPill: 'border-purple-400/30 bg-purple-500/12 text-purple-200',
    primaryBtn: 'bg-gradient-to-r from-purple-500 to-violet-500 text-white hover:from-purple-400 hover:to-violet-400 shadow-[0_2px_12px_rgba(168,85,247,0.3)]',
    vendorText: 'text-purple-300/90',
  },
  'kimi-cli': {
    stripe: 'from-blue-400 via-cyan-400 to-sky-400',
    card: 'border-blue-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(59,130,246,0.14),transparent_62%)] hover:border-blue-400/60 hover:shadow-[0_0_24px_rgba(59,130,246,0.16)]',
    limitsBox: 'border-blue-400/25 bg-blue-950/25',
    groupText: 'text-blue-300',
    planPill: 'border-blue-400/30 bg-blue-500/12 text-blue-200',
    primaryBtn: 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white hover:from-blue-400 hover:to-cyan-400 shadow-[0_2px_12px_rgba(59,130,246,0.3)]',
    vendorText: 'text-blue-300/90',
  },
  droid: {
    stripe: 'from-orange-500 via-amber-400 to-yellow-400',
    card: 'border-orange-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(234,88,12,0.14),transparent_62%)] hover:border-orange-400/60 hover:shadow-[0_0_24px_rgba(234,88,12,0.16)]',
    limitsBox: 'border-orange-400/25 bg-orange-950/25',
    groupText: 'text-orange-300',
    planPill: 'border-orange-400/30 bg-orange-500/12 text-orange-200',
    primaryBtn: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-400 hover:to-amber-400 shadow-[0_2px_12px_rgba(234,88,12,0.3)]',
    vendorText: 'text-orange-300/90',
  },
  auggie: {
    stripe: 'from-indigo-400 via-blue-400 to-cyan-400',
    card: 'border-indigo-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(99,102,241,0.14),transparent_62%)] hover:border-indigo-400/60 hover:shadow-[0_0_24px_rgba(99,102,241,0.16)]',
    limitsBox: 'border-indigo-400/25 bg-indigo-950/25',
    groupText: 'text-indigo-300',
    planPill: 'border-indigo-400/30 bg-indigo-500/12 text-indigo-200',
    primaryBtn: 'bg-gradient-to-r from-indigo-500 to-blue-500 text-white hover:from-indigo-400 hover:to-blue-400 shadow-[0_2px_12px_rgba(99,102,241,0.3)]',
    vendorText: 'text-indigo-300/90',
  },
  goose: {
    stripe: 'from-lime-400 via-emerald-400 to-teal-400',
    card: 'border-lime-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(132,204,22,0.14),transparent_62%)] hover:border-lime-400/60 hover:shadow-[0_0_24px_rgba(132,204,22,0.16)]',
    limitsBox: 'border-lime-400/25 bg-lime-950/25',
    groupText: 'text-lime-300',
    planPill: 'border-lime-400/30 bg-lime-500/12 text-lime-200',
    primaryBtn: 'bg-gradient-to-r from-lime-500 to-emerald-500 text-white hover:from-lime-400 hover:to-emerald-400 shadow-[0_2px_12px_rgba(132,204,22,0.3)]',
    vendorText: 'text-lime-300/90',
  },
  'mistral-vibe': {
    stripe: 'from-amber-400 via-orange-400 to-red-400',
    card: 'border-amber-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(245,158,11,0.14),transparent_62%)] hover:border-amber-400/60 hover:shadow-[0_0_24px_rgba(245,158,11,0.16)]',
    limitsBox: 'border-amber-400/25 bg-amber-950/25',
    groupText: 'text-amber-300',
    planPill: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
    primaryBtn: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-400 hover:to-orange-400 shadow-[0_2px_12px_rgba(245,158,11,0.3)]',
    vendorText: 'text-amber-300/90',
  },
  aider: {
    stripe: 'from-green-400 via-emerald-400 to-teal-400',
    card: 'border-green-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(34,197,94,0.14),transparent_62%)] hover:border-green-400/60 hover:shadow-[0_0_24px_rgba(34,197,94,0.16)]',
    limitsBox: 'border-green-400/25 bg-green-950/25',
    groupText: 'text-green-300',
    planPill: 'border-green-400/30 bg-green-500/12 text-green-200',
    primaryBtn: 'bg-gradient-to-r from-green-500 to-emerald-500 text-white hover:from-green-400 hover:to-emerald-400 shadow-[0_2px_12px_rgba(34,197,94,0.3)]',
    vendorText: 'text-green-300/90',
  },
  crush: {
    stripe: 'from-pink-400 via-fuchsia-400 to-purple-400',
    card: 'border-pink-400/30 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(236,72,153,0.14),transparent_62%)] hover:border-pink-400/60 hover:shadow-[0_0_24px_rgba(236,72,153,0.16)]',
    limitsBox: 'border-pink-400/25 bg-pink-950/25',
    groupText: 'text-pink-300',
    planPill: 'border-pink-400/30 bg-pink-500/12 text-pink-200',
    primaryBtn: 'bg-gradient-to-r from-pink-500 to-fuchsia-500 text-white hover:from-pink-400 hover:to-fuchsia-400 shadow-[0_2px_12px_rgba(236,72,153,0.3)]',
    vendorText: 'text-pink-300/90',
  },
};

export function agentTheme(key: string): AgentTheme {
  return THEMES[key] ?? DEFAULT_THEME;
}
