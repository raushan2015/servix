// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { createApiKeySchema, type CreateApiKeyInput } from '@servix/validation';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { CreateApiKeyCommand } from './commands/create-api-key.command.js';
import { RevokeApiKeyCommand } from './commands/revoke-api-key.command.js';
import { ListApiKeysQuery } from './queries/list-api-keys.query.js';

/** Personal API keys (`Authorization: Bearer tsk_…`) — Profile › API Access. */
@ApiTags('Profile')
@Controller('me/api-keys')
export class ApiKeysController {
  constructor(
    private readonly listKeys: ListApiKeysQuery,
    private readonly createKey: CreateApiKeyCommand,
    private readonly revokeKey: RevokeApiKeyCommand,
  ) {}

  @ApiOperation({ summary: 'List my API keys' })
  @Get()
  list() {
    return this.listKeys.run();
  }

  /** A key acts as its owner from anywhere: making one asks for the password again. */
  @ApiOperation({ summary: 'Create an API key (its secret is returned once)' })
  @Post()
  @RequireStepUp()
  create(@Body(zod(createApiKeySchema)) body: CreateApiKeyInput) {
    return this.createKey.execute(body);
  }

  @ApiOperation({ summary: 'Revoke an API key' })
  @Delete(':id')
  @HttpCode(204)
  revoke(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.revokeKey.execute(id);
  }
}
