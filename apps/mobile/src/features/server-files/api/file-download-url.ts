// Author: RAUSHAN KUMAR CHAUDHARY
import { qs } from '@/lib/query-keys';

export function fileDownloadUrl(address: string, peerId: string | null, path: string, inline = false) {
  const base = address.replace(/\/+$/, '');
  const target = peerId ? `connect/peers/${encodeURIComponent(peerId)}` : 'server';
  return `${base}/api/v1/${target}/files/download${qs({ path, inline: inline ? '1' : '0' })}`;
}
