// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { CertificateAuthoritiesOverview, CertificateRequest, CertificatesOverview } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { RequireStepUp } from '../../../../core/auth/step-up.js';

const importSchema = z.object({ name: z.string().trim().min(1).max(60).optional(), pem: z.string().min(1).max(262_144) });
const idSchema = z.object({ id: z.string().min(1).max(64) });
const acmeSchema = z.object({ enabled: z.boolean() });
const requestSchema = z.object({ domains: z.array(z.string().trim().regex(/^[A-Za-z0-9.-]{1,253}$/).meta({ example: 'panel.example.com' })).min(1).max(20), email: z.string().trim().email().optional(), challenge: z.enum(['http-01', 'dns-01', 'tls-alpn-01']).default('http-01') });
const authoritySchema = z.object({ name: z.string().trim().min(1).max(60).optional(), pem: z.string().min(1).max(32_768) });
const csrSchema = z.object({
  commonName: z.string().trim().min(1).max(253),
  san: z.array(z.string().trim().min(1).max(253)).max(50).default([]),
  organization: z.string().trim().max(64).default(''),
  country: z.string().trim().max(2).default(''),
  key: z.enum(['rsa-2048', 'rsa-4096', 'ec-p256']).default('rsa-2048'),
});
const csrIdSchema = z.object({ id: z.string().min(1).max(260) });

/**
 * My Server › Settings › Certificates. Reads: server:read; changes
 * (import, renew, delete, request): server:manage; deleting, and changing
 * which authorities the server trusts, also need step-up.
 */
@ApiTags('Server Settings › Certificates')
@Controller('server/certificates')
export class ServerCertificatesController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'List certificates' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<CertificatesOverview> {
    return this.agent.get<CertificatesOverview>('/v1/certificates');
  }

  @ApiOperation({ summary: 'Get a certificate file' })
  @Get('file')
  @RequirePermission('server:read')
  file(@Query('id', zod(z.string().min(1).max(64))) id: string) {
    return this.agent.get(`/v1/certificates/file?id=${encodeURIComponent(id)}`);
  }

  @ApiOperation({ summary: 'Get the certificate renewal log' })
  @Get('logs')
  @RequirePermission('server:read')
  logs() {
    return this.agent.get('/v1/certificates/logs');
  }

  @ApiOperation({ summary: 'Import a certificate' })
  @Post('import')
  @HttpCode(200)
  @RequirePermission('server:manage')
  import(@Body(zod(importSchema)) body: z.infer<typeof importSchema>) {
    return this.host.run('certificate.import', 'certificates', 'Imported a certificate', '/v1/certificates/import', body);
  }

  @ApiOperation({ summary: 'Renew a certificate' })
  @Post('renew')
  @HttpCode(200)
  @RequirePermission('server:manage')
  renew(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.host.run('certificate.renew', 'certificates', 'Renewed a certificate', '/v1/certificates/renew', body);
  }

  @ApiOperation({ summary: 'Delete a certificate' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.host.run('certificate.delete', 'certificates', 'Deleted a certificate', '/v1/certificates/delete', body);
  }

  @ApiOperation({ summary: 'Turn automatic renewal on or off' })
  @Post('auto')
  @HttpCode(200)
  @RequirePermission('server:manage')
  auto(@Body(zod(z.object({ id: z.string().min(1).max(64), enabled: z.boolean() }))) body: { id: string; enabled: boolean }) {
    return this.host.run('certificate.auto', 'certificates', 'Changed automatic certificate renewal', '/v1/certificates/auto', body);
  }

  @ApiOperation({ summary: 'Save the ACME (Let\'s Encrypt) account' })
  @Post('acme')
  @HttpCode(200)
  @RequirePermission('server:manage')
  acme(@Body(zod(acmeSchema)) body: z.infer<typeof acmeSchema>) {
    return this.host.run('certificate.acme', 'certificates', 'Changed the certificate account (ACME)', '/v1/certificates/acme', body);
  }

  @ApiOperation({ summary: 'List trusted certificate authorities' })
  @Get('authorities')
  @RequirePermission('server:read')
  authorities(): Promise<CertificateAuthoritiesOverview> {
    return this.agent.get<CertificateAuthoritiesOverview>('/v1/certificates/authorities');
  }

  @ApiOperation({ summary: 'Add a trusted certificate authority' })
  @Post('authorities')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addAuthority(@Body(zod(authoritySchema)) body: z.infer<typeof authoritySchema>) {
    return this.host.run('certificate.authority.trust', 'certificates', 'Trusted a certificate authority', '/v1/certificates/authorities', body);
  }

  @ApiOperation({ summary: 'Remove a trusted certificate authority' })
  @Post('authorities/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeAuthority(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.host.run('certificate.authority.delete', 'certificates', 'Removed a trusted certificate authority', '/v1/certificates/authorities/delete', body);
  }

  @ApiOperation({ summary: 'List certificate signing requests' })
  @Get('csr')
  @RequirePermission('server:read')
  requests(): Promise<CertificateRequest[]> {
    return this.agent.get<CertificateRequest[]>('/v1/certificates/csr');
  }

  @ApiOperation({ summary: 'Get a certificate signing request file' })
  @Get('csr/file')
  @RequirePermission('server:read')
  requestFile(@Query('id', zod(z.string().min(1).max(260))) id: string) {
    return this.agent.get(`/v1/certificates/csr/file?id=${encodeURIComponent(id)}`);
  }

  @ApiOperation({ summary: 'Create a certificate signing request' })
  @Post('csr')
  @HttpCode(200)
  @RequirePermission('server:manage')
  createRequest(@Body(zod(csrSchema)) body: z.infer<typeof csrSchema>) {
    return this.host.run<CertificateRequest>('certificate.csr.create', 'certificates', 'Created a certificate request', '/v1/certificates/csr', body);
  }

  @ApiOperation({ summary: 'Delete a certificate signing request' })
  @Post('csr/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeRequest(@Body(zod(csrIdSchema)) body: z.infer<typeof csrIdSchema>) {
    return this.host.run('certificate.csr.delete', 'certificates', 'Deleted a certificate request', '/v1/certificates/csr/delete', body);
  }

  @ApiOperation({ summary: 'Request a certificate from Let\'s Encrypt' })
  @Post('request')
  @HttpCode(200)
  @RequirePermission('server:manage')
  request(@Body(zod(requestSchema)) body: z.infer<typeof requestSchema>) {
    return this.host.run('certificate.request', 'certificates', 'Requested a certificate', '/v1/certificates/request', body);
  }
}
