// Node side of the statusline: stdin, local files and the system theme.
// Rendering itself lives in render.mjs, which the web configurator shares.
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { CACHE_BLOCKS, effectiveLayout, fallbackStatusline, normalizeSettings, renderOutput } from './render.mjs';

export * from './render.mjs';

// Small per-install cache so a refresh does not spawn processes or rescan
// SQLite every time. Every read/write failure just means "no cache".
export const CACHE_DIR = fileURLToPath(new URL('./.cache/', import.meta.url));
export const THEME_TTL_MS = 30000;
const CACHE_READ_KEEP = 20;

function readCache(dir, name) {
  if (!dir) return null;
  try { return JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { return null; }
}

function writeCache(dir, name, data) {
  if (!dir) return;
  try {
    mkdirSync(dir, { recursive: true });
    // Write then rename, so a parallel refresh never reads half a file.
    const tmp = join(dir, `${name}.${process.pid}.tmp`);
    writeFileSync(tmp, JSON.stringify(data));
    renameSync(tmp, join(dir, name));
  } catch { /* Another window may hold the file; the next refresh retries. */ }
}

const queryWindowsTheme = () => execFileSync('reg.exe', ['query',
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', '/v', 'AppsUseLightTheme'],
{ encoding: 'utf8', windowsHide: true, timeout: 500, stdio: ['ignore', 'pipe', 'ignore'] });

// `defaults` prints "Dark" in dark mode and exits 1 (key absent) in light mode.
function queryMacTheme() {
  try {
    const out = execFileSync('defaults', ['read', '-g', 'AppleInterfaceStyle'],
      { encoding: 'utf8', timeout: 500, stdio: ['ignore', 'pipe', 'ignore'] });
    return /dark/i.test(out) ? 'dark' : 'light';
  } catch (error) {
    return typeof error?.status === 'number' ? 'light' : null;
  }
}

function systemTheme({ platform, queryWindows, queryMac }) {
  if (platform === 'win32') {
    try {
      const value = /AppsUseLightTheme\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(queryWindows());
      if (value) return parseInt(value[1], 16) === 0 ? 'dark' : 'light';
    } catch { /* Theme detection must not disable the statusline. */ }
  } else if (platform === 'darwin') {
    try { return queryMac(); } catch { /* fall through */ }
  }
  return null;
}

// Order: the user's own setting, AGY's colorScheme, the OS (cached briefly so a
// long session still follows day/night), COLORFGBG, then dark, which most
// terminals use.
export function readTheme({ home = homedir(), platform = process.platform, env = process.env, setting = 'auto',
  cacheDir = null, now = Date.now(), queryWindows = queryWindowsTheme, queryMac = queryMacTheme } = {}) {
  if (setting === 'light' || setting === 'dark') return setting;
  try {
    const config = JSON.parse(readFileSync(join(home, '.gemini', 'antigravity-cli', 'settings.json'), 'utf8').replace(/^﻿/, ''));
    const scheme = String(config.colorScheme || '').toLowerCase();
    if (scheme.includes('light')) return 'light';
    if (/dark|night/.test(scheme)) return 'dark';
  } catch { /* Use the terminal/system theme when AGY has no explicit scheme. */ }
  if (platform === 'win32' || platform === 'darwin') {
    const cached = readCache(cacheDir, 'theme.json');
    if (cached?.platform === platform && ['light', 'dark'].includes(cached.theme) && now - cached.at >= 0 && now - cached.at < THEME_TTL_MS) {
      return cached.theme;
    }
    const theme = systemTheme({ platform, queryWindows, queryMac });
    if (theme) {
      writeCache(cacheDir, 'theme.json', { platform, theme, at: now });
      return theme;
    }
  }
  const background = Number(env.COLORFGBG?.split(';').at(-1));
  if (Number.isInteger(background) && background >= 0 && background <= 15) {
    return background === 7 || background >= 9 ? 'light' : 'dark';
  }
  return 'dark';
}

export function readSettings(path = new URL('./settings.json', import.meta.url)) {
  try { return normalizeSettings(JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''))); }
  catch { return normalizeSettings(null); }
}

const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

