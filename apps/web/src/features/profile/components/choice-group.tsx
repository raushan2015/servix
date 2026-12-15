// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideIcon } from 'lucide-react';

/** Radio cards (Theme, Date format). */
export function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; sub?: string; icon?: LucideIcon }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-[0.5rem] text-[0.82rem] text-ink-2">{label}</legend>
      <div className="grid gap-[0.6rem]" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
        {options.map(({ value: v, label: l, sub, icon: Icon }) => {
          const on = v === value;
          return (
            <label
              key={v}
              className={`flex cursor-pointer items-center gap-[0.6rem] rounded-[0.45rem] border px-[0.8rem] py-[0.65rem] ${on ? 'border-brand bg-[#0e2a55]' : 'border-line bg-panel-2/60 hover:border-line-strong'}`}
            >
              <input type="radio" className="sr-only" name={label} checked={on} onChange={() => onChange(v)} />
              {Icon && <Icon className={`h-[1.1rem] w-[1.1rem] ${on ? 'text-brand-2' : 'text-ink-2'}`} />}
              <span className="min-w-0">
                <span className="block text-[0.86rem] text-ink">{l}</span>
                {sub && <span className="block truncate text-[0.72rem] text-muted">{sub}</span>}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
