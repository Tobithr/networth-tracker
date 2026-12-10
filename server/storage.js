import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.resolve(__dirname, '..', 'data');
export const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
export const PORTFOLIO_PATH = path.join(DATA_DIR, 'portfolio.json');
export const MARKET_CACHE_PATH = path.join(DATA_DIR, 'market-cache.json');

export function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

export function createDefaultPortfolio() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    isDemo: false,
    settings: {
      currency: 'EUR',
      defaultRange: '1Y',
      changeRange: '1Y',
      interpolationMode: 'linear',
      theme: 'dark',
    },
    groups: [],
    assets: [],
  };
}

function atomicWriteJson(filePath, data) {
  ensureDataDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  try {
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Fallback for Windows antivirus/file-lock races
    fs.copyFileSync(tmpPath, filePath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
  }
}

export function readPortfolio() {
  ensureDataDir();
  if (!fs.existsSync(PORTFOLIO_PATH)) {
    const initial = createDefaultPortfolio();
    atomicWriteJson(PORTFOLIO_PATH, initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(PORTFOLIO_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return normalizePortfolio(parsed);
  } catch (err) {
    console.error('[storage] Failed to read portfolio.json:', err);
    return createDefaultPortfolio();
  }
}

export function normalizePortfolio(input) {
  const defaults = createDefaultPortfolio();
  if (!input || typeof input !== 'object') return defaults;

  const settings = {
    ...defaults.settings,
    ...(input.settings && typeof input.settings === 'object' ? input.settings : {}),
  };

  const groups = Array.isArray(input.groups) ? input.groups : [];
  const assets = Array.isArray(input.assets) ? input.assets : [];

  return {
    version: 1,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : new Date().toISOString(),
    isDemo: Boolean(input.isDemo),
    settings,
    groups,
    assets,
  };
}

export function writePortfolio(portfolio) {
  const normalized = normalizePortfolio({
    ...portfolio,
    updatedAt: new Date().toISOString(),
  });
  atomicWriteJson(PORTFOLIO_PATH, normalized);
  return normalized;
}

export function createBackup(label = 'backup') {
  ensureDataDir();
  if (!fs.existsSync(PORTFOLIO_PATH)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(BACKUPS_DIR, `portfolio-${label}-${stamp}.json`);
  fs.copyFileSync(PORTFOLIO_PATH, backupFile);

  // Keep only the 15 most recent backups
  try {
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse();
    for (const old of files.slice(15)) {
      fs.unlinkSync(path.join(BACKUPS_DIR, old));
    }
  } catch {
    // ignore cleanup errors
  }
  return backupFile;
}

export function readMarketCache() {
  ensureDataDir();
  if (!fs.existsSync(MARKET_CACHE_PATH)) {
    return { quotes: {}, fx: {} };
  }
  try {
    const raw = fs.readFileSync(MARKET_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      quotes: parsed && typeof parsed.quotes === 'object' ? parsed.quotes : {},
      fx: parsed && typeof parsed.fx === 'object' ? parsed.fx : {},
    };
  } catch {
    return { quotes: {}, fx: {} };
  }
}

export function writeMarketCache(cache) {
  atomicWriteJson(MARKET_CACHE_PATH, cache);
}
