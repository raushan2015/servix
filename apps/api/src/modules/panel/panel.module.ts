// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { PanelController } from './panel.controller.js';
import { GetPanelInfoQuery } from './queries/get-panel-info.query.js';

@Module({ controllers: [PanelController], providers: [GetPanelInfoQuery] })
export class PanelModule {}
