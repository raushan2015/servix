// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/**
 * My Server › Settings › DNS & Host Resolution. The shape of each request; the host agent checks the values
 * (addresses, names) before it touches /etc/hosts or the resolver, so unknown fields pass on to it unchanged.
 */
export const dnsConfigSchema = z.looseObject({
  servers: z.array(z.string()).max(8).meta({ example: ['1.1.1.1', '9.9.9.9'] }),
  searchDomains: z.array(z.string()).max(6).optional().meta({ example: ['home.lan'] }),
  options: z.array(z.string()).max(10).optional().meta({ example: ['edns0'] }),
});

const tri = (values: [string, ...string[]]) => z.enum(values).optional();
export const dnsResolverSchema = z.looseObject({
  dnsOverTls: tri(['yes', 'no', 'opportunistic']),
  dnssec: tri(['yes', 'no', 'allow-downgrade']),
  llmnr: tri(['yes', 'no', 'resolve']),
  mdns: tri(['yes', 'no', 'resolve']),
  cache: tri(['yes', 'no', 'no-negative']),
  resolveSingleLabel: z.boolean().optional(),
});

const ip = z.string().meta({ example: '192.168.1.20' });
const hostname = z.string().meta({ example: 'nas.home.lan' });
export const hostEntrySchema = z.looseObject({
  ip,
  hostname,
  aliases: z.array(z.string()).optional().meta({ example: ['nas'] }),
  comment: z.string().optional().meta({ example: 'The file server' }),
});
export const hostEntryUpdateSchema = hostEntrySchema.extend({ oldIp: ip, oldHostname: hostname });
export const hostEntryKeySchema = z.looseObject({ ip, hostname });
export const dnsTestSchema = z.looseObject({ name: z.string().optional().describe('The name to resolve (ubuntu.com when empty)').meta({ example: 'example.com' }) });