// Read only the protobuf fields needed for the recorded response completion.
function pbField(data, wanted) {
  const b = Buffer.from(data || []);
  let offset = 0;
  const varint = () => {
    let value = 0n;
    for (let shift = 0n; shift < 70n && offset < b.length; shift += 7n) {
      const byte = b[offset++];
      value |= BigInt(byte & 127) << shift;
      if (byte < 128) return Number(value);
    }
    throw new Error('Incomplete protobuf varint');
  };
  while (offset < b.length) {
    const tag = varint();
    const wire = tag & 7;
    let value;
    if (wire === 0) value = varint();
    else if (wire === 2) {
      const length = varint();
      if (length < 0 || offset + length > b.length) throw new Error('Incomplete protobuf field');
      value = b.subarray(offset, offset + length);
      offset += length;
    } else if (wire === 1 || wire === 5) offset += wire === 1 ? 8 : 4;
    else throw new Error('Unsupported protobuf wire type');
    if (tag >>> 3 === wanted) return value;
  }
  return undefined;
}

export function responseCompletedAt(metadata) {
  try {
    const stamp = pbField(metadata, 8);
    if (!Buffer.isBuffer(stamp)) return null;
    const seconds = number(pbField(stamp, 1));
    const nanos = number(pbField(stamp, 2) ?? 0);
    return seconds > 0 && nanos !== null ? seconds * 1000 + nanos / 1e6 : null;
  } catch { return null; }
}

function sumCacheRead(rows) {
  let sum = 0;
  let saw = false;
  for (const r of rows) {
    try {
      const m1 = pbField(r.data, 1);
      if (!Buffer.isBuffer(m1)) continue;
      const usage = pbField(m1, 4);
      if (!Buffer.isBuffer(usage)) continue;
      const cached = number(pbField(usage, 5));
      if (cached !== null) {
        sum += cached;
        saw = true;
      }
    } catch { /* ignore malformed row */ }
  }
  return { sum, saw };
}

// The session total grows by one row per model call, so remember the last sum
// and only decode rows added since. Any sign that old rows changed (fewer rows,
// a lower max rowid, or a new-row count that does not add up) means a full rescan.
export function sessionCacheRead(db, id, cacheDir = null, now = Date.now()) {
  const hasTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'gen_metadata'").get();
  if (!hasTable) return null;
  let entry;
  try {
    const stats = db.prepare('SELECT COUNT(*) AS count, MAX(rowid) AS maxRowid FROM gen_metadata').get();
    const count = Number(stats.count);
    const maxRowid = Number(stats.maxRowid ?? 0);
    const cache = readCache(cacheDir, 'cache-read.json') || {};
    const prev = cache[id];
    if (prev && count >= prev.count && maxRowid >= prev.maxRowid) {
      const rows = db.prepare('SELECT data FROM gen_metadata WHERE rowid > ?').all(prev.maxRowid);
      if (rows.length === count - prev.count) {
        const added = sumCacheRead(rows);
        entry = { count, maxRowid, sum: prev.sum + added.sum, saw: prev.saw || added.saw };
      }
    }
    entry ||= { count, maxRowid, ...sumCacheRead(db.prepare('SELECT data FROM gen_metadata').all()) };
    if (cacheDir && (prev?.count !== entry.count || prev?.maxRowid !== entry.maxRowid)) {
      // Keep only the most recently used conversations.
      const next = Object.fromEntries(Object.entries({ ...cache, [id]: { ...entry, at: now } })
        .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0)).slice(0, CACHE_READ_KEEP));
      writeCache(cacheDir, 'cache-read.json', next);
    }
  } catch {
    // e.g. a table without rowid: fall back to the plain full scan.
    entry = sumCacheRead(db.prepare('SELECT data FROM gen_metadata').all());
  }
  return entry.saw ? entry.sum : null;
}

