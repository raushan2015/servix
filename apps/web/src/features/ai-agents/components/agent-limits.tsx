// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RuntimeToolLimit } from '@servix/types';
import { CalendarDays, Clock, Gauge } from 'lucide-react';
import { t } from '@/lib/i18n';
import type { AgentTheme } from '../agent-themes';

function windowLabel(limit: RuntimeToolLimit): string {
  if (limit.window === '5h') return t('5-hour limit');
  if (limit.window === 'weekly') return t('Weekly limit');
  return t('{window} limit', { window: limit.label });
}

function resetIn(iso: string | null, now: number): string | null {
  if (!iso || !now) return null;
  const diffMin = Math.round((Date.parse(iso) - now) / 60_000);
  if (!Number.isFinite(diffMin) || diffMin <= 0) return null;
  if (diffMin < 60) return t('resets in {m}m', { m: diffMin });
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) return mins > 0 ? t('resets in {h}h {m}m', { h: hours, m: mins }) : t('resets in {h}h', { h: hours });
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH > 0 ? t('resets in {d}d {h}h', { d: days, h: remH }) : t('resets in {d}d', { d: days });
}

/** Semantic bar colors by remaining percentage (higher = healthier). */
function tone(pct: number): { bar: string; text: string; glow: string } {
  if (pct >= 70) {
    return {
      bar: 'from-emerald-400 via-teal-400 to-cyan-400',
      text: 'text-emerald-300',
      glow: 'shadow-[0_0_10px_rgba(45,212,191,0.45)]',
    };
  }
  if (pct >= 35) {
    return {
      bar: 'from-amber-400 via-yellow-300 to-orange-400',
      text: 'text-amber-300',
      glow: 'shadow-[0_0_10px_rgba(251,191,36,0.45)]',
    };
  }
  return {
    bar: 'from-rose-500 via-red-500 to-pink-500',
    text: 'text-rose-300',
    glow: 'shadow-[0_0_10px_rgba(244,63,94,0.5)]',
  };
}

function WindowIcon({ window }: { window: RuntimeToolLimit['window'] }) {
  if (window === '5h') return <Clock className="h-[0.72rem] w-[0.72rem] shrink-0 text-cyan-300" aria-hidden="true" />;
  if (window === 'weekly') return <CalendarDays className="h-[0.72rem] w-[0.72rem] shrink-0 text-violet-300" aria-hidden="true" />;
  return <Gauge className="h-[0.72rem] w-[0.72rem] shrink-0 text-teal-300" aria-hidden="true" />;
}

/** Colorful 5-hour and weekly availability bars reported by an AI agent CLI. */
export function AgentLimits({ limits, now, theme }: { limits: RuntimeToolLimit[]; now: number; theme: AgentTheme }) {
  if (!limits.length) return null;

  const groups: { name: string | null; items: RuntimeToolLimit[] }[] = [];
  for (const item of limits) {
    const existing = groups.find((g) => g.name === item.group);
    if (existing) existing.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  }

  return (
    <div className={`mt-[0.6rem] space-y-[0.5rem] rounded-[0.45rem] border p-[0.5rem] ${theme.limitsBox}`}>
      {groups.map((g, idx) => (
        <div key={g.name ?? '__default'} className={`space-y-[0.34rem] ${idx > 0 ? 'border-t border-white/10 pt-[0.45rem]' : ''}`}>
          {g.name && <p className={`truncate text-[0.66rem] font-semibold tracking-[0.02em] ${theme.groupText}`}>{g.name}</p>}
          {g.items.map((limit) => {
            const pct = Math.max(0, Math.min(100, Math.round(limit.availablePct)));
            const style = tone(pct);
            const label = windowLabel(limit);
            const reset = resetIn(limit.resetsAt, now);
            return (
              <div key={`${limit.group ?? ''}-${limit.window}-${limit.label}`} className="space-y-[0.18rem]">
                <div className="flex items-baseline justify-between gap-[0.4rem] text-[0.68rem]">
                  <span className="flex min-w-0 items-center gap-[0.3rem] font-medium text-ink">
                    <WindowIcon window={limit.window} />
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-[0.35rem]">
                    {reset && (
                      <span className="text-[0.6rem] text-muted" suppressHydrationWarning>
                        {reset}
                      </span>
                    )}
                    <span className={`font-semibold tabular-nums ${style.text}`}>{t('{pct}% left', { pct })}</span>
                  </span>
                </div>
                <div
                  role="meter"
                  aria-label={g.name ? `${g.name} — ${label}` : label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                  aria-valuetext={t('{pct}% available', { pct })}
                  className="relative h-[0.55rem] w-full overflow-hidden rounded-full border border-white/12 bg-[#071426]"
                >
                  <div
                    className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-500 motion-reduce:transition-none ${style.bar} ${pct > 0 ? style.glow : ''}`}
                    style={{ width: `${pct > 0 ? Math.max(3, pct) : 0}%` }}
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-white/10" />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/10" />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-white/10" />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
