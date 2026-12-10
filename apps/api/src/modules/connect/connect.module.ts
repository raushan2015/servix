import { Module } from '@nestjs/common';
import { SecretBox } from '../../core/secrets/secret-box.js';
import { SystemsModule } from '../systems/systems.module.js';
import { AcceptRequestCommand } from './commands/accept-request.command.js';
import { CancelRequestCommand } from './commands/cancel-request.command.js';
import { CreateConnectionRequestCommand } from './commands/create-connection-request.command.js';
import { CreatePairingCodeCommand } from './commands/create-pairing-code.command.js';
import { DiscoverServersCommand } from './commands/discover-servers.command.js';
import { HandlePeerCancelCommand } from './commands/handle-peer-cancel.command.js';
import { HandlePeerCapabilityCommand } from './commands/handle-peer-capability.command.js';
import { HandlePeerChallengeCommand } from './commands/handle-peer-challenge.command.js';
import { HandlePeerHandshakeAcceptCommand } from './commands/handle-peer-handshake-accept.command.js';
import { HandlePeerHandshakeConfirmCommand } from './commands/handle-peer-handshake-confirm.command.js';
import { HandlePeerPairCommand } from './commands/handle-peer-pair.command.js';
import { HandlePeerPollCommand } from './commands/handle-peer-poll.command.js';
import { HandlePeerRevokeCommand } from './commands/handle-peer-revoke.command.js';
import { HandlePeerRotateCommand } from './commands/handle-peer-rotate.command.js';
import { ProbePeerCommand } from './commands/probe-peer.command.js';
import { ReconnectPeerCommand } from './commands/reconnect-peer.command.js';
import { RejectRequestCommand } from './commands/reject-request.command.js';
import { ResetIdentityCommand } from './commands/reset-identity.command.js';
import { RevokePeerCommand } from './commands/revoke-peer.command.js';
import { RotateIdentityCommand } from './commands/rotate-identity.command.js';
import { RotatePeerCredentialsCommand } from './commands/rotate-peer-credentials.command.js';
import { UpdateIdentityCommand } from './commands/update-identity.command.js';
import { UpdatePeerCommand } from './commands/update-peer.command.js';
import { ConnectPeerController } from './connect-peer.controller.js';
import { ConnectController } from './connect.controller.js';
import { MdnsDiscoveryService } from './discovery/mdns.service.js';
import { PeerHealthService } from './health/peer-health.service.js';
import { GetIdentityQuery } from './queries/get-identity.query.js';
import { GetPeerInfoQuery } from './queries/get-peer-info.query.js';
import { GetPeerQuery } from './queries/get-peer.query.js';
import { ListEventsQuery } from './queries/list-events.query.js';
import { ListPeersQuery } from './queries/list-peers.query.js';
import { ListRequestsQuery } from './queries/list-requests.query.js';
import { RemoteCapabilityQuery } from './queries/remote-capability.query.js';
import { ConnectCapabilitiesService } from './shared/connect-capabilities.js';
import { ConnectEventRecorder } from './shared/connect-event-recorder.js';
import { ConnectIdentityService } from './shared/connect-identity.service.js';
import { HandshakeFinalizer } from './shared/handshake-finalizer.js';
import { PeerAuthGuard } from './shared/peer-auth.guard.js';
import { PeerClientService } from './shared/peer-client.service.js';

@Module({
  imports: [SystemsModule],
  controllers: [ConnectController, ConnectPeerController],
  providers: [
    SecretBox,
    ConnectEventRecorder,
    ConnectIdentityService,
    PeerClientService,
    PeerAuthGuard,
    ConnectCapabilitiesService,
    HandshakeFinalizer,
    MdnsDiscoveryService,
    PeerHealthService,
    GetIdentityQuery,
    GetPeerInfoQuery,
    GetPeerQuery,
    ListPeersQuery,
    ListRequestsQuery,
    ListEventsQuery,
    RemoteCapabilityQuery,
    UpdateIdentityCommand,
    RotateIdentityCommand,
    ResetIdentityCommand,
    CreatePairingCodeCommand,
    DiscoverServersCommand,
    ProbePeerCommand,
    CreateConnectionRequestCommand,
    CancelRequestCommand,
    AcceptRequestCommand,
    RejectRequestCommand,
    UpdatePeerCommand,
    RevokePeerCommand,
    ReconnectPeerCommand,
    RotatePeerCredentialsCommand,
    HandlePeerChallengeCommand,
    HandlePeerPairCommand,
    HandlePeerPollCommand,
    HandlePeerCancelCommand,
    HandlePeerHandshakeAcceptCommand,
    HandlePeerHandshakeConfirmCommand,
    HandlePeerRotateCommand,
    HandlePeerRevokeCommand,
    HandlePeerCapabilityCommand,
  ],
})
export class ConnectModule {}
