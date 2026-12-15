// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ImageItem } from '@servix/types';
import { MoreVertical } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type ImageAction = 'run' | 'pull' | 'remove';

/** ⋮ menu of an image: start a container from it, download it again, remove it. */
export function ImageRowMenu({ i, onAction, className = 'flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] text-ink-2 hover:bg-white/5 hover:text-white' }: { i: ImageItem; onAction: (a: ImageAction) => void; className?: string }) {
  const tagged = i.tag !== '<none>';
  const items: [ImageAction, string, boolean][] = [
    ['run', 'Create container…', tagged],
    ['pull', 'Pull again (update)', tagged],
    ['remove', 'Remove…', true],
  ];
  return (
    <MenuButton label={t('Actions for {repository}:{tag}', { repository: i.repository, tag: i.tag })} trigger={<MoreVertical className="h-[0.85rem] w-[0.85rem]" />} className={className} menuClassName="w-[11rem]">
      {(close) =>
        items
          .filter(([, , show]) => show)
          .map(([a, label]) => (
            <button
              key={a}
              role="menuitem"
              type="button"
              onClick={() => {
                close();
                onAction(a);
              }}
              className={`${menuItem} ${a === 'remove' ? 'text-red' : ''}`}
            >
              {label}
            </button>
          ))
      }
    </MenuButton>
  );
}
