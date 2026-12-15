// Author: RAUSHAN KUMAR CHAUDHARY
import { Award, FileSignature, Globe, Shield, UploadCloud } from 'lucide-react';
import { t as tr } from '@/lib/i18n';

export type CertificateTab = 'certificates' | 'ca' | 'acme' | 'csr' | 'import-export';

const TABS = [
  { id: 'certificates', get label() { return tr('Certificates'); }, icon: Shield },
  { id: 'ca', get label() { return tr('Certificate Authorities'); }, icon: Award },
  { id: 'acme', get label() { return tr("ACME / Let's Encrypt"); }, icon: Globe },
  { id: 'csr', get label() { return tr('Certificate Signing Requests (CSR)'); }, icon: FileSignature },
  { id: 'import-export', get label() { return tr('Import / Export'); }, icon: UploadCloud },
] as const;

export function CertificatesNavTabs({ active, onTab }: { active: CertificateTab; onTab: (t: CertificateTab) => void }) {
  return (
    <div role="tablist" className="flex h-[2.45rem] shrink-0 items-center gap-[0.55rem]">
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={active === id}
          onClick={() => onTab(id as CertificateTab)}
          className={`flex h-full items-center gap-[0.5rem] rounded-[0.4rem] border px-[0.95rem] text-[0.78rem] whitespace-nowrap ${active === id ? 'border-brand-deep bg-brand-deep text-white' : 'border-line-strong bg-panel text-ink hover:border-brand/60'}`}
        >
          <Icon className="h-[0.9rem] w-[0.9rem]" />
          {label}
        </button>
      ))}
    </div>
  );
}
