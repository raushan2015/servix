// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PanelAddressSettings } from '@servix/types';
import type { PanelAddressInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';

/** PUT /settings/server/address — the panel's address and more addresses sign-in is accepted from; in force at once. */
@Injectable()
export class UpdatePanelAddressCommand {
  constructor(
    private readonly address: PanelAddress,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: PanelAddressInput): Promise<PanelAddressSettings> {
    const saved = await this.address.save(input);
    this.bus.emit('settings.updated', { orgId: currentOrgId(), actor: currentActor(), section: 'panel-address', changes: [saved.url] });
    return saved;
  }
}
