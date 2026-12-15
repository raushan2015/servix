// Author: RAUSHAN KUMAR CHAUDHARY
import { Edit2, FileText, X } from 'lucide-react';
import { t } from '@/lib/i18n';

export type RecentFile = { name: string; path: string; modified: string; size: string };

/** Files opened from this browser (remembered locally), newest first. */
export function RecentFiles({ files, onSelectFile, onForget }: { files: RecentFile[]; onSelectFile: (path: string) => void; onForget: (path: string) => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-line bg-[#020a14]">
      <div className="flex items-center gap-2 border-b border-line p-3 text-sm font-medium text-white">
        <FileText className="h-4 w-4 text-brand" />
        {t('Recent Files')}
      </div>

      <div className="flex-1 overflow-auto">
        {files.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-ink-3">{t('Files you open appear here.')}</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-black/40 text-ink-3">
              <tr>
                <th className="p-2 font-medium">{t('File Name')}</th>
                <th className="p-2 font-medium">{t('Path')}</th>
                <th className="p-2 font-medium">{t('Last Modified')}</th>
                <th className="p-2 font-medium">{t('Size')}</th>
                <th className="p-2 text-center font-medium">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-strong">
              {files.map((file) => (
                <tr key={file.path} className="group hover:bg-white/5">
                  <td className="p-2">
                    <button type="button" onClick={() => onSelectFile(file.path)} className="flex items-center gap-2 text-left text-white transition-colors hover:text-brand">
                      <FileText className="h-3.5 w-3.5 text-ink-3" />
                      <span className="truncate">{file.name}</span>
                    </button>
                  </td>
                  <td className="max-w-[150px] truncate p-2 font-mono text-ink-3" title={file.path}>{file.path}</td>
                  <td className="p-2 whitespace-nowrap text-ink-3">{file.modified}</td>
                  <td className="p-2 whitespace-nowrap text-ink-3">{file.size}</td>
                  <td className="p-2">
                    <div className="flex items-center justify-center gap-1">
                      <button type="button" onClick={() => onSelectFile(file.path)} className="rounded bg-white/5 p-1 text-ink-3 hover:bg-white/10 hover:text-white" title={t('Open')}>
                        <Edit2 className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => onForget(file.path)} className="rounded bg-white/5 p-1 text-ink-3 hover:bg-white/10 hover:text-white" title={t('Remove from this list')}>
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
