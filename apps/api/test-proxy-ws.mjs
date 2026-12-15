// Author: RAUSHAN KUMAR CHAUDHARY
import { WebSocket } from 'ws';

console.log('Connecting to WS proxy...');
const ws = new WebSocket('ws://web:3210/api/v1/runtimes/terminal?mode=shell&target=host&cols=80&rows=24', {
  headers: {
    origin: 'http://localhost:3210',
    cookie: 'better-auth.session_token=MDBA9NU9DTPX25DBEkQmZd0OlPgQiUR4'
  }
});

ws.on('open', () => {
  console.log('WS OPEN!');
  ws.send(JSON.stringify({ t: 'in', d: 'uptime\n' }));
});

ws.on('message', (data) => {
  console.log('WS MESSAGE:', data.toString());
});

ws.on('close', (code, reason) => console.log('WS CLOSED', code, reason.toString()));
ws.on('error', (e) => console.error('WS ERROR', e));

setTimeout(() => ws.close(), 2000);
