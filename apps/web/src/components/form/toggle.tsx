// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

/** On/off switch (role="switch"). */
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={
        'relative inline-flex h-[1.3rem] w-[2.35rem] shrink-0 items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-50 ' +
        (checked ? 'border-brand bg-brand-deep' : 'border-line-strong bg-field')
      }
    >
      <span className={'inline-block h-[0.95rem] w-[0.95rem] rounded-full bg-white shadow transition-transform ' + (checked ? 'translate-x-[1.15rem]' : 'translate-x-[0.15rem]')} />
    </button>
  );
}
