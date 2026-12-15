// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateInfo } from '@servix/types';
import { Download, Upload } from 'lucide-react';
import { useState } from 'react';
import { useServerApi } from '@/lib/use-server-api';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { downloadText } from '../../settings-format';
import { useFeedback } from '../../use-feedback';
import { useImportCertificate } from '../api/actions/use-import-certificate';
import { fetchCertFile } from '../api/fetch-cert-file';
import { AREA, INPUT, LABEL } from './field-styles';
import { t } from '@/lib/i18n';

/** Bring a certificate onto the server, or take one off it as a PEM file. */
export function ImportExportTab({ certificates }: { certificates: CertificateInfo[] }) {
  const { activeId } = useServerApi();
  const fb = useFeedback();
  const importCert = useImportCertificate();
  const [name, setName] = useState('');
  const [pem, setPem] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 256 * 1024) return fb.setError(t('That file is larger than a certificate (256 KB at most)'));
    void file.text().then((text) => {
      if (!text.includes('BEGIN CERTIFICATE')) return fb.setError(t('That file is not a PEM certificate. Convert DER or PKCS#12 files with openssl first.'));
      setPem(text);
      if (!name) setName(file.name.replace(/\.(crt|pem|cer)$/i, ''));
    });
  };

  const exportOne = async (c: CertificateInfo) => {
    setBusy(c.id);
    try {
      const file = await fetchCertFile(c.id, activeId);
      downloadText(`${c.name.replace(/^\*\./, 'wildcard.')}.pem`, file.pem, 'application/x-pem-file');
      fb.setNotice(t('{name} exported', { name: c.name }));
    } catch (e) {
      fb.setError((e as Error).message || t('Could not export the certificate'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2 gap-[0.8rem]">
      <Panel title={t('Import')} subtitle={t('Add a certificate you got elsewhere. It is stored under /etc/servix/certs and watched for expiry.')} tight>
        <div className="flex min-h-0 flex-1 flex-col gap-[0.8rem] overflow-auto px-[0.8rem] py-[0.8rem]">
          <label className={LABEL}>
            {t('Name')}
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('my-server')} className={INPUT} />
          </label>
          <label className={`${LABEL} flex min-h-0 flex-1 flex-col`}>
            {t('Certificate (PEM — your certificate first, its chain may follow)')}
            <textarea value={pem} onChange={(e) => setPem(e.target.value)} placeholder={t('-----BEGIN CERTIFICATE-----…')} className={`${AREA} min-h-[8rem] flex-1`} />
          </label>
          <div className="flex items-center justify-between gap-[0.6rem]">
            <label className="inline-flex cursor-pointer items-center gap-[0.4rem] rounded-[0.35rem] border border-line-strong px-[0.7rem] py-[0.35rem] text-[0.74rem] text-ink hover:text-white">
              <Upload className="h-[0.85rem] w-[0.85rem]" />
              {t('Choose a .crt / .pem file')}
              <input
                type="file"
                accept=".crt,.pem,.cer"
                className="hidden"
                onChange={(e) => {
                  readFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <Btn
              variant="primary"
              disabled={!pem.includes('BEGIN CERTIFICATE') || importCert.isPending}
              onClick={() =>
                importCert.mutate(
                  { name: name.trim() || undefined, pem },
                  {
                    onSuccess: () => {
                      fb.setNotice(t('Certificate imported'));
                      setName('');
                      setPem('');
                    },
                    onError: (e: Error) => fb.setError(e.message || t('Import failed')),
                  },
                )
              }
            >
              {importCert.isPending ? t('Importing…') : t('Import Certificate')}
            </Btn>
          </div>
          <p className="text-[0.7rem] text-ink-2">{t('Only the certificate is stored. A private key belongs with the service that uses it and is never written here.')}</p>
        </div>
      </Panel>

      <Panel title={t('Export')} subtitle={t('Download a certificate and its chain as a PEM file. Private keys are not exported.')} tight>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-[0.74rem]">
            <thead className="sticky top-0 border-b border-line bg-panel text-[0.72rem] text-ink">
              <tr>
                <th className="px-[0.8rem] py-[0.45rem] font-medium">{t('Name / Domain')}</th>
                <th className="py-[0.45rem] font-medium">{t('Issuer')}</th>
                <th className="py-[0.45rem] font-medium">{t('Valid To')}</th>
                <th className="px-[0.8rem] py-[0.45rem] text-right font-medium">{t('Export')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {certificates.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-[1.2rem] text-center text-ink-2">{t('No certificates on this server yet.')}</td>
                </tr>
              )}
              {certificates.map((c) => (
                <tr key={c.id} className="hover:bg-white/5">
                  <td className="px-[0.8rem] py-[0.4rem] text-white">{c.name}</td>
                  <td className="py-[0.4rem] text-ink">{c.issuer}</td>
                  <td className={`py-[0.4rem] ${c.status === 'Expired' ? 'text-red' : 'text-ink-2'}`}>{c.validTo}</td>
                  <td className="px-[0.8rem] py-[0.4rem] text-right">
                    <Btn size="xs" icon={<Download className="h-[0.8rem] w-[0.8rem]" />} disabled={busy === c.id} onClick={() => void exportOne(c)}>
                      {busy === c.id ? '…' : 'PEM'}
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
