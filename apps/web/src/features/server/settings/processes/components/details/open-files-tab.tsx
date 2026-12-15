// Author: RAUSHAN KUMAR CHAUDHARY
import type { ProcessOpenFile } from '@servix/types';
import { t } from '@/lib/i18n';

const TONE: Record<ProcessOpenFile['type'], string> = { file: 'text-ink', socket: 'text-green', pipe: 'text-amber', device: 'text-purple', anon: 'text-ink-2', other: 'text-ink-2' };

export function OpenFilesTab({ files, loading, error }: { files?: ProcessOpenFile[]; loading: boolean; error?: string }) {
  if (loading) return <p className="text-[0.78rem] text-ink-2">{t('Reading open files…')}</p>;
  if (error) return <p className="text-[0.78rem] text-red">{error}</p>;
  return (
    <table className="w-full text-[0.74rem]">
      <thead className="text-left text-ink-2">
        <tr>
          <th className="w-[2.5rem] font-normal">{t('FD')}</th>
          <th className="w-[4rem] font-normal">{t('Type')}</th>
          <th className="font-normal">{t('Target')}</th>
        </tr>
      </thead>
      <tbody>
        {files?.map((f) => (
          <tr key={f.fd} className="border-t border-line-soft">
            <td className="py-[0.15rem] text-white">{f.fd}</td>
            <td className={TONE[f.type]}>{f.type}</td>
            <td className="max-w-0 truncate font-mono text-ink" title={f.target}>
              {f.target}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
