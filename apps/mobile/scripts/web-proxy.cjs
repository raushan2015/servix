// Author: RAUSHAN KUMAR CHAUDHARY
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const { URL } = require('node:url');

const PROXY_PATH = '/__servix_proxy';
const TERMINAL_EXEC_PATH = '/__servix_terminal_exec';
const APP_ORIGIN = 'servix://app';

const ANSI_CSI_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g');
const ANSI_OSC_RE = new RegExp(
  `${String.fromCharCode(27)}\\][^${String.fromCharCode(7)}]*${String.fromCharCode(7)}`,
  'g',
);
const ANSI_CHARSET_RE = new RegExp(`${String.fromCharCode(27)}[()][A-Za-z0-9]`, 'g');

function stripAnsi(raw) {
  return raw
    .replace(ANSI_CSI_RE, '')
    .replace(ANSI_OSC_RE, '')
    .replace(ANSI_CHARSET_RE, '')
    .replace(/\r/g, '');
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

function runPtyCommandOverWs(wsUrl, command, cwd, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const nonce = crypto.randomBytes(4).toString('hex');
    const beginMarker = `__SX_B_${nonce}__`;
    const endMarker = `__SX_E_${nonce}__`;
    const endRe = new RegExp(`${endMarker}:(\\d+)`);

    const safeCwd = cwd && typeof cwd === 'string' ? cwd : '/root';
    const cmdLine =
      `stty -echo 2>/dev/null; ` +
      `printf '\\n__SX_B''_${nonce}__\\n'; ` +
      `(cd ${shellQuote(safeCwd)} 2>/dev/null || true; ${command}); ` +
      `__sx_rc=$?; ` +
      `printf '\\n__SX_E''_${nonce}__:%d\\n' "$__sx_rc"; ` +
      `exit 0\n`;

    let settled = false;
    let sent = false;
    let sendTimer = null;
    let rawBuf = '';
    const decoder = new TextDecoder('utf-8', { fatal: false });
    let ws;

    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(overallTimer);
      if (sendTimer) clearTimeout(sendTimer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(result);
    };

    const overallTimer = setTimeout(() => {
      finish(new Error('Terminal command timed out'));
    }, Math.max(2000, Math.min(60000, Number(timeoutMs) || 20000)));

    try {
      ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
    } catch (err) {
      finish(err instanceof Error ? err : new Error('Failed to open terminal WebSocket'));
      return;
    }

    const sendCommand = () => {
      if (sent || settled || ws.readyState !== WebSocket.OPEN) return;
      sent = true;
      if (sendTimer) {
        clearTimeout(sendTimer);
        sendTimer = null;
      }
      try {
        ws.send(JSON.stringify({ t: 'in', d: cmdLine }));
      } catch (err) {
        finish(err instanceof Error ? err : new Error('Failed to send terminal input'));
      }
    };

    ws.onopen = () => {
      sendTimer = setTimeout(sendCommand, 220);
    };

    ws.onmessage = async (event) => {
      if (settled) return;
      let chunk = '';
      if (typeof event.data === 'string') {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed && parsed.t === 'error') {
            finish(new Error(parsed.message || 'Terminal session error'));
            return;
          }
          if (parsed && parsed.t === 'exit') {
            return;
          }
        } catch {
          chunk = event.data;
        }
      } else if (event.data instanceof ArrayBuffer) {
        chunk = decoder.decode(new Uint8Array(event.data), { stream: true });
      } else if (event.data && typeof event.data.arrayBuffer === 'function') {
        const ab = await event.data.arrayBuffer();
        chunk = decoder.decode(new Uint8Array(ab), { stream: true });
      }

      if (!sent && chunk.length > 0) {
        if (sendTimer) clearTimeout(sendTimer);
        sendTimer = setTimeout(sendCommand, 60);
      }

      if (!chunk) return;
      rawBuf += chunk;
      const clean = stripAnsi(rawBuf);
      const bIdx = clean.indexOf(beginMarker);
      if (bIdx === -1) return;
      const afterBegin = clean.slice(bIdx + beginMarker.length);
      const endMatch = endRe.exec(afterBegin);
      if (!endMatch) return;

      let out = afterBegin.slice(0, endMatch.index);
      if (out.startsWith('\n')) out = out.slice(1);
      if (out.endsWith('\n')) out = out.slice(0, -1);
      finish(null, { output: out, exitCode: Number(endMatch[1]) || 0 });
    };

    ws.onerror = () => {
      finish(new Error('Terminal WebSocket connection failed'));
    };

    ws.onclose = () => {
      if (!settled) {
        const clean = stripAnsi(rawBuf);
        const bIdx = clean.indexOf(beginMarker);
        if (bIdx !== -1) {
          const afterBegin = clean.slice(bIdx + beginMarker.length);
          const endMatch = endRe.exec(afterBegin);
          if (endMatch) {
            let out = afterBegin.slice(0, endMatch.index);
            if (out.startsWith('\n')) out = out.slice(1);
            if (out.endsWith('\n')) out = out.slice(0, -1);
            finish(null, { output: out, exitCode: Number(endMatch[1]) || 0 });
            return;
          }
        }
        finish(new Error('Terminal WebSocket closed before command finished'));
      }
    };
  });
}

