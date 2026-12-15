// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import {
  decodeMdnsPacket,
  decodeSrvRdata,
  decodeTxtRdata,
  DNS_CLASS_CACHE_FLUSH,
  DNS_CLASS_IN,
  DNS_TYPE,
  encodeDnsName,
  encodeIpv4Rdata,
  encodeMdnsQuery,
  encodeMdnsResponse,
  encodeSrvRdata,
  encodeTxtRdata,
  MDNS_SERVICE_TYPE,
} from '../../src/modules/connect/discovery/mdns-packet.js';

describe('Servix Connect mDNS Packet Wire Codec', () => {
  it('encodes and decodes PTR discovery queries for _servix._tcp.local.', () => {
    const pkt = encodeMdnsQuery([{ name: MDNS_SERVICE_TYPE, type: DNS_TYPE.PTR }]);
    const parsed = decodeMdnsPacket(pkt);
    expect(parsed).not.toBeNull();
    expect(parsed?.isResponse).toBe(false);
    expect(parsed?.questions).toEqual([
      {
        name: '_servix._tcp.local.',
        type: DNS_TYPE.PTR,
        qclass: DNS_CLASS_IN,
      },
    ]);
  });

  it('round-trips full PTR + SRV + TXT + A announcement packets without leaking secrets', () => {
    const instanceName = 'prod-box-0199a0e4._servix._tcp.local.';
    const hostName = 'servix-0199a0e4.local.';
    const pkt = encodeMdnsResponse(
      [
        {
          name: MDNS_SERVICE_TYPE,
          type: DNS_TYPE.PTR,
          rclass: DNS_CLASS_IN,
          ttl: 120,
          rdata: encodeDnsName(instanceName),
        },
        {
          name: instanceName,
          type: DNS_TYPE.TXT,
          rclass: DNS_CLASS_CACHE_FLUSH,
          ttl: 120,
          rdata: encodeTxtRdata({
            id: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77',
            name: 'Production Server',
            proto: '1.0',
            v: '1.0.0',
            fp: 'ABCD1234EFGH5678',
          }),
        },
        {
          name: instanceName,
          type: DNS_TYPE.SRV,
          rclass: DNS_CLASS_CACHE_FLUSH,
          ttl: 120,
          rdata: encodeSrvRdata(0, 0, 3210, hostName),
        },
      ],
      [
        {
          name: hostName,
          type: DNS_TYPE.A,
          rclass: DNS_CLASS_CACHE_FLUSH,
          ttl: 120,
          rdata: encodeIpv4Rdata('192.168.1.101')!,
        },
      ],
    );

    const parsed = decodeMdnsPacket(pkt);
    expect(parsed).not.toBeNull();
    expect(parsed?.isResponse).toBe(true);
    const txtRec = parsed?.records.find((r) => r.type === DNS_TYPE.TXT);
    expect(txtRec).toBeDefined();
    expect(decodeTxtRdata(txtRec!.rdata)).toEqual({
      id: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77',
      name: 'Production Server',
      proto: '1.0',
      v: '1.0.0',
      fp: 'ABCD1234EFGH5678',
    });

    const srvRec = parsed?.records.find((r) => r.type === DNS_TYPE.SRV);
    expect(srvRec).toBeDefined();
    expect(decodeSrvRdata(pkt, srvRec!.packetOffset, srvRec!.rdata.length)).toEqual({
      port: 3210,
      target: hostName,
    });

    const aRec = parsed?.records.find((r) => r.type === DNS_TYPE.A);
    expect([...aRec!.rdata]).toEqual([192, 168, 1, 101]);
  });

  it('returns null on truncated or malformed mDNS packets', () => {
    expect(decodeMdnsPacket(Buffer.alloc(4))).toBeNull();
    const corrupt = Buffer.from([0, 0, 0x84, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0xc0, 0x0c]);
    expect(decodeMdnsPacket(corrupt)).toBeNull();
  });
});
