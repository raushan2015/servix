// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PanelAddressSettings } from '@servix/types';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';

/** GET /settings/server/address — the address people open the panel at and the ones sign-in is accepted from. */
@Injectable()
export class GetPanelAddressQuery {
  constructor(private readonly address: PanelAddress) {}

  run(): PanelAddressSettings {
    return this.address.view();
  }
}
