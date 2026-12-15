// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateRequest } from '@servix/types';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { useFeedback } from '../../use-feedback';
import { useCreateCertificateRequest } from '../api/actions/use-create-certificate-request';
import { AREA, INPUT, LABEL } from './field-styles';
import { t } from '@/lib/i18n';

/** Ask the host to make a private key and a signing request for it. */
export function NewCsrDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (r: CertificateRequest) => void }) {
  const fb = useFeedback();
  const create = useCreateCertificateRequest();
  const [commonName, setCommonName] = useState('');
  const [san, setSan] = useState('');
  const [organization, setOrganization] = useState('');
  const [country, setCountry] = useState('');
  const [key, setKey] = useState<CertificateRequest['key']>('rsa-2048');

  return (
    <Dialog
      title={t('New Certificate Signing Request')}
      subtitle={t('The private key is made on this server and stays there (/etc/servix/csr, root only). Send the request to your certificate authority.')}
      width="40rem"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-[0.5rem]">
          <Btn onClick={onClose}>{t('Cancel')}</Btn>
          <Btn
            variant="primary"
            disabled={!commonName.trim() || create.isPending}
            onClick={() =>
              create.mutate(
                { commonName: commonName.trim(), san: san.split(/[\n,\s]+/).map((s) => s.trim()).filter(Boolean), organization: organization.trim(), country: country.trim(), key },
                {
                  onSuccess: (r) => {
                    fb.setNotice(t('Signing request for {commonName} created', { commonName: r.commonName }));
                    onCreated(r);
                  },
                  onError: (e: Error) => fb.setError(e.message || t('Could not create the request')),
                },
              )
            }
          >
            {create.isPending ? t('Creating…') : t('Create Request')}
          </Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-[0.8rem]">
        <label className={LABEL}>
          {t('Common name (the main domain)')}
          <input value={commonName} onChange={(e) => setCommonName(e.target.value)} placeholder={t('example.com or *.example.com')} className={INPUT} />
        </label>
        <label className={LABEL}>
          {t('Other names (optional, one per line)')}
          <textarea value={san} onChange={(e) => setSan(e.target.value)} placeholder={'www.example.com\napi.example.com'} rows={3} className={AREA} />
        </label>
        <div className="grid grid-cols-[minmax(0,1fr)_6rem_10rem] gap-[0.6rem]">
          <label className={LABEL}>
            {t('Organization (optional)')}
            <input value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder={t('Example Inc.')} className={INPUT} />
          </label>
          <label className={LABEL}>
            {t('Country')}
            <input value={country} maxLength={2} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder={t('JP')} className={INPUT} />
          </label>
          <label className={LABEL}>
            {t('Key')}
            <select value={key} onChange={(e) => setKey(e.target.value as CertificateRequest['key'])} className={INPUT}>
              <option value="rsa-2048">{t('RSA 2048')}</option>
              <option value="rsa-4096">{t('RSA 4096')}</option>
              <option value="ec-p256">{t('ECDSA P-256')}</option>
            </select>
          </label>
        </div>
      </div>
    </Dialog>
  );
}
