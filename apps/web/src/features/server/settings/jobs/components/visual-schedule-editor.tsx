// Author: RAUSHAN KUMAR CHAUDHARY
'use client';


import { t } from '@/lib/i18n';
type Freq = 'minutes' | 'hourly' | 'daily' | 'weekly' | 'monthly';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Read a simple expression back into the editor; null when it is more than the editor can show. */
function parse(expr: string): { freq: Freq; every: number; minute: number; hour: number; weekday: number; day: number } | null {
  const [mi = '', h = '', d = '', mo = '', w = ''] = expr.trim().split(/\s+/);
  const base = { every: 15, minute: 0, hour: 2, weekday: 0, day: 1 };
  if (/^\*\/\d+$/.test(mi) && h === '*' && d === '*' && mo === '*' && w === '*') return { ...base, freq: 'minutes', every: Number(mi.slice(2)) };
  if (!/^\d+$/.test(mi)) return null;
  if (h === '*' && d === '*' && mo === '*' && w === '*') return { ...base, freq: 'hourly', minute: +mi };
  if (!/^\d+$/.test(h) || mo !== '*') return null;
  if (d === '*' && w === '*') return { ...base, freq: 'daily', minute: +mi, hour: +h };
  if (d === '*' && /^[0-7]$/.test(w)) return { ...base, freq: 'weekly', minute: +mi, hour: +h, weekday: +w % 7 };
  if (/^\d+$/.test(d) && w === '*') return { ...base, freq: 'monthly', minute: +mi, hour: +h, day: +d };
  return null;
}

function build(v: NonNullable<ReturnType<typeof parse>>): string {
  if (v.freq === 'minutes') return `*/${v.every} * * * *`;
  if (v.freq === 'hourly') return `${v.minute} * * * *`;
  if (v.freq === 'daily') return `${v.minute} ${v.hour} * * *`;
  if (v.freq === 'weekly') return `${v.minute} ${v.hour} * * ${v.weekday}`;
  return `${v.minute} ${v.hour} ${v.day} * *`;
}

const input = 'h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.5rem] text-[0.76rem] text-white';

/** Frequency + time pickers that write a cron expression. */
export function VisualScheduleEditor({ expr, disabled, onChange }: { expr: string; disabled: boolean; onChange: (e: string) => void }) {
  const v = parse(expr) ?? { freq: 'daily' as Freq, every: 15, minute: 0, hour: 2, weekday: 0, day: 1 };
  const custom = !parse(expr);
  const set = (p: Partial<typeof v>) => onChange(build({ ...v, ...p }));
  const time = `${String(v.hour).padStart(2, '0')}:${String(v.minute).padStart(2, '0')}`;
  return (
    <div className="mt-[0.55rem] space-y-[0.5rem] text-[0.76rem] text-ink">
      {custom && <p className="text-amber">{t('This schedule is more detailed than the visual editor can show; choosing below replaces it.')}</p>}
      <div className="flex items-center gap-[0.6rem]">
        <span className="w-[4.5rem]">{t('Runs')}</span>
        <select aria-label={t('Frequency')} disabled={disabled} value={v.freq} onChange={(e) => set({ freq: e.target.value as Freq })} className={`${input} flex-1`}>
          <option value="minutes">{t('Every few minutes')}</option>
          <option value="hourly">{t('Every hour')}</option>
          <option value="daily">{t('Every day')}</option>
          <option value="weekly">{t('Every week')}</option>
          <option value="monthly">{t('Every month')}</option>
        </select>
      </div>
      <div className="flex items-center gap-[0.6rem]">
        {v.freq === 'minutes' && (
          <>
            <span className="w-[4.5rem]">{t('Every')}</span>
            <select aria-label={t('Minutes')} disabled={disabled} value={v.every} onChange={(e) => set({ every: Number(e.target.value) })} className={`${input} flex-1`}>
              {[1, 2, 5, 10, 15, 20, 30].map((n) => (
                <option key={n} value={n}>
                  {n} {t('minute')}{n === 1 ? '' : 's'}
                </option>
              ))}
            </select>
          </>
        )}
        {v.freq === 'hourly' && (
          <>
            <span className="w-[4.5rem]">{t('At minute')}</span>
            <input type="number" min={0} max={59} disabled={disabled} value={v.minute} onChange={(e) => set({ minute: Math.min(59, Math.max(0, Number(e.target.value) || 0)) })} className={`${input} w-[5rem]`} />
          </>
        )}
        {(v.freq === 'daily' || v.freq === 'weekly' || v.freq === 'monthly') && (
          <>
            <span className="w-[4.5rem]">{t('At')}</span>
            <input
              type="time"
              disabled={disabled}
              value={time}
              onChange={(e) => {
                const [h = '0', m = '0'] = e.target.value.split(':');
                set({ hour: Number(h), minute: Number(m) });
              }}
              className={`${input} w-[6.5rem] [color-scheme:dark]`}
            />
            {v.freq === 'weekly' && (
              <select aria-label={t('Weekday')} disabled={disabled} value={v.weekday} onChange={(e) => set({ weekday: Number(e.target.value) })} className={`${input} flex-1`}>
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {t('on {d}', { d })}
                  </option>
                ))}
              </select>
            )}
            {v.freq === 'monthly' && (
              <select aria-label={t('Day of month')} disabled={disabled} value={v.day} onChange={(e) => set({ day: Number(e.target.value) })} className={`${input} flex-1`}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {t('on day {d}', { d })}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
      </div>
    </div>
  );
}