// Timing of the newest finished model request, from its gen_metadata row:
// chat_model (1) -> time_to_first_token (11) + streaming_duration (12), each a
// Duration {seconds 1, nanos 2}, and usage (4).output_tokens (3). Field numbers
// match the desktop agy-capsule sidecar, which reads the same rows.
export function lastRequestTiming(db) {
  const hasTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'gen_metadata'").get();
  if (!hasTable) return null;
  // A still-streaming or failed request has no timings yet; look a few rows back.
  for (const row of db.prepare('SELECT data FROM gen_metadata ORDER BY rowid DESC LIMIT 20').all()) {
    try {
      const chat = pbField(row.data, 1);
      if (!Buffer.isBuffer(chat)) continue;
      const seconds = field => {
        const d = pbField(chat, field);
        if (!Buffer.isBuffer(d)) return null;
        return (number(pbField(d, 1)) ?? 0) + (number(pbField(d, 2)) ?? 0) / 1e9;
      };
      const ttft = seconds(11);
      const streaming = seconds(12);
      const usage = pbField(chat, 4);
      const output = Buffer.isBuffer(usage) ? number(pbField(usage, 3)) : null;
      if (ttft === null || streaming === null || !output || ttft + streaming <= 0) continue;
      return { ttft, duration: ttft + streaming, tps: output / (ttft + streaming) };
    } catch { /* ignore malformed row */ }
  }
  return null;
}

export async function readConversationStats(payload, home = homedir(), { needLastResponseAt = true, needCacheRead = false, needSpeed = false, cacheDir = null } = {}) {
  const id = payload?.conversation_id || payload?.session_id;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id || '')) {
    return { lastResponseAtMs: null, sessionCacheReadTokens: null, lastRequest: null };
  }
  if (!needLastResponseAt && !needCacheRead && !needSpeed) {
    return { lastResponseAtMs: null, sessionCacheReadTokens: null, lastRequest: null };
  }
  let db;
  let lastResponseAtMs = null;
  let sessionCacheReadTokens = null;
  let lastRequest = null;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    db = new DatabaseSync(join(home, '.gemini', 'antigravity-cli', 'conversations', `${id}.db`), { readOnly: true });
    if (needLastResponseAt && payload?.context_window?.current_usage) {
      const row = db.prepare('SELECT metadata FROM steps WHERE step_type = 15 AND status = 3 ORDER BY idx DESC LIMIT 1').get();
      lastResponseAtMs = row ? responseCompletedAt(row.metadata) : null;
    }
    if (needCacheRead) sessionCacheReadTokens = sessionCacheRead(db, id.toLowerCase(), cacheDir);
    if (needSpeed) lastRequest = lastRequestTiming(db);
  } catch { /* ignore sqlite read errors */ }
  finally { db?.close(); }
  return { lastResponseAtMs, sessionCacheReadTokens, lastRequest };
}

export async function readLastResponseAt(payload, home = homedir()) {
  const { lastResponseAtMs } = await readConversationStats(payload, home, { needLastResponseAt: true, needCacheRead: false });
  return lastResponseAtMs;
}

export async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const settings = readSettings();
  try {
    const payload = JSON.parse(input);
    const color = !('NO_COLOR' in process.env) && !process.argv.includes('--plain') && settings.textColor !== 'plain';
    const theme = color ? readTheme({ setting: settings.theme, cacheDir: CACHE_DIR }) : 'light';
    const allBlocks = new Set(effectiveLayout(settings).flatMap(r => [...r.left, ...r.right]));
    const hasCacheBlock = [...CACHE_BLOCKS].some(id => allBlocks.has(id));
    const needLastResponseAt = hasCacheBlock && color && settings.cache !== 'off';
    const needCacheRead = allBlocks.has('cacheRead');
    const needSpeed = allBlocks.has('ttft') || allBlocks.has('tps');
    const { lastResponseAtMs, sessionCacheReadTokens, lastRequest } = await readConversationStats(payload, homedir(), { needLastResponseAt, needCacheRead, needSpeed, cacheDir: CACHE_DIR });
    process.stdout.write(renderOutput(payload, { color, lastResponseAtMs, sessionCacheReadTokens, lastRequest, settings, theme }));
  } catch {
    // A missing or malformed update should not disable the CLI's statusline.
    const fallback = fallbackStatusline(settings);
    process.stdout.write(fallback ? `${fallback}\n` : '\n');
  }
}

// Node reports this module by its real path; argv[1] may go through a symlink
// (macOS /var -> /private/var, npm bin links), so compare real paths.
const isEntry = () => { try { return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (process.argv[1] && isEntry()) await main();
