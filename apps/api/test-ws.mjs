// Author: RAUSHAN KUMAR CHAUDHARY
import { WebSocket } from 'ws';

console.log('Connecting to WS...');
const token = process.env.HOST_AGENT_TOKEN;
const ws = new WebSocket('ws+unix:///run/servix/host-agent.sock:/v1/runtime/terminal?mode=shell&target=host&cols=80&rows=24&orgId=01a0e07d-65c0-7057-9e42-13716ea063a9&userId=01a0d1ad-7201-7248-b314-715b0f2daf4f&maxSeconds=1800', {
  headers: { authorization: `Bearer ${token}` }
});

ws.on('open', () => {
  console.log('WS OPEN!');
  ws.send(JSON.stringify({ t: 'in', d: 'uptime\n' }));
});

ws.on('message', (data) => {
  console.log('WS MESSAGE:', data.toString());
});

ws.on('close', () => console.log('WS CLOSED'));
ws.on('error', (e) => console.error('WS ERROR', e));

setTimeout(() => ws.close(), 2000);
