// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Files (docs/design/mockups/My-server-Files.png). */
export interface FileRoot {
  path: string;
  writable: boolean;
  total: number;
  used: number;
}

export interface FileEntry {
  name: string;
  path: string;
  type: 'dir' | 'file' | 'symlink' | 'other';
  size: number;
  modifiedAt: string;
  /** "Folder", "Markdown", "TypeScript", … */
  kind: string;
}

// Older servers may report just "File" for media. Keep both viewers consistent.
export function fileMediaType(entry: FileEntry): 'image' | 'video' | null {
  if (entry.type === 'dir' || entry.kind === 'Folder') return null;
  if (/Image/i.test(entry.kind) || /\.(?:avif|bmp|gif|heic|heif|ico|jpe?g|jfif|png|svg|tiff?|webp)$/i.test(entry.name)) return 'image';
  if (/Video/i.test(entry.kind) || /\.(?:avi|m4v|mkv|mov|mp4|mpe?g|ogv|webm|3gp)$/i.test(entry.name)) return 'video';
  return null;
}

export interface FileStat extends FileEntry {
  mode: string;
  octal: string;
  owner: string;
  group: string;
  writable: boolean;
  mime: string;
}

export interface FileContent {
  path: string;
  content: string;
  binary: boolean;
  truncated: boolean;
  size: number;
  modifiedAt: string;
}

export interface FileVersion {
  id: string;
  at: string;
  size: number;
  reason: string;
}

export interface StorageInfo {
  path: string;
  mount: string;
  total: number;
  used: number;
  free: number;
}

/** A download link of My Server › Files that still works. The link itself is shown once, when it is made. */
export interface FileShareLink {
  /** What the link is taken back by — not the link. */
  id: string;
  path: string;
  createdBy: string | null;
  createdAt: string | null;
  expiresAt: string | null;
}
