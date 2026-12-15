// Author: RAUSHAN KUMAR CHAUDHARY
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Page numbers ("1 2 3 4 5 … 24") with previous/next. */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const nums: (number | '…')[] = [];
  if (pages <= 7) for (let i = 1; i <= pages; i++) nums.push(i);
  else {
    const around = [page - 1, page, page + 1].filter((n) => n > 1 && n < pages);
    nums.push(1);
    if (around[0]! > 2) nums.push('…');
    nums.push(...around);
    if (around[around.length - 1]! < pages - 1) nums.push('…');
    nums.push(pages);
  }
  const cell = 'flex h-[1.75rem] min-w-[1.75rem] items-center justify-center rounded-[0.3rem] px-[0.3rem] text-[0.76rem]';
  return (
    <nav aria-label={t('Pages')} className="flex items-center gap-[0.35rem]">
      {nums.map((n, i) =>
        n === '…' ? (
          <span key={`e${i}`} className={`${cell} text-ink-2`}>
            …
          </span>
        ) : (
          <button key={n} type="button" aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)} className={`${cell} ${n === page ? 'bg-brand-deep text-white' : 'text-ink-2 hover:text-white'}`}>
            {n}
          </button>
        ),
      )}
      {pages > 1 && (
        <>
          <button type="button" aria-label={t('Previous page')} disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${cell} text-ink-2 hover:text-white disabled:opacity-30`}>
            <ChevronLeft className="h-[0.9rem] w-[0.9rem]" />
          </button>
          <button type="button" aria-label={t('Next page')} disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${cell} text-ink-2 hover:text-white disabled:opacity-30`}>
            <ChevronRight className="h-[0.9rem] w-[0.9rem]" />
          </button>
        </>
      )}
    </nav>
  );
}
