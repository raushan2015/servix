// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ApiKeysController } from './api-keys.controller.js';
import { CreateApiKeyCommand } from './commands/create-api-key.command.js';
import { RevokeApiKeyCommand } from './commands/revoke-api-key.command.js';
import { ListApiKeysQuery } from './queries/list-api-keys.query.js';

@Module({ controllers: [ApiKeysController], providers: [ListApiKeysQuery, CreateApiKeyCommand, RevokeApiKeyCommand] })
export class ApiKeysModule {}
