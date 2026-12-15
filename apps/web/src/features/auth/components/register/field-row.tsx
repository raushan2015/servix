// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';

/** Icon column + label + control, as on the Register mockup. */
export function FieldRow({
  icon: Icon,
  label,
  required,
  optional,
  compact,
  children,
}: {
  icon: LucideIcon;
  label: string;
  required?: boolean;
  optional?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[2.25rem_1fr] items-start">
      <Icon className="mt-[0.1rem] h-[1.2rem] w-[1.2rem] text-[#3b4658]" strokeWidth={1.5} />
      <label className="block leading-[1.1rem]">
        <span className="text-[0.9rem] leading-[1.1rem] text-[#111c2d]">
          {label}
          {required && <span className="ml-[0.3rem]">*</span>}
          {optional && <span className="ml-[0.3rem] text-[#5a6577]">{t('(Optional)')}</span>}
        </span>
        <span className={`block ${compact ? 'mt-[0.35rem]' : 'mt-[0.45rem]'}`}>{children}</span>
      </label>
    </div>
  );
}
