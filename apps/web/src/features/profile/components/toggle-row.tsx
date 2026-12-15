// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideIcon } from 'lucide-react';
import { Toggle } from '@/components/form/toggle';

/** Icon + title + description + switch (Notifications / Preferences). */
export function ToggleRow({
  icon: Icon,
  title,
  sub,
  checked,
  onChange,
  disabled,
}: {
  icon: LucideIcon;
  title: string;
  sub: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-[0.9rem] rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.9rem] py-[0.7rem]">
      <span className="flex h-[2.3rem] w-[2.3rem] shrink-0 items-center justify-center rounded-[0.4rem] bg-[#0d2a4f] text-brand-2">
        <Icon className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.88rem] text-ink">{title}</span>
        <span className="block text-[0.76rem] text-ink-2">{sub}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}
