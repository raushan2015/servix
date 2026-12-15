// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ChatModelProvider } from '@servix/types';
import { ChatModels } from '../shared/chat-models.js';

/** GET /chats/models — the AI agents the server is signed in to, and the models each offers. `fresh`: ask them again. */
@Injectable()
export class ListChatModelsQuery {
  constructor(private readonly models: ChatModels) {}

  run(fresh: boolean): Promise<ChatModelProvider[]> {
    if (fresh) this.models.forget();
    return this.models.list();
  }
}
