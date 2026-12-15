// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Minimal RFC 6762 (mDNS) + RFC 6763 (DNS-SD) wire-format encoder/decoder for `_servix._tcp.local.`.
 * Zero external dependencies, bounded buffer sizes, safe pointer-loop guards.
 */

export const MDNS_SERVICE_TYPE = '_servix._tcp.local.';
export const DNS_SD_ENUM_TYPE = '_services._dns-sd._udp.local.';

export const DNS_TYPE = {
  A: 1,
  PTR: 12,
  TXT: 16,
  AAAA: 28,
  SRV: 33,
  ANY: 255,
} as const;

export const DNS_CLASS_IN = 1;
export const DNS_CLASS_CACHE_FLUSH = 0x8001;

export interface DnsQuestion {
  name: string;
  type: number;
  qclass: number;
}

export interface DnsRecord {
  name: string;
  type: number;
  rclass: number;
  ttl: number;
  rdata: Buffer;
}

export interface DnsPacket {
  id: number;
  isResponse: boolean;
  questions: DnsQuestion[];
  answers: DnsRecord[];
  additionals: DnsRecord[];
}

export function encodeDnsName(name: string): Buffer {
  const labels = name.replace(/\.+$/, '').split('.').filter(Boolean);
  const parts: Buffer[] = [];
  for (const label of labels) {
    const b = Buffer.from(label, 'utf8');
    if (b.length === 0 || b.length > 63) throw new Error(`Invalid DNS label: ${label}`);
    parts.push(Buffer.from([b.length]), b);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

export function decodeDnsName(buf: Buffer, offset: number): { name: string; nextOffset: number } {
  const labels: string[] = [];
  let pos = offset;
  let jumped = false;
  let endOffset = offset;
  let jumps = 0;

  while (pos < buf.length) {
    const len = buf[pos]!;
    if (len === 0) {
      if (!jumped) endOffset = pos + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) throw new Error('Truncated DNS pointer');
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1]!;
      if (!jumped) endOffset = pos + 2;
      jumped = true;
      pos = ptr;
      jumps++;
      if (jumps > 16) throw new Error('DNS pointer loop');
      continue;
    }
    if (len > 63 || pos + 1 + len > buf.length) throw new Error('Invalid DNS label length');
    labels.push(buf.subarray(pos + 1, pos + 1 + len).toString('utf8'));
    pos += 1 + len;
    if (!jumped) endOffset = pos;
  }

  return { name: labels.length ? `${labels.join('.')}.` : '.', nextOffset: endOffset };
}

export function encodeTxtRdata(entries: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(entries)) {
    const line = Buffer.from(`${k}=${v}`, 'utf8').subarray(0, 255);
    parts.push(Buffer.from([line.length]), line);
  }
  if (!parts.length) return Buffer.from([0]);
  return Buffer.concat(parts);
}

export function decodeTxtRdata(rdata: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let pos = 0;
  while (pos < rdata.length) {
    const len = rdata[pos++]!;
    if (pos + len > rdata.length) break;
    const text = rdata.subarray(pos, pos + len).toString('utf8');
    pos += len;
    const eq = text.indexOf('=');
    if (eq > 0) out[text.slice(0, eq)] = text.slice(eq + 1);
  }
  return out;
}

export function encodeSrvRdata(priority: number, weight: number, port: number, target: string): Buffer {
  const head = Buffer.alloc(6);
  head.writeUInt16BE(priority, 0);
  head.writeUInt16BE(weight, 2);
  head.writeUInt16BE(port, 4);
  return Buffer.concat([head, encodeDnsName(target)]);
}

export function decodeSrvRdata(packet: Buffer, rdataOffset: number, rdataLen: number): { port: number; target: string } | null {
  if (rdataLen < 7 || rdataOffset + rdataLen > packet.length) return null;
  const port = packet.readUInt16BE(rdataOffset + 4);
  const { name } = decodeDnsName(packet, rdataOffset + 6);
  return { port, target: name };
}

export function encodeIpv4Rdata(ip: string): Buffer | null {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return null;
  return Buffer.from(parts);
}

export function encodeMdnsQuery(names: { name: string; type: number }[]): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0); // id
  header.writeUInt16BE(0, 2); // standard query
  header.writeUInt16BE(names.length, 4);
  const qs = names.map((q) => {
    const tail = Buffer.alloc(4);
    tail.writeUInt16BE(q.type, 0);
    tail.writeUInt16BE(DNS_CLASS_IN, 2);
    return Buffer.concat([encodeDnsName(q.name), tail]);
  });
  return Buffer.concat([header, ...qs]);
}

export function encodeMdnsResponse(answers: DnsRecord[], additionals: DnsRecord[] = []): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0);
  header.writeUInt16BE(0x8400, 2); // QR=1, AA=1
  header.writeUInt16BE(answers.length, 6);
  header.writeUInt16BE(additionals.length, 10);

  const encodeRec = (r: DnsRecord) => {
    const meta = Buffer.alloc(10);
    meta.writeUInt16BE(r.type, 0);
    meta.writeUInt16BE(r.rclass, 2);
    meta.writeUInt32BE(r.ttl, 4);
    meta.writeUInt16BE(r.rdata.length, 8);
    return Buffer.concat([encodeDnsName(r.name), meta, r.rdata]);
  };

  return Buffer.concat([header, ...answers.map(encodeRec), ...additionals.map(encodeRec)]);
}

export interface ParsedRecord extends DnsRecord {
  packetOffset: number;
}

export interface ParsedMdnsPacket {
  isResponse: boolean;
  questions: DnsQuestion[];
  records: ParsedRecord[];
}

export function decodeMdnsPacket(buf: Buffer): ParsedMdnsPacket | null {
  if (buf.length < 12) return null;
  const flags = buf.readUInt16BE(2);
  const isResponse = (flags & 0x8000) !== 0;
  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);
  const nsCount = buf.readUInt16BE(8);
  const arCount = buf.readUInt16BE(10);

  let pos = 12;
  const questions: DnsQuestion[] = [];
  const records: ParsedRecord[] = [];

  try {
    for (let i = 0; i < qdCount; i++) {
      const { name, nextOffset } = decodeDnsName(buf, pos);
      if (nextOffset + 4 > buf.length) return null;
      questions.push({
        name,
        type: buf.readUInt16BE(nextOffset),
        qclass: buf.readUInt16BE(nextOffset + 2) & 0x7fff,
      });
      pos = nextOffset + 4;
    }

    const totalRr = anCount + nsCount + arCount;
    for (let i = 0; i < totalRr; i++) {
      const { name, nextOffset } = decodeDnsName(buf, pos);
      if (nextOffset + 10 > buf.length) return null;
      const type = buf.readUInt16BE(nextOffset);
      const rclass = buf.readUInt16BE(nextOffset + 2) & 0x7fff;
      const ttl = buf.readUInt32BE(nextOffset + 4);
      const rdlen = buf.readUInt16BE(nextOffset + 8);
      const rdataStart = nextOffset + 10;
      if (rdataStart + rdlen > buf.length) return null;
      records.push({
        name,
        type,
        rclass,
        ttl,
        rdata: buf.subarray(rdataStart, rdataStart + rdlen),
        packetOffset: rdataStart,
      });
      pos = rdataStart + rdlen;
    }
  } catch {
    return null;
  }

  return { isResponse, questions, records };
}
