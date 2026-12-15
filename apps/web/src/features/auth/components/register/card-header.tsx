// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideIcon } from 'lucide-react';

/** Icon + title + subtitle at the top of a Register card. */
export function CardHeader({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-[1.5rem]">
      <Icon className="h-[2.1rem] w-[2.1rem] text-[#2f6fe8]" strokeWidth={1.6} />
      <div>
        <h2 className="text-[1.25rem] font-semibold text-[#0f1a2c]">{title}</h2>
        <p className="text-[0.85rem] text-[#2c3748]">{sub}</p>
      </div>
    </div>
  );
}
