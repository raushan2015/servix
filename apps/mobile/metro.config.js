// Author: RAUSHAN KUMAR CHAUDHARY
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { handleServixProxyRequest } = require('./scripts/web-proxy.cjs');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

const BUILD_ID = String(Date.now());
const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'CDN-Cache-Control': 'no-store',
  'Cloudflare-CDN-Cache-Control': 'no-store',
};

function applyNoCacheHeaders(res) {
  for (const [k, v] of Object.entries(NO_CACHE_HEADERS)) {
    if (!res.headersSent) {
      res.setHeader(k, v);
    }
  }
}

const existingEnhanceMiddleware = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware, metroServer) => {
    const baseMiddleware = existingEnhanceMiddleware
      ? existingEnhanceMiddleware(metroMiddleware, metroServer)
      : metroMiddleware;
    return (req, res, next) => {
      if (handleServixProxyRequest(req, res)) {
        return;
      }

      // Version self-check endpoint used by the web client to detect stale cached bundles
      if (req.url && req.url.split('?')[0] === '/__servix_version') {
        res.writeHead(200, {
          ...NO_CACHE_HEADERS,
          'Content-Type': 'application/json; charset=utf-8',
        });
        res.end(JSON.stringify({ buildId: BUILD_ID }));
        return;
      }

      applyNoCacheHeaders(res);

      // Wrap HTML responses to inject a per-build cache-busting version query into the bundle URL
      // and a servix-build-id meta tag for client-side version self-check.
      const origWriteHead = res.writeHead.bind(res);
      const origEnd = res.end.bind(res);
      let isHtml = false;
      const htmlChunks = [];

      res.writeHead = (statusCode, statusMessage, headersArg) => {
        applyNoCacheHeaders(res);
        const hdrs =
          typeof statusMessage === 'object' && statusMessage !== null
            ? statusMessage
            : headersArg;
        const ctHeader =
          (hdrs && (hdrs['Content-Type'] || hdrs['content-type'])) ||
          res.getHeader('content-type') ||
          '';
        if (String(ctHeader).toLowerCase().includes('text/html')) {
          isHtml = true;
          if (hdrs && typeof hdrs === 'object') {
            delete hdrs['Content-Length'];
            delete hdrs['content-length'];
          }
          res.removeHeader('content-length');
        }
        return origWriteHead(statusCode, statusMessage, headersArg);
      };

      const origWrite = res.write.bind(res);
      res.write = (chunk, encoding, cb) => {
        const ct = String(res.getHeader('content-type') || '').toLowerCase();
        if (isHtml || ct.includes('text/html')) {
          isHtml = true;
          htmlChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
          if (typeof cb === 'function') cb();
          return true;
        }
        return origWrite(chunk, encoding, cb);
      };

      res.end = (chunk, encoding, cb) => {
        const ct = String(res.getHeader('content-type') || '').toLowerCase();
        if (isHtml || ct.includes('text/html')) {
          if (chunk) {
            htmlChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
          }
          let html = Buffer.concat(htmlChunks).toString('utf8');
          if (!html.includes('servix-build-id')) {
            html = html.replace(
              '</head>',
              `  <meta name="servix-build-id" content="${BUILD_ID}" />\n  </head>`,
            );
          }
          html = html.replace(
            /(src="[^"]*entry\.bundle\?[^"]*)(")/g,
            `$1&v=${BUILD_ID}$2`,
          );
          const outBuf = Buffer.from(html, 'utf8');
          if (!res.headersSent) {
            applyNoCacheHeaders(res);
            res.setHeader('Content-Length', String(outBuf.length));
          }
          return origEnd(outBuf, cb);
        }
        return origEnd(chunk, encoding, cb);
      };

      return baseMiddleware(req, res, next);
    };
  },
};

module.exports = config;
