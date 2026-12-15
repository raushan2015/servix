// Author: RAUSHAN KUMAR CHAUDHARY
/** Round radio with a title and a hint line, in the mockups' style. */
export function RadioOption({ name, checked, disabled, onChange, title, hint }: { name: string; checked: boolean; disabled: boolean; onChange: () => void; title: string; hint?: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-[0.6rem] ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} className="peer sr-only" />
      <span className={`mt-[0.1rem] flex h-[1.1rem] w-[1.1rem] shrink-0 items-center justify-center rounded-full border-2 ${checked ? 'border-[#2b8dff]' : 'border-ink-2'} peer-focus-visible:ring-2 peer-focus-visible:ring-brand`}>{checked && <span className="h-[0.5rem] w-[0.5rem] rounded-full bg-[#2b8dff]" />}</span>
      <span>
        <span className="block text-[0.78rem] text-white">{title}</span>
        {hint && <span className="block text-[0.7rem] text-ink">{hint}</span>}
      </span>
    </label>
  );
}
