// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostBoard } from '@servix/types';
import { Check, CircuitBoard, Copy } from 'lucide-react';
import { useState } from 'react';
import { Card } from './card';
import { t } from '@/lib/i18n';

export function MotherboardCard({ board, onMore }: { board: HostBoard; onMore: () => void }) {
  const [copied, setCopied] = useState(false);
  const rows: [string, React.ReactNode][] = [
    ['Manufacturer', board.manufacturer],
    ['Model', board.product && board.model && board.product !== board.model ? `${board.model} (${board.product})` : (board.model ?? board.product)],
    ['BIOS Version', board.biosVersion],
    ['BIOS Date', board.biosDate],
    ['Chipset', board.chipset],
    [
      'System UUID',
      board.uuid && (
        <span key="uuid" className="flex items-center gap-[0.45rem]">
          <span className="truncate">{board.uuid}</span>
          <button
            type="button"
            title={t('Copy (masked)')}
            aria-label={t('Copy system UUID')}
            onClick={() => {
              void navigator.clipboard.writeText(board.uuid!);
              setCopied(true);
            }}
            className="text-ink-2 hover:text-white"
          >
            {copied ? <Check className="h-[0.9rem] w-[0.9rem] text-green" /> : <Copy className="h-[0.9rem] w-[0.9rem]" />}
          </button>
        </span>
      ),
    ],
  ];
  return (
    <Card icon={CircuitBoard} title={t('Motherboard')} onMore={onMore}>
      <dl className="mt-[0.7rem] flex flex-1 flex-col justify-around pb-[0.6rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7rem_minmax(0,1fr)] items-center border-b border-line-soft py-[0.35rem] text-[0.8rem] last:border-0">
            <dt className="text-ink-2">{k}</dt>
            <dd className="truncate text-white">{v ?? <span className="text-muted">{t('Not reported')}</span>}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
