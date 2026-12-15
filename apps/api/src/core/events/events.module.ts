// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { CoreEventHandlers } from './core-event-handlers.js';
import { DomainEventBus } from './domain-event-bus.js';

@Global()
@Module({
  imports: [EventEmitterModule.forRoot({ maxListeners: 50, ignoreErrors: false })],
  providers: [DomainEventBus, CoreEventHandlers],
  exports: [DomainEventBus],
})
export class EventsModule {}
