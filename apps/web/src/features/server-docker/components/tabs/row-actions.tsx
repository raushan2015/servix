// Author: RAUSHAN KUMAR CHAUDHARY
import { Trash2 } from 'lucide-react';

export function DeleteButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] text-ink-2 hover:bg-red/10 hover:text-red disabled:opacity-30">
      <Trash2 className="h-[0.85rem] w-[0.85rem]" />
    </button>
  );
}

export const TH = 'sticky top-0 bg-panel-2 px-[0.8rem] py-[0.45rem] text-left text-[0.7rem] font-normal text-muted uppercase';
export const TD = 'border-b border-line-soft px-[0.8rem] py-[0.45rem]';
