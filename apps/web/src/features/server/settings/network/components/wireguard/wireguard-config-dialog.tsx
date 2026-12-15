// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../../components/btn';
import { t } from '@/lib/i18n';

/** A device's configuration: a QR code for the phone app, the text, and a file to download. */
export function WireguardConfigDialog({ name, config, onClose }: { name: string; config: string; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    // Drawn in the browser: the private key in it goes nowhere else.
    void QRCode.toString(config, { type: 'svg', margin: 1, width: 240, errorCorrectionLevel: 'L', color: { dark: '#000000', light: '#ffffff' } }).then(setQr, () => setQr(null));
  }, [config]);
  const file = `${name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'wireguard'}.conf`;

  return (
    <Dialog
      title={t('Configuration for {name}', { name })}
      subtitle={t("Scan the code with the WireGuard app on a phone, or import the file on a computer. It holds this device's private key: hand it to nobody else.")}
      width="46rem"
      onClose={onClose}
      footer={
        <div className="flex w-full justify-end gap-[0.5rem]">
          <Btn
            onClick={() =>
              void navigator.clipboard?.writeText(config).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              })
            }
          >
            {copied ? t('Copied') : t('Copy text')}
          </Btn>
          <a download={file} href={`data:text/plain;charset=utf-8,${encodeURIComponent(config)}`} className="inline-flex h-[1.85rem] items-center rounded-[0.35rem] border border-brand-deep bg-brand-deep px-[0.7rem] text-[0.74rem] font-medium text-white hover:bg-brand">
            {t('Download {file}', { file })}
          </a>
          <Btn onClick={onClose}>{t('Done')}</Btn>
        </div>
      }
    >
      <div className="flex flex-wrap items-start gap-[1rem]">
        <div aria-label={t('QR code of the configuration')} className="h-[15rem] w-[15rem] max-lg:max-w-full shrink-0 overflow-hidden rounded-[0.4rem] bg-white p-[0.4rem] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={qr ? { __html: qr } : undefined} />
        <pre className="max-h-[15rem] min-w-[16rem] flex-1 overflow-auto rounded-[0.4rem] border border-line bg-ink/10 p-[0.7rem] font-mono text-[0.72rem] leading-[1.15rem] whitespace-pre-wrap text-ink select-all">{config}</pre>
      </div>
    </Dialog>
  );
}
