// Author: RAUSHAN KUMAR CHAUDHARY
/** Search box + count tabs above a table ("All (5)", "Regular (3)"…). */
export function FilterTabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string, number][]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="flex gap-[0.3rem]">
      {tabs.map(([t, label, n]) => (
        <button key={t} type="button" role="tab" aria-selected={value === t} onClick={() => onChange(t)} className={`h-[1.85rem] min-w-[4.9rem] rounded-[0.3rem] border px-[0.6rem] text-[0.72rem] whitespace-nowrap ${value === t ? 'border-brand-deep bg-brand-deep text-white' : 'border-line text-ink hover:text-white'}`}>
          {label} ({n})
        </button>
      ))}
    </div>
  );
}
