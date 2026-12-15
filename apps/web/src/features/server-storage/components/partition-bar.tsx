// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageDrive } from '@servix/types';
import { bytes, fsCaption, fsColor } from '../storage-format';
import { t } from '@/lib/i18n';

type Segment = { key: string; kind: 'part' | 'free'; start: number; size: number; name: string; caption: string; color: string; path?: string };

/** Disk layout as proportional segments (tiny partitions keep a minimum width so they stay clickable). */
export function PartitionBar({ drive, showFree, selected, onSelect }: { drive: StorageDrive; showFree: boolean; selected: string | null; onSelect: (path: string) => void }) {
  const segs: Segment[] = [
    ...drive.partitions.map((p) => ({ key: p.path, kind: 'part' as const, size: p.sizeBytes, name: p.name, caption: fsCaption(p), color: fsColor(p.mountPoint === 'swap' ? 'swap' : p.fsType), path: p.path, start: p.startBytes })),
    ...(showFree ? drive.free.map((f) => ({ key: `free-${f.startBytes}`, kind: 'free' as const, size: f.sizeBytes, name: 'Unallocated', caption: t('Free space'), color: '', start: f.startBytes })) : []),
  ].sort((a, b) => a.start - b.start);
  if (!segs.length) {
    return <div className="mx-[0.85rem] flex h-[3.9rem] items-center justify-center rounded-[0.35rem] border border-dashed border-line-strong text-[0.8rem] text-ink-2">{drive.partitionTable ? t('No partitions — create one to use this drive.') : t('No partition table — create a partition or format the drive.')}</div>;
  }
  const total = segs.reduce((s, x) => s + x.size, 0) || 1;
  const MIN = 5;
  const raw = segs.map((s) => Math.max(MIN, (s.size / total) * 100));
  const scale = 100 / raw.reduce((a, b) => a + b, 0);
  const fill = (s: Segment) => (s.kind === 'part' ? { background: `linear-gradient(180deg, ${s.color}, ${s.color}cc)` } : undefined);
  const hatch = 'bg-[repeating-linear-gradient(135deg,#1b2b44_0_6px,#12203a_6px_12px)]';
  return (
    <div className="mx-[0.85rem]">
      <div className="flex flex-nowrap gap-[0.2rem]">
        {segs.map((s, i) => {
          const active = s.path === selected;
          return (
            <button
              key={s.key}
              type="button"
              disabled={s.kind === 'free'}
              onClick={() => s.path && onSelect(s.path)}
              style={{ width: `${raw[i]! * scale}%` }}
              className="group min-w-0 text-center disabled:cursor-default"
              title={`${s.name} — ${bytes(s.size)} — ${s.caption}`}
            >
              <span className={`block h-[1.25rem] rounded-[0.25rem] border max-sm:h-[1.75rem] ${active ? 'border-white shadow-[0_0_0_1px_#fff]' : 'border-white/20 group-hover:border-white/60'} ${s.kind === 'free' ? hatch : ''}`} style={fill(s)} />
              <span className="mt-[0.35rem] block truncate text-[0.74rem] leading-[0.95rem] text-white max-sm:hidden">{s.name}</span>
              <span className="block truncate text-[0.72rem] leading-[0.95rem] text-ink max-sm:hidden">{bytes(s.size)}</span>
              <span className="block truncate text-[0.72rem] leading-[0.95rem] text-ink max-sm:hidden">{s.caption}</span>
            </button>
          );
        })}
      </div>
      {/* On a phone a part's share of the disk is too narrow for its name: the names stand in a list below. */}
      <ul className="mt-[0.5rem] flex flex-wrap gap-x-[0.9rem] gap-y-[0.15rem] sm:hidden">
        {segs.map((s) => (
          <li key={s.key} className="min-w-0 max-w-full">
            <button type="button" disabled={s.kind === 'free'} onClick={() => s.path && onSelect(s.path)} className={`flex min-h-[1.75rem] max-w-full items-center gap-[0.4rem] text-left text-[0.74rem] disabled:cursor-default ${s.path === selected ? 'text-white' : 'text-ink'}`}>
              <span className={`h-[0.65rem] w-[0.65rem] shrink-0 rounded-[0.15rem] border ${s.path === selected ? 'border-white' : 'border-white/20'} ${s.kind === 'free' ? hatch : ''}`} style={fill(s)} />
              <span className="min-w-0 break-words">
                <span className="text-white">{s.name}</span> · {bytes(s.size)} · {s.caption}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
