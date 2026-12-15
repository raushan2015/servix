// Author: RAUSHAN KUMAR CHAUDHARY
import { Search } from 'lucide-react';

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="flex h-[1.85rem] min-w-0 flex-1 items-center gap-[0.45rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.55rem]">
      <Search className="h-[0.85rem] w-[0.85rem] shrink-0 text-ink-2" />
      <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[0.74rem] text-white outline-none placeholder:text-subtle" />
    </label>
  );
}
