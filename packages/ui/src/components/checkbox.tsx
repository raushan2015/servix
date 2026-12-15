// Author: RAUSHAN KUMAR CHAUDHARY
import { Check } from './icons';
import { cn } from '../cn';

/** Visual checkbox square (the input is handled by the parent label). */
export function CheckBox({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-[1rem] w-[1rem] shrink-0 items-center justify-center rounded-[0.22rem] border',
        checked ? 'border-[#1895fd] bg-[#1895fd] text-white' : 'border-muted/60 bg-transparent',
        className,
      )}
    >
      {checked && <Check className="h-[0.75rem] w-[0.75rem]" strokeWidth={3} />}
    </span>
  );
}
