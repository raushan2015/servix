// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Module } from '@nestjs/common';
import { HostActions } from './host-actions.js';
import { HostAgentClient } from './host-agent.client.js';
import { HostOwnerSync } from './host-owner-sync.js';

@Global()
@Module({ providers: [HostAgentClient, HostActions, HostOwnerSync], exports: [HostAgentClient, HostActions] })
export class HostAgentModule {}