function handleTerminalExecProxy(req, res) {
  if (!req.url || req.url.split('?')[0] !== TERMINAL_EXEC_PATH) {
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return true;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { ...CORS_HEADERS, 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: 'Method not allowed' }));
    return true;
  }

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', async () => {
    try {
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const wsUrlRaw = typeof payload.wsUrl === 'string' ? payload.wsUrl : '';
      const command = typeof payload.command === 'string' ? payload.command : '';
      const cwd = typeof payload.cwd === 'string' ? payload.cwd : '/root';
      const timeoutMs = typeof payload.timeoutMs === 'number' ? payload.timeoutMs : 20000;

      if (!wsUrlRaw || !command) {
        res.writeHead(400, { ...CORS_HEADERS, 'content-type': 'application/json' });
        res.end(JSON.stringify({ message: 'Missing wsUrl or command' }));
        return;
      }

      const parsedWsUrl = new URL(wsUrlRaw);
      if (
        (parsedWsUrl.protocol !== 'ws:' && parsedWsUrl.protocol !== 'wss:') ||
        !parsedWsUrl.pathname.includes('/api/v1/ai-agents/terminal')
      ) {
        res.writeHead(400, { ...CORS_HEADERS, 'content-type': 'application/json' });
        res.end(JSON.stringify({ message: 'Invalid terminal WebSocket URL' }));
        return;
      }

      const result = await runPtyCommandOverWs(wsUrlRaw, command, cwd, timeoutMs);
      res.writeHead(200, { ...CORS_HEADERS, 'content-type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(502, { ...CORS_HEADERS, 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 'TERMINAL_EXEC_FAILED',
          message: err instanceof Error ? err.message : 'Terminal execution failed',
        }),
      );
    }
  });

  return true;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers':
    'content-type, authorization, accept, idempotency-key, x-servix-cookie, x-servix-origin',
  'access-control-expose-headers':
    'set-auth-token, x-servix-set-cookie, content-type, x-servix-proxied, x-servix-proxy-error, x-servix-upstream-status',
  'x-servix-proxied': '1',
};

