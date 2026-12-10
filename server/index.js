import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DATA_DIR,
  PORTFOLIO_PATH,
  createBackup,
  readPortfolio,
  writePortfolio,
} from './storage.js';
import {
  fetchSecurityChart,
  searchSecurities,
  syncPortfolioMarketData,
} from './market.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT) || 3847;
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
    });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

async function handleRequest(req, res) {
  const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = urlObj.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        dataDir: DATA_DIR,
        portfolioPath: PORTFOLIO_PATH,
        timestamp: new Date().toISOString(),
      });
    }

    // Read portfolio
    if (method === 'GET' && pathname === '/api/portfolio') {
      return sendJson(res, 200, readPortfolio());
    }

    // Save portfolio
    if (method === 'PUT' && pathname === '/api/portfolio') {
      const body = await readJsonBody(req);
      if (!body || typeof body !== 'object') {
        return sendJson(res, 400, { error: 'Invalid portfolio payload' });
      }
      const saved = writePortfolio(body);
      return sendJson(res, 200, saved);
    }

    // Export portfolio backup
    if (method === 'GET' && pathname === '/api/portfolio/export') {
      const portfolio = readPortfolio();
      const stamp = new Date().toISOString().slice(0, 10);
      const body = JSON.stringify(portfolio, null, 2);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="networth-backup-${stamp}.json"`,
      });
      res.end(body);
      return;
    }

    // Import portfolio backup
    if (method === 'POST' && pathname === '/api/portfolio/import') {
      const incoming = await readJsonBody(req);
      if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.assets)) {
        return sendJson(res, 400, { error: 'Backup file must contain an "assets" array.' });
      }
      createBackup('pre-import');
      const saved = writePortfolio({ ...incoming, isDemo: false });
      return sendJson(res, 200, saved);
    }

    // Live search ETFs / Fonds / stocks
    if (method === 'GET' && pathname === '/api/market/search') {
      const q = String(urlObj.searchParams.get('q') || '').trim();
      const baseCurrency = String(urlObj.searchParams.get('baseCurrency') || 'EUR').toUpperCase();
      const kind = String(urlObj.searchParams.get('kind') || 'all').toLowerCase();
      if (!q) return sendJson(res, 200, { results: [] });
      try {
        const results = await searchSecurities(q, baseCurrency, kind);
        return sendJson(res, 200, { results });
      } catch (err) {
        console.error('[market] Search error:', err.message);
        return sendJson(res, 502, { error: err.message || 'Market search unavailable', results: [] });
      }
    }

    // Fetch single security quote + history
    if (method === 'GET' && pathname.startsWith('/api/market/quote/')) {
      const symbol = decodeURIComponent(pathname.slice('/api/market/quote/'.length));
      const force =
        urlObj.searchParams.get('force') === '1' || urlObj.searchParams.get('force') === 'true';
      const baseCurrency = String(urlObj.searchParams.get('baseCurrency') || 'EUR').toUpperCase();
      try {
        const result = await fetchSecurityChart(symbol, { baseCurrency, force });
        return sendJson(res, 200, result.data);
      } catch (err) {
        console.error('[market] Quote error:', err.message);
        return sendJson(res, 502, { error: err.message || 'Could not fetch quote' });
      }
    }

    // Sync all portfolio market assets + FX
    if (method === 'POST' && pathname === '/api/market/sync') {
      const body = await readJsonBody(req);
      const { symbols = [], baseCurrency = 'EUR', force = false } = body || {};
      const result = await syncPortfolioMarketData(symbols, baseCurrency, Boolean(force));
      return sendJson(res, 200, result);
    }

    // Unknown API route
    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Not found' });
    }

    // Serve built frontend static files
    if (fs.existsSync(DIST_DIR)) {
      const safeRel = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
      const candidate = path.join(DIST_DIR, safeRel);
      if (candidate.startsWith(DIST_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        serveStaticFile(res, candidate);
        return;
      }
      const fallback = path.join(DIST_DIR, 'index.html');
      if (fs.existsSync(fallback)) {
        serveStaticFile(res, fallback);
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    console.error('[server] Error handling request:', err);
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
}

const server = http.createServer((req, res) => {
  handleRequest(req, res);
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log('');
  console.log('  ================================================');
  console.log(`    NetWorth Tracker laeuft unter: ${url}`);
  console.log(`    Daten gespeichert in: ${PORTFOLIO_PATH}`);
  console.log('    Zum Beenden einfach dieses Fenster schliessen.');
  console.log('  ================================================');
  console.log('');

  const shouldOpen = process.env.OPEN_BROWSER === '1' || process.argv.includes('--open');
  if (shouldOpen) {
    const cmd =
      process.platform === 'win32'
        ? `start "" "${url}"`
        : process.platform === 'darwin'
          ? `open "${url}"`
          : `xdg-open "${url}"`;
    exec(cmd, () => {});
  }
});
