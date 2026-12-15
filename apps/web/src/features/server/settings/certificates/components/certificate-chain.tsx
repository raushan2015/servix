// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Eye } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import type { CertificateInfo } from '@servix/types';
import { t } from '@/lib/i18n';

/** The trust chain stored on disk for the selected certificate (leaf → root). */
export function CertificateChain({ cert }: { cert: CertificateInfo | undefined }) {
  const [viewing, setViewing] = useState(false);
  const links = cert?.chain ?? [];

  return (
    <Panel title={t('Certificate Chain')} subtitle={t('The trust chain stored on disk for the selected certificate.')} tight>
      {viewing && cert?.pem && <TextViewerDialog title={t('Full certificate chain')} fileName={`${cert.name}.pem`} text={cert.pem} onClose={() => setViewing(false)} />}

      <div className="flex min-h-0 flex-1 flex-col px-[1.2rem] py-[1rem]">
        <div className="flex flex-col">
          {links.map((node, i) => (
            <div key={i} className="relative flex items-start gap-[1rem]">
              {i < links.length - 1 && <div className="absolute top-[1.8rem] left-[0.7rem] h-[calc(100%-0.6rem)] w-[2px] bg-green" />}
              {i > 0 && <div className="absolute top-[-0.6rem] left-[0.55rem] h-[0.6rem] w-[0px] border-l-[2px] border-l-green" />}
              <div className="relative z-10 flex h-[1.5rem] w-[1.5rem] shrink-0 items-center justify-center rounded-full bg-green text-panel">
                <Check className="h-[0.9rem] w-[0.9rem]" />
              </div>
              <div className="mb-[1.5rem] flex flex-col">
                <div className="text-[0.8rem] font-medium text-white">{node.title}</div>
                <div className="text-[0.74rem] text-ink-2">({node.type})</div>
                <div className="text-[0.7rem] text-ink-2">{t('Valid: {valid}', { valid: node.valid })}</div>
              </div>
            </div>
          ))}
          {!links.length && <div className="text-[0.78rem] text-ink-2">{t('Select a certificate to see its chain.')}</div>}
        </div>

        <div className="mt-auto pt-[1rem]">
          <Btn icon={<Eye className="h-[0.9rem] w-[0.9rem]" />} className="w-full justify-center" disabled={!cert?.pem} onClick={() => setViewing(true)}>
            {t('View Full Chain')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