function handleServixProxyRequest(req, res) {
  if (handleTerminalExecProxy(req, res)) {
    return true;
  }
  if (!req.url || !req.url.startsWith(PROXY_PATH)) {
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return true;
  }

  let parsedReqUrl;
  try {
    parsedReqUrl = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400, { ...CORS_HEADERS, 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: 'Invalid proxy request URL' }));
    return true;
  }

  const targetRaw = parsedReqUrl.searchParams.get('url');
  if (!targetRaw) {
    res.writeHead(400, { ...CORS_HEADERS, 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: 'Missing ?url= query parameter' }));
    return true;
  }

  let targetUrl;
  try {
    targetUrl = new URL(targetRaw);
  } catch {
    res.writeHead(400, { ...CORS_HEADERS, 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: 'Invalid target URL' }));
    return true;
  }

  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    res.writeHead(400, { ...CORS_HEADERS, 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: 'Unsupported target protocol' }));
    return true;
  }

  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const bodyBuffer = Buffer.concat(chunks);
    const upstreamHeaders = {
      origin: APP_ORIGIN,
      accept: req.headers['accept'] || 'application/json',
    };

    if (req.headers['content-type']) {
      upstreamHeaders['content-type'] = req.headers['content-type'];
    }
    if (req.headers['authorization']) {
      upstreamHeaders['authorization'] = req.headers['authorization'];
    }
    if (req.headers['idempotency-key']) {
      upstreamHeaders['idempotency-key'] = req.headers['idempotency-key'];
    }
    if (req.headers['x-servix-cookie']) {
      upstreamHeaders['cookie'] = req.headers['x-servix-cookie'];
    }
    if (bodyBuffer.length > 0) {
      upstreamHeaders['content-length'] = String(bodyBuffer.length);
    }

    const transport = targetUrl.protocol === 'https:' ? https : http;
    const upstreamReq = transport.request(
      targetUrl,
      {
        method: req.method || 'GET',
        headers: upstreamHeaders,
        timeout: 120000,
      },
      (upstreamRes) => {
        const resChunks = [];
        upstreamRes.on('data', (c) => resChunks.push(c));
        upstreamRes.on('end', () => {
          const resBody = Buffer.concat(resChunks);
          const outHeaders = { ...CORS_HEADERS };

          if (upstreamRes.headers['content-type']) {
            outHeaders['content-type'] = upstreamRes.headers['content-type'];
          }
          if (upstreamRes.headers['set-auth-token']) {
            outHeaders['set-auth-token'] = upstreamRes.headers['set-auth-token'];
          }
          const rawSetCookie = upstreamRes.headers['set-cookie'];
          if (Array.isArray(rawSetCookie) && rawSetCookie.length > 0) {
            outHeaders['x-servix-set-cookie'] = rawSetCookie
              .map((c) => (c.split(';')[0] || '').trim())
              .filter(Boolean)
              .join('; ');
          } else if (typeof rawSetCookie === 'string' && rawSetCookie.trim()) {
            outHeaders['x-servix-set-cookie'] = (rawSetCookie.split(';')[0] || '').trim();
          }

          const upstreamStatus = upstreamRes.statusCode || 502;
          outHeaders['x-servix-upstream-status'] = String(upstreamStatus);
          // Avoid returning 502/504 over Cloudflare tunnel, which replaces origin 502/504 bodies
          const wireStatus = upstreamStatus === 502 || upstreamStatus === 504 ? 200 : upstreamStatus;
          res.writeHead(wireStatus, outHeaders);
          res.end(resBody);
        });
      },
    );

    upstreamReq.on('timeout', () => {
      upstreamReq.destroy(new Error('Upstream request timed out'));
    });

    upstreamReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(200, {
          ...CORS_HEADERS,
          'content-type': 'application/json',
          'x-servix-proxy-error': '1',
        });
      }
      res.end(
        JSON.stringify({
          code: 'PROXY_UPSTREAM_UNREACHABLE',
          message: err instanceof Error ? err.message : 'Upstream unreachable',
        }),
      );
    });

    if (bodyBuffer.length > 0) {
      upstreamReq.write(bodyBuffer);
    }
    upstreamReq.end();
  });

  return true;
}

if (require.main === module) {
  const port = Number(process.env.SERVIX_MOBILE_PROXY_PORT) || 8089;
  const server = http.createServer((req, res) => {
    if (!handleServixProxyRequest(req, res)) {
      res.writeHead(404, CORS_HEADERS);
      res.end('Not Found');
    }
  });
  server.listen(port, '0.0.0.0', () => {
    console.log(`[servix-mobile-proxy] listening on 0.0.0.0:${port}${PROXY_PATH}`);
  });
}

module.exports = {
  PROXY_PATH,
  handleServixProxyRequest,
};
