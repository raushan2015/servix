// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from '@/lib/i18n';

/** Four bars for a signal of 0–100. */
export function WifiSignal({ signal }: { signal: number }) {
  const lit = signal >= 75 ? 4 : signal >= 50 ? 3 : signal >= 25 ? 2 : 1;
  return (
    <span role="img" aria-label={t('Signal {signal}%', { signal })} title={t('Signal {signal}%', { signal })} className="inline-flex h-[0.9rem] items-end gap-[0.12rem]">
      {[1, 2, 3, 4].map((b) => (
        <span key={b} className={`w-[0.2rem] rounded-[0.05rem] ${b <= lit ? 'bg-brand' : 'bg-white/15'}`} style={{ height: `${b * 25}%` }} />
      ))}
    </span>
  );
}
