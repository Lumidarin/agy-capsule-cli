import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const MODES = Object.freeze({
  standard: Object.freeze({
    contextLabel: true,
    context: true,
    capacity: true,
    cacheLabel: true,
    cache: true,
    quotaGroup: true,
    quota5hIcon: true,
    quota5h: true,
    reset5h: true,
    quotaWeeklyIcon: true,
    quotaWeekly: true,
    resetWeekly: true,
  }),
  compact: Object.freeze({
    contextLabel: false,
    context: true,
    capacity: true,
    cacheLabel: false,
    cache: false,
    quotaGroup: false,
    quota5hIcon: true,
    quota5h: true,
    reset5h: true,
    quotaWeeklyIcon: true,
    quotaWeekly: true,
    resetWeekly: true,
  }),
  pi: Object.freeze({
    contextLabel: false,
    context: false,
    capacity: false,
    cacheLabel: false,
    cache: false,
    quotaGroup: false,
    quota5hIcon: true,
    quota5h: true,
    reset5h: true,
    quotaWeeklyIcon: true,
    quotaWeekly: true,
    resetWeekly: true,
  }),
});

export const SHOW_KEYS = Object.freeze(Object.keys(MODES.standard));
export const BLOCK_KEYS = Object.freeze([
  'shortcuts',
  'model',
  'effort',
  'tokensIn',
  'tokensOut',
  'cacheRead',
  'contextLabel',
  'context',
  'capacity',
  'contextCompact',
  'cacheLabel',
  'cache',
  'cacheCompact',
  'quotaGroup',
  'quota5hIcon',
  'quota5h',
  'reset5h',
  'quotaWeeklyIcon',
  'quotaWeekly',
  'resetWeekly',
]);
const BLOCK_SET = new Set(BLOCK_KEYS);

export const LAYOUT_PRESETS = Object.freeze({
  standard: Object.freeze([
    Object.freeze({ left: Object.freeze(['shortcuts']), right: Object.freeze(['model', 'effort']) }),
    Object.freeze({
      left: Object.freeze(['contextLabel', 'context', 'capacity', 'cacheLabel', 'cache']),
      right: Object.freeze(['quotaGroup', 'quota5hIcon', 'quota5h', 'reset5h', 'quotaWeeklyIcon', 'quotaWeekly', 'resetWeekly']),
    }),
  ]),
  compact: Object.freeze([
    Object.freeze({ left: Object.freeze(['shortcuts']), right: Object.freeze(['model', 'effort']) }),
    Object.freeze({
      left: Object.freeze(['context', 'capacity']),
      right: Object.freeze(['quota5hIcon', 'quota5h', 'reset5h', 'quotaWeeklyIcon', 'quotaWeekly', 'resetWeekly']),
    }),
  ]),
  pi: Object.freeze([
    Object.freeze({
      left: Object.freeze(['tokensIn', 'tokensOut', 'cacheRead', 'cacheCompact', 'contextCompact']),
      right: Object.freeze(['quota5hIcon', 'quota5h', 'reset5h', 'quotaWeeklyIcon', 'quotaWeekly', 'resetWeekly', 'model', 'effort']),
    }),
  ]),
});

export const TEXT_COLOR_MODES = Object.freeze(['inherit', 'fixed', 'muted', 'plain']);
// Markers in front of the 5h and weekly quota: [5h, weekly].
export const QUOTA_MARKS = Object.freeze({ emoji: ['🕔', '📅'], zh: ['伍', '周'], en: ['5h', 'wk'] });

// Cache thresholds are minutes since the last response; context thresholds are used %;
// quota thresholds are remaining % (yellow at <= quotaAmber, red at <= quotaRed).
export const DEFAULT_THRESHOLDS = Object.freeze({ cacheAmber: 3, cacheRed: 4, contextAmber: 75, contextRed: 90, quotaAmber: 25, quotaRed: 10 });
export const THRESHOLD_LIMITS = Object.freeze({
  cacheAmber: [1, 999], cacheRed: [1, 999], contextAmber: [1, 100], contextRed: [1, 100], quotaAmber: [0, 100], quotaRed: [0, 100],
});
export const THRESHOLD_KEYS = Object.freeze(Object.keys(DEFAULT_THRESHOLDS));

export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'standard',
  textColor: 'inherit',
  quotaMark: 'emoji',
  context: 'text',
  cache: 'dot',
  quota: 'dot',
  thresholds: DEFAULT_THRESHOLDS,
  show: MODES.standard,
});

export function validThreshold(key, value) {
  const [min, max] = THRESHOLD_LIMITS[key] || [];
  return Number.isInteger(value) && value >= min && value <= max;
}

export function normalizeThresholds(value) {
  const result = { ...DEFAULT_THRESHOLDS };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of THRESHOLD_KEYS) if (validThreshold(key, value[key])) result[key] = value[key];
  }
  return result;
}

function cacheToneFor(age, t) {
  if (age === null) return 'neutral';
  return age >= t.cacheRed * 60000 ? 'red' : age >= t.cacheAmber * 60000 ? 'amber' : 'neutral';
}

function quotaToneFor(percent, t) {
  if (percent === null) return 'neutral';
  return percent <= t.quotaRed ? 'red' : percent <= t.quotaAmber ? 'amber' : 'neutral';
}

function contextToneFor(percentage, t) {
  if (percentage === null) return 'neutral';
  return percentage >= t.contextRed ? 'red' : percentage >= t.contextAmber ? 'amber' : 'neutral';
}

export const PALETTES = Object.freeze({
  light: Object.freeze({ body: [22, 22, 22], muted: [91, 107, 115], neutral: [138, 144, 151], amber: [152, 97, 0], red: [208, 42, 48] }),
  dark: Object.freeze({ body: [241, 243, 245], muted: [185, 195, 208], neutral: [185, 195, 208], amber: [255, 209, 102], red: [255, 133, 133] }),
});

export function readTheme({ home = homedir(), platform = process.platform, env = process.env,
  queryWindows = () => execFileSync('reg.exe', ['query',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', '/v', 'AppsUseLightTheme'],
  { encoding: 'utf8', windowsHide: true, timeout: 500, stdio: ['ignore', 'pipe', 'ignore'] }) } = {}) {
  try {
    const config = JSON.parse(readFileSync(join(home, '.gemini', 'antigravity-cli', 'settings.json'), 'utf8').replace(/^\uFEFF/, ''));
    const scheme = String(config.colorScheme || '').toLowerCase();
    if (scheme.includes('light')) return 'light';
    if (/dark|night/.test(scheme)) return 'dark';
  } catch { /* Use the terminal/system theme when AGY has no explicit scheme. */ }
  // Re-read on each host refresh so a long-running session follows day/night.
  if (platform === 'win32') {
    try {
      const value = /AppsUseLightTheme\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(queryWindows());
      if (value) return parseInt(value[1], 16) === 0 ? 'dark' : 'light';
    } catch { /* Theme detection must not disable the statusline. */ }
  }
  const background = Number(env.COLORFGBG?.split(';').at(-1));
  if (Number.isInteger(background) && background >= 0 && background <= 15) {
    return background === 7 || background >= 9 ? 'light' : 'dark';
  }
  return 'light';
}

export function normalizeLayout(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 2) return null;
  const seen = new Set();
  const rows = [];
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
    if (!Array.isArray(row.left) || !Array.isArray(row.right)) return null;
    const cleanSide = arr => {
      const out = [];
      for (const item of arr) {
        if (typeof item !== 'string' || !BLOCK_SET.has(item)) return null;
        if (!seen.has(item)) {
          seen.add(item);
          out.push(item);
        }
      }
      return out;
    };
    const left = cleanSide(row.left);
    const right = cleanSide(row.right);
    if (!left || !right) return null;
    rows.push({ left, right });
  }
  return rows;
}

export function parseLayoutSpec(spec) {
  if (typeof spec !== 'string') return null;
  const trimmed = spec.trim();
  if (!trimmed) return null;
  const rowSpecs = trimmed.split(';');
  if (rowSpecs.length < 1 || rowSpecs.length > 2) return null;
  const parsed = [];
  for (const rs of rowSpecs) {
    const sides = rs.split('|');
    if (sides.length !== 2) return null;
    const parseSide = s => s.trim() ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
    parsed.push({ left: parseSide(sides[0]), right: parseSide(sides[1]) });
  }
  return normalizeLayout(parsed);
}

export function formatLayoutSpec(layout) {
  if (!Array.isArray(layout) || !layout.length) return '';
  return layout.map(r => `${r.left.join(',')}|${r.right.join(',')}`).join(';');
}

export function effectiveLayout(settings) {
  const prefs = normalizeSettings(settings);
  if (prefs.layout) return prefs.layout;
  if (prefs.mode === 'pi') return LAYOUT_PRESETS.pi.map(r => ({ left: [...r.left], right: [...r.right] }));
  return null;
}

export function normalizeSettings(value) {
  const mode = value?.mode && Object.hasOwn(MODES, value.mode)
    ? value.mode
    : value?.compact === true ? 'compact' : DEFAULT_SETTINGS.mode;
  const show = { ...MODES[mode] };
  // Backwards compatibility for legacy label/group keys.
  if (value?.contextLabel === 'off') show.contextLabel = false;
  if (value?.cacheLabel === 'off') show.cacheLabel = false;
  if (value?.quota5hLabel === 'off') show.quota5hIcon = false;
  if (value?.quotaWeeklyLabel === 'off') show.quotaWeeklyIcon = false;
  if (value?.show && typeof value.show === 'object' && !Array.isArray(value.show)) {
    if (typeof value.show.quota === 'boolean') {
      for (const k of ['quotaGroup', 'quota5hIcon', 'quota5h', 'reset5h', 'quotaWeeklyIcon', 'quotaWeekly', 'resetWeekly']) {
        show[k] = value.show.quota;
      }
    }
    if (typeof value.show.reset === 'boolean') {
      show.reset5h = value.show.reset;
      show.resetWeekly = value.show.reset;
    }
    for (const key of SHOW_KEYS) {
      if (typeof value.show[key] === 'boolean') show[key] = value.show[key];
    }
  }
  const layout = value?.layout !== undefined && value?.layout !== null ? normalizeLayout(value.layout) : null;
  const result = {
    mode,
    textColor: TEXT_COLOR_MODES.includes(value?.textColor) ? value.textColor : DEFAULT_SETTINGS.textColor,
    quotaMark: Object.hasOwn(QUOTA_MARKS, value?.quotaMark ?? '') ? value.quotaMark : DEFAULT_SETTINGS.quotaMark,
    context: DEFAULT_SETTINGS.context,
    cache: DEFAULT_SETTINGS.cache,
    quota: DEFAULT_SETTINGS.quota,
    thresholds: normalizeThresholds(value?.thresholds),
    show,
  };
  if (layout) result.layout = layout;
  for (const key of ['context', 'cache', 'quota']) {
    const allowed = key === 'context' ? ['text', 'off'] : ['text', 'dot', 'off'];
    if (allowed.includes(value?.[key])) result[key] = value[key];
  }
  return result;
}

export function readSettings(path = new URL('./settings.json', import.meta.url)) {
  try { return normalizeSettings(JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))); }
  catch { return normalizeSettings(null); }
}

const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
// Payload labels are terminal text, never terminal control sequences.
const label = value => String(value ?? '').replace(/[^\x20-\x7e]/g, '').trim();
const knownBuckets = {
  'gemini-5h': ['Gemini', '5h'],
  'gemini-weekly': ['Gemini', 'weekly'],
  'gemini-argon-wtu-weekly': ['Argon', 'weekly'],
  '3p-5h': ['Claude', '5h'],
  '3p-weekly': ['Claude', 'weekly'],
};

function charWidth(ch) {
  const cp = ch.codePointAt(0);
  if (cp > 0xffff) return 2;
  if ((cp >= 0x2e80 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xff00 && cp <= 0xff60)) return 2;
  return 1;
}

export function displayWidth(text) {
  let w = 0;
  for (const ch of text) w += charWidth(ch);
  return w;
}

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

export async function readConversationStats(payload, home = homedir(), { needLastResponseAt = true, needCacheRead = false } = {}) {
  const id = payload?.conversation_id || payload?.session_id;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id || '')) {
    return { lastResponseAtMs: null, sessionCacheReadTokens: null };
  }
  if (!needLastResponseAt && !needCacheRead) {
    return { lastResponseAtMs: null, sessionCacheReadTokens: null };
  }
  let db;
  let lastResponseAtMs = null;
  let sessionCacheReadTokens = null;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    db = new DatabaseSync(join(home, '.gemini', 'antigravity-cli', 'conversations', `${id}.db`), { readOnly: true });
    if (needLastResponseAt && payload?.context_window?.current_usage) {
      const row = db.prepare('SELECT metadata FROM steps WHERE step_type = 15 AND status = 3 ORDER BY idx DESC LIMIT 1').get();
      lastResponseAtMs = row ? responseCompletedAt(row.metadata) : null;
    }
    if (needCacheRead) {
      const hasTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'gen_metadata'").get();
      if (hasTable) {
        const rows = db.prepare('SELECT data FROM gen_metadata').all();
        let sum = 0;
        let sawAny = false;
        for (const r of rows) {
          try {
            const m1 = pbField(r.data, 1);
            if (!Buffer.isBuffer(m1)) continue;
            const usage = pbField(m1, 4);
            if (!Buffer.isBuffer(usage)) continue;
            const cached = number(pbField(usage, 5));
            if (cached !== null) {
              sum += cached;
              sawAny = true;
            }
          } catch { /* ignore malformed row */ }
        }
        if (sawAny) sessionCacheReadTokens = sum;
      }
    }
  } catch { /* ignore sqlite read errors */ }
  finally { db?.close(); }
  return { lastResponseAtMs, sessionCacheReadTokens };
}

export async function readLastResponseAt(payload, home = homedir()) {
  const { lastResponseAtMs } = await readConversationStats(payload, home, { needLastResponseAt: true, needCacheRead: false });
  return lastResponseAtMs;
}

export function cleanModelName(payload) {
  return label(payload?.model?.display_name || payload?.model?.id || '--').replace(/\s*\((?:low|medium|high|xhigh|max)\)$/i, '');
}

export function shortModelName(payload) {
  const full = cleanModelName(payload);
  const stripped = full.replace(/^(?:Gemini\s+\d+(?:\.\d+)?|Gemini|Claude|OpenAI|GPT)\s+/i, '').trim();
  return stripped || full;
}

export function renderModelLine(payload, color = false, theme = 'light', textColor = DEFAULT_SETTINGS.textColor) {
  const width = Math.max(1, Math.floor(number(payload?.terminal_width) || 80) - 2);
  const effort = label(payload?.model?.effort);
  const model = cleanModelName(payload);
  const right = (model + (effort ? ` · ${effort}` : '')).slice(0, width);
  let left = ['working', 'tool_use'].includes(payload?.agent_state) ? 'esc to cancel' : '? for shortcuts';
  if (left.length + 2 + right.length > width) left = '';
  const line = left + ' '.repeat(width - left.length - right.length) + right;
  return color && textColor !== 'plain' ? tint(line, 'muted', theme) : line;
}

export function formatTokens(value) {
  const n = number(value);
  if (n === null) return '--';
  if (n < 1000) return String(Math.round(n));
  return n < 999950 ? `${(n / 1000).toFixed(1)}K` : `${(n / 1000000).toFixed(1)}M`;
}

export function formatCompactTokens(value) {
  const n = number(value);
  if (n === null) return '--';
  if (n < 1000) return String(Math.round(n));
  if (n < 10000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 999500) return `${Math.round(n / 1000)}k`;
  return `${(n / 1000000).toFixed(1)}M`;
}

export function resetText(bucket, now) {
  const timestamp = typeof bucket.reset_time === 'string' ? Date.parse(bucket.reset_time) : NaN;
  const seconds = Number.isFinite(timestamp) ? (timestamp - now) / 1000 : number(bucket.reset_in_seconds);
  if (seconds === null) return '';
  if (seconds <= 0) return ' (due)'; // No promise that a stale bucket has actually reset.
  if (seconds < 60) return ' (<1m)';
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return ` (${minutes}m)`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return ` (${hours}h ${minutes % 60}m)`;
  return ` (${Math.floor(hours / 24)}d ${hours % 24}h)`;
}

function currentGroup(model, quota) {
  const name = `${model?.id || ''} ${model?.display_name || ''}`.toLowerCase();
  if (/claude|sonnet|opus|haiku/.test(name)) return 'Claude';
  if (name.includes('argon') && quota?.['gemini-argon-wtu-weekly']) return 'Argon';
  if (/gemini|hydrogen|argon/.test(name)) return 'Gemini';
  return null;
}

function quotaTone(payload, show = MODES.standard, t = DEFAULT_THRESHOLDS) {
  const selected = currentGroup(payload.model, payload.quota);
  let shortTone = 'neutral';
  for (const [id, bucket] of Object.entries(payload.quota || {})) {
    if (!bucket || bucket.disabled === true || knownBuckets[id]?.[0] !== selected) continue;
    const kind = knownBuckets[id]?.[1];
    if (kind === '5h' && !show.quota5h && !show.quota5hIcon && !show.reset5h) continue;
    if (kind === 'weekly' && !show.quotaWeekly && !show.quotaWeeklyIcon && !show.resetWeekly) continue;
    const fraction = number(bucket.remaining_fraction);
    if (fraction === null) continue;
    const percent = Math.round(fraction * 100);
    const tone = quotaToneFor(percent, t);
    if (kind === 'weekly' && tone === 'red') return 'red';
    if (kind === '5h') shortTone = tone;
  }
  return shortTone;
}

// Keep the approved daylight amber; use brighter colors against dark backgrounds.
function tint(text, tone, theme = 'light') {
  const rgb = (PALETTES[theme] || PALETTES.light)[tone].join(';');
  return `\x1b[38;2;${rgb}m${text}\x1b[0m`;
}

function paintBase(text, tone, theme = 'light') {
  if (!text) return text;
  const code = `\x1b[38;2;${(PALETTES[theme] || PALETTES.light)[tone].join(';')}m`;
  return code + text.replaceAll('\x1b[0m', code) + '\x1b[0m';
}

// The reset countdown sits right against its percentage: "96%(2h 26m)".
function attachReset(parts, text, afterPercent) {
  if (!text) return;
  if (afterPercent && parts.length) parts[parts.length - 1] += text;
  else parts.push(text);
}

function quotaGroups(quota, model, now, countdown, showName = true, show = MODES.standard, marks = QUOTA_MARKS.emoji) {
  const selected = currentGroup(model, quota);
  if (!selected) return [];
  const groups = new Map();
  const entries = Object.entries(quota && typeof quota === 'object' ? quota : {});
  const order = Object.keys(knownBuckets);
  entries.sort(([a], [b]) => (order.indexOf(a) < 0 ? 999 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 999 : order.indexOf(b)) || a.localeCompare(b));
  for (const [id, bucket] of entries) {
    if (!bucket || typeof bucket !== 'object' || bucket.disabled === true) continue;
    const [group, kind] = knownBuckets[id] || [label(id) || 'Unknown', ''];
    if (group !== selected) continue;
    const fraction = number(bucket.remaining_fraction);
    const amount = number(bucket.remaining_amount);
    const value = fraction !== null ? `${Math.round(fraction * 100)}%` : amount !== null ? `${formatTokens(amount)} units` : '--';
    const parts = [];
    if (kind === '5h') {
      if (show.quota5hIcon) parts.push(marks[0]);
      if (show.quota5h) parts.push(value);
      if (countdown && show.reset5h) attachReset(parts, resetText(bucket, now).trim(), show.quota5h);
    } else if (kind === 'weekly') {
      if (show.quotaWeeklyIcon) parts.push(marks[1]);
      if (show.quotaWeekly) parts.push(value);
      if (countdown && show.resetWeekly) attachReset(parts, resetText(bucket, now).trim(), show.quotaWeekly);
    } else {
      parts.push(value);
      if (countdown && (show.reset5h || show.resetWeekly)) attachReset(parts, resetText(bucket, now).trim(), true);
    }
    if (!parts.length) continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(parts.join(' '));
  }
  if (!groups.size && showName) return [selected];
  return [...groups].map(([name, parts]) => `${showName ? name + ' ' : ''}${parts.join(' ')}`);
}

function clipText(text, budget) {
  let clipped = '';
  let used = 0;
  // Keep terminal text intact when the window is extremely narrow.
  for (const char of text) {
    const w = charWidth(char);
    if (used + w > budget) break;
    clipped += char;
    used += w;
  }
  return clipped;
}

function fallbackStatusline(settings) {
  const { show } = normalizeSettings(settings);
  const ctxParts = [];
  if (show.contextLabel) ctxParts.push('Ctx');
  if (show.context) ctxParts.push('--');
  if (show.capacity) ctxParts.push('(--)');
  const cacheParts = [];
  if (show.cacheLabel) cacheParts.push('Cache');
  if (show.cache) cacheParts.push('--');
  const parts = [ctxParts.join(' '), cacheParts.join(' ')].filter(Boolean);
  if (!parts.length && (show.quota5h || show.quotaWeekly)) parts.push('--');
  return parts.join('  ');
}

export function renderStatusline(payload = {}, { now = Date.now(), color = false, lastResponseAtMs = null, settings = DEFAULT_SETTINGS, theme = 'light' } = {}) {
  const prefs = normalizeSettings(settings);
  const { show } = prefs;
  const p = payload && typeof payload === 'object' ? payload : {};
  const width = Math.max(1, Math.floor(number(p.terminal_width) || 80) - 2);
  const context = p.context_window || {};
  const percentage = number(context.used_percentage);
  const size = number(context.context_window_size);
  const pct = percentage === null ? '--' : `${percentage.toFixed(1)}%`;
  const capStr = `(${size > 0 ? formatTokens(size) : '--'})`;
  const usage = context.current_usage;
  let cacheHit = null;
  if (usage && width >= 30) {
    const input = number(usage.input_tokens);
    const cached = number(usage.cache_read_input_tokens);
    cacheHit = input !== null && cached !== null && input + cached > 0
      ? `${(cached / (input + cached) * 100).toFixed(1)}%` : '--';
  }

  const buildLeft = ({ withContext = true, withCapacity = true, withCache = true, shortContext = false } = {}) => {
    const ctxParts = [];
    if (withContext && show.contextLabel) ctxParts.push(shortContext ? 'C' : 'Ctx');
    if (withContext && show.context) ctxParts.push(pct);
    if (withCapacity && show.capacity) ctxParts.push(capStr);
    const cacheParts = [];
    if (withCache && cacheHit !== null) {
      if (show.cacheLabel) cacheParts.push('Cache');
      if (show.cache) cacheParts.push(cacheHit);
      if (cacheParts.length && prefs.cache === 'dot') cacheParts.push('●');
    }
    return [ctxParts.join(' '), cacheParts.join(' ')].filter(Boolean).join('  ');
  };

  const anyRightEnabled = show.quotaGroup || show.quota5hIcon || show.quota5h || show.reset5h || show.quotaWeeklyIcon || show.quotaWeekly || show.resetWeekly;
  const buildRight = (countdown, showName = show.quotaGroup) => {
    if (!anyRightEnabled) return '';
    const text = quotaGroups(p.quota, p.model, now, countdown, showName, show, QUOTA_MARKS[prefs.quotaMark]).join(' | ');
    if (text) return `${prefs.quota === 'dot' ? '● ' : ''}${text}`;
    return !currentGroup(p.model, p.quota) && (show.quota5h || show.quotaWeekly) ? '--' : '';
  };

  let leftOpts = { withContext: true, withCapacity: true, withCache: true, shortContext: false };
  let left = buildLeft(leftOpts);
  let right = buildRight(width >= 70, show.quotaGroup);
  const fits = () => displayWidth(left) + (left && right ? 2 : 0) + displayWidth(right) <= width;

  // Keep one row: reduce optional detail before sacrificing context or quotas.
  if (!fits()) right = buildRight(false, show.quotaGroup);
  if (!fits() && (show.context || show.contextLabel || show.capacity)) { leftOpts = { ...leftOpts, withCache: false }; left = buildLeft(leftOpts); }
  if (!fits() && (show.context || show.contextLabel)) { leftOpts = { ...leftOpts, withCapacity: false }; left = buildLeft(leftOpts); }
  if (!fits()) right = buildRight(false, false);
  if (!fits()) {
    if (right) {
      leftOpts = { withContext: width >= 12 && (show.context || show.contextLabel), withCapacity: false, withCache: false, shortContext: true };
      left = buildLeft(leftOpts);
      const budget = Math.max(1, width - displayWidth(left) - (left ? 1 : 0));
      right = clipText(right, budget);
    } else {
      leftOpts = { ...leftOpts, withCache: (show.context || show.contextLabel) ? false : leftOpts.withCache, shortContext: true };
      left = buildLeft(leftOpts);
      if (!fits()) left = clipText(left, width);
    }
  }

  // Compute padding before adding ANSI controls; quota ends at the right edge.
  const padding = right ? ' '.repeat(Math.max(0, width - displayWidth(left) - displayWidth(right))) : '';
  const useColor = color && prefs.textColor !== 'plain';
  const baseTone = prefs.textColor === 'fixed' ? 'body' : prefs.textColor === 'muted' ? 'muted' : null;
  if (useColor) {
    const age = number(lastResponseAtMs) !== null ? now - lastResponseAtMs : null;
    const cacheTone = cacheToneFor(age, prefs.thresholds);
    const ctxTone = contextToneFor(percentage, prefs.thresholds);
    if (left) {
      const ctxParts = [];
      if (leftOpts.withContext && show.contextLabel) ctxParts.push(leftOpts.shortContext ? 'C' : 'Ctx');
      if (leftOpts.withContext && show.context) {
        const pctColored = prefs.context === 'text' && ctxTone !== 'neutral' ? tint(pct, ctxTone, theme) : pct;
        ctxParts.push(pctColored);
      }
      if (leftOpts.withCapacity && show.capacity) ctxParts.push(capStr);

      let cacheColored = '';
      if (leftOpts.withCache && cacheHit !== null) {
        const cacheParts = [];
        if (show.cacheLabel) cacheParts.push('Cache');
        if (show.cache) cacheParts.push(cacheHit);
        if (cacheParts.length) {
          cacheColored = cacheParts.join(' ');
          if (prefs.cache === 'dot') cacheColored += ` ${tint('●', cacheTone, theme)}`;
          else if (prefs.cache === 'text' && cacheTone !== 'neutral') cacheColored = tint(cacheColored, cacheTone, theme);
        }
      }
      const coloredLeft = [ctxParts.join(' '), cacheColored].filter(Boolean).join('  ');
      if (coloredLeft.replace(/\x1b\[[\d;]+m/g, '') === left) left = coloredLeft;
      if (baseTone) left = paintBase(left, baseTone, theme);
    }
    if (right) {
      if (prefs.quota === 'dot') right = right.replace('●', tint('●', quotaTone(p, show, prefs.thresholds), theme));
      else if (prefs.quota === 'text') right = right.replace(/\b(\d+)%/g, (text, percent) => { const tone = quotaToneFor(Number(percent), prefs.thresholds); return tone === 'neutral' ? text : tint(text, tone, theme); });
      if (baseTone) right = paintBase(right, baseTone, theme);
    }
  }
  return left + padding + right;
}

const META_BLOCKS = new Set(['shortcuts', 'model', 'effort']);
const CACHE_BLOCKS = new Set(['cacheLabel', 'cache', 'cacheCompact']);
const QUOTA_BLOCKS = new Set(['quotaGroup', 'quota5hIcon', 'quota5h', 'reset5h', 'quotaWeeklyIcon', 'quotaWeekly', 'resetWeekly']);

function selectedQuotaBuckets(quota, model) {
  const selected = currentGroup(model, quota);
  const result = { selected, b5h: null, bWeekly: null };
  if (!selected) return result;
  for (const [id, bucket] of Object.entries(quota && typeof quota === 'object' ? quota : {})) {
    if (!bucket || typeof bucket !== 'object' || bucket.disabled === true) continue;
    const meta = knownBuckets[id];
    if (!meta || meta[0] !== selected) continue;
    if (meta[1] === '5h' && !result.b5h) result.b5h = bucket;
    if (meta[1] === 'weekly' && !result.bWeekly) result.bWeekly = bucket;
  }
  return result;
}

function layoutShowFlags(layout) {
  const flags = {};
  for (const key of SHOW_KEYS) flags[key] = false;
  for (const row of layout) {
    for (const id of [...row.left, ...row.right]) {
      if (Object.hasOwn(flags, id)) flags[id] = true;
    }
  }
  return flags;
}

export function renderLayoutRows(payload = {}, { now = Date.now(), color = false, lastResponseAtMs = null, sessionCacheReadTokens = null, settings = DEFAULT_SETTINGS, theme = 'light' } = {}) {
  const prefs = normalizeSettings(settings);
  const layout = effectiveLayout(prefs) || LAYOUT_PRESETS.standard;
  const p = payload && typeof payload === 'object' ? payload : {};
  const width = Math.max(1, Math.floor(number(p.terminal_width) || 80) - 2);
  const context = p.context_window || {};
  const percentage = number(context.used_percentage);
  const size = number(context.context_window_size);
  const pct = percentage === null ? '--' : `${percentage.toFixed(1)}%`;
  const capRaw = size > 0 ? formatTokens(size) : '--';
  const capStr = `(${capRaw})`;
  const usage = context.current_usage;
  let cacheHit = null;
  if (usage) {
    const input = number(usage.input_tokens);
    const cached = number(usage.cache_read_input_tokens);
    cacheHit = input !== null && cached !== null && input + cached > 0
      ? `${(cached / (input + cached) * 100).toFixed(1)}%` : '--';
  }
  const dbCacheRead = number(sessionCacheReadTokens);
  const turnCacheRead = number(usage?.cache_read_input_tokens);
  const cacheReadVal = dbCacheRead !== null && turnCacheRead !== null
    ? Math.max(dbCacheRead, turnCacheRead)
    : dbCacheRead ?? turnCacheRead;
  const totalIn = number(context.total_input_tokens);
  const totalOut = number(context.total_output_tokens);
  const { selected, b5h, bWeekly } = selectedQuotaBuckets(p.quota, p.model);
  const allLayoutIds = layout.flatMap(r => [...r.left, ...r.right]);
  const wantsWindow = allLayoutIds.some(id => id === 'contextCompact' || id === 'capacity');
  const wantsQuota = allLayoutIds.some(id => QUOTA_BLOCKS.has(id));
  const hasQuotaPayload = Boolean(p.quota && typeof p.quota === 'object' && Object.keys(p.quota).length > 0);
  if (
    p.agent_state === 'authenticating' ||
    (wantsWindow && !size) ||
    (wantsQuota && selected && !hasQuotaPayload)
  ) {
    return [];
  }
  const effortText = label(p.model?.effort);
  const useColor = color && prefs.textColor !== 'plain';
  const baseTone = prefs.textColor === 'fixed' ? 'body' : prefs.textColor === 'muted' ? 'muted' : null;
  const age = number(lastResponseAtMs) !== null ? now - lastResponseAtMs : null;
  const cacheTone = cacheToneFor(age, prefs.thresholds);
  const ctxTone = contextToneFor(percentage, prefs.thresholds);
  const qShow = layoutShowFlags(layout);
  const qDotTone = quotaTone(p, qShow, prefs.thresholds);

  const bucketPct = bucket => {
    const fraction = number(bucket?.remaining_fraction);
    if (fraction !== null) return { text: `${Math.round(fraction * 100)}%`, num: Math.round(fraction * 100) };
    const amount = number(bucket?.remaining_amount);
    if (amount !== null) return { text: `${formatTokens(amount)} units`, num: null };
    return { text: '--', num: null };
  };

  const renderBlock = (id, prevId, opts) => {
    switch (id) {
      case 'shortcuts': {
        if (!opts.withShortcuts) return null;
        const text = ['working', 'tool_use'].includes(p.agent_state) ? 'esc to cancel' : '? for shortcuts';
        return { id, plain: text, colored: text };
      }
      case 'model': {
        const text = cleanModelName(p);
        return { id, plain: text, colored: text };
      }
      case 'effort': {
        if (!effortText) return null;
        const text = prevId === 'model' ? `· ${effortText}` : effortText;
        return { id, plain: text, colored: text };
      }
      case 'tokensIn': {
        if (!totalIn) return null;
        const text = `↑${formatCompactTokens(totalIn)}`;
        return { id, plain: text, colored: text };
      }
      case 'tokensOut': {
        if (!totalOut) return null;
        const text = `↓${formatCompactTokens(totalOut)}`;
        return { id, plain: text, colored: text };
      }
      case 'cacheRead': {
        if (cacheReadVal === null) return null;
        if (cacheReadVal === 0 && !totalIn && !totalOut) return null;
        const text = `R${formatCompactTokens(cacheReadVal)}`;
        return { id, plain: text, colored: text };
      }
      case 'contextLabel': {
        return { id, plain: 'Ctx', colored: 'Ctx' };
      }
      case 'context': {
        const colored = useColor && prefs.context === 'text' && ctxTone !== 'neutral' ? tint(pct, ctxTone, theme) : pct;
        return { id, plain: pct, colored };
      }
      case 'capacity': {
        return { id, plain: capStr, colored: capStr };
      }
      case 'contextCompact': {
        if (!size) return null;
        const plain = `${pct}/${capRaw}`;
        const pctColored = useColor && prefs.context === 'text' && ctxTone !== 'neutral' ? tint(pct, ctxTone, theme) : pct;
        return { id, plain, colored: `${pctColored}/${capRaw}` };
      }
      case 'cacheLabel': {
        if (cacheHit === null) return null;
        const colored = useColor && prefs.cache === 'text' && cacheTone !== 'neutral' ? tint('Cache', cacheTone, theme) : 'Cache';
        return { id, plain: 'Cache', colored };
      }
      case 'cache': {
        if (cacheHit === null) return null;
        const colored = useColor && prefs.cache === 'text' && cacheTone !== 'neutral' ? tint(cacheHit, cacheTone, theme) : cacheHit;
        return { id, plain: cacheHit, colored };
      }
      case 'cacheCompact': {
        if (cacheHit === null || cacheHit === '--') return null;
        const plain = `CH${cacheHit}`;
        const colored = useColor && prefs.cache === 'text' && cacheTone !== 'neutral' ? tint(plain, cacheTone, theme) : plain;
        return { id, plain, colored };
      }
      case 'quotaGroup': {
        if (!opts.withQuotaGroup || !selected) return null;
        return { id, plain: selected, colored: selected };
      }
      case 'quota5hIcon': {
        if (!b5h) return null;
        const mark = QUOTA_MARKS[prefs.quotaMark][0];
        return { id, plain: mark, colored: mark };
      }
      case 'quota5h': {
        if (!b5h) return null;
        const { text, num } = bucketPct(b5h);
        const tone = quotaToneFor(num, prefs.thresholds);
        const colored = useColor && prefs.quota === 'text' && tone !== 'neutral' ? tint(text, tone, theme) : text;
        return { id, plain: text, colored };
      }
      case 'reset5h': {
        if (!opts.withCountdown || !b5h) return null;
        const text = resetText(b5h, now).trim();
        return text ? { id, plain: text, colored: text, attach: prevId === 'quota5h' } : null;
      }
      case 'quotaWeeklyIcon': {
        if (!bWeekly) return null;
        const mark = QUOTA_MARKS[prefs.quotaMark][1];
        return { id, plain: mark, colored: mark };
      }
      case 'quotaWeekly': {
        if (!bWeekly) return null;
        const { text, num } = bucketPct(bWeekly);
        const tone = quotaToneFor(num, prefs.thresholds);
        const colored = useColor && prefs.quota === 'text' && tone !== 'neutral' ? tint(text, tone, theme) : text;
        return { id, plain: text, colored };
      }
      case 'resetWeekly': {
        if (!opts.withCountdown || !bWeekly) return null;
        const text = resetText(bWeekly, now).trim();
        return text ? { id, plain: text, colored: text, attach: prevId === 'quotaWeekly' } : null;
      }
      default:
        return null;
    }
  };

  const buildSide = (ids, opts) => {
    const items = [];
    let prevRenderedId = null;
    for (const id of ids) {
      const rendered = renderBlock(id, prevRenderedId, opts);
      if (rendered) {
        items.push(rendered);
        prevRenderedId = id;
      }
    }
    if (prefs.cache === 'dot') {
      let lastCacheIdx = -1;
      for (let i = 0; i < items.length; i++) if (CACHE_BLOCKS.has(items[i].id)) lastCacheIdx = i;
      if (lastCacheIdx >= 0) {
        items.splice(lastCacheIdx + 1, 0, {
          id: '__cacheDot',
          plain: '●',
          colored: useColor ? tint('●', cacheTone, theme) : '●',
        });
      }
    }
    if (prefs.quota === 'dot') {
      const firstQuotaIdx = items.findIndex(it => QUOTA_BLOCKS.has(it.id));
      if (firstQuotaIdx >= 0) {
        items.splice(firstQuotaIdx, 0, {
          id: '__quotaDot',
          plain: '●',
          colored: useColor ? tint('●', qDotTone, theme) : '●',
        });
      }
    }
    const join = key => items.map((it, i) => (i && !it.attach ? ' ' : '') + it[key]).join('');
    const plain = join('plain');
    const colored = join('colored');
    return { plain, colored };
  };

  const lines = [];
  for (let rowIdx = 0; rowIdx < layout.length; rowIdx++) {
    const row = layout[rowIdx];
    const allIds = [...row.left, ...row.right];
    const isPureMetaRow = layout.length > 1 && allIds.length > 0 && allIds.every(id => META_BLOCKS.has(id));
    let opts = { withCountdown: width >= 70, withShortcuts: true, withQuotaGroup: true };
    let left = buildSide(row.left, opts);
    let right = buildSide(row.right, opts);
    const fits = () => displayWidth(left.plain) + (left.plain && right.plain ? 2 : 0) + displayWidth(right.plain) <= width;

    if (!fits()) { opts = { ...opts, withCountdown: false }; left = buildSide(row.left, opts); right = buildSide(row.right, opts); }
    if (!fits()) { opts = { ...opts, withShortcuts: false }; left = buildSide(row.left, opts); right = buildSide(row.right, opts); }
    if (!fits()) { opts = { ...opts, withQuotaGroup: false }; left = buildSide(row.left, opts); right = buildSide(row.right, opts); }

    let leftText = useColor ? left.colored : left.plain;
    let rightText = useColor ? right.colored : right.plain;
    let leftW = displayWidth(left.plain);
    let rightW = displayWidth(right.plain);

    if (!fits()) {
      if (right.plain) {
        const clippedLeft = clipText(left.plain, Math.max(0, width - rightW - 1));
        leftW = displayWidth(clippedLeft);
        leftText = clippedLeft;
        if (leftW + (leftW ? 1 : 0) + rightW > width) {
          const budget = Math.max(1, width - leftW - (leftW ? 1 : 0));
          rightText = clipText(right.plain, budget);
          rightW = displayWidth(rightText);
        }
      } else {
        leftText = clipText(left.plain, width);
        leftW = displayWidth(leftText);
      }
    }

    const padding = rightW > 0 ? ' '.repeat(Math.max(0, width - leftW - rightW)) : '';
    if (useColor) {
      if (isPureMetaRow) {
        lines.push(tint(left.plain + padding + right.plain, 'muted', theme));
        continue;
      }
      if (baseTone) {
        if (leftText) leftText = paintBase(leftText, baseTone, theme);
        if (rightText) rightText = paintBase(rightText, baseTone, theme);
      }
    }
    const line = leftText + padding + rightText;
    if (line || lines.length === 0) lines.push(line);
  }
  return lines;
}

export function renderOutput(payload = {}, { now = Date.now(), color = false, lastResponseAtMs = null, sessionCacheReadTokens = null, settings = DEFAULT_SETTINGS, theme = 'light' } = {}) {
  const prefs = normalizeSettings(settings);
  if (prefs.layout || prefs.mode === 'pi') {
    const rows = renderLayoutRows(payload, { now, color, lastResponseAtMs, sessionCacheReadTokens, settings: prefs, theme });
    return rows.length ? rows.join('\n') + '\n' : '';
  }
  const modelLine = renderModelLine(payload, color, theme, prefs.textColor);
  const statusLine = renderStatusline(payload, { now, color, lastResponseAtMs, settings: prefs, theme });
  return statusLine ? `${modelLine}\n${statusLine}\n` : `${modelLine}\n`;
}

export async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const settings = readSettings();
  try {
    const payload = JSON.parse(input);
    const color = !('NO_COLOR' in process.env) && !process.argv.includes('--plain') && settings.textColor !== 'plain';
    const theme = color ? readTheme() : 'light';
    const layout = effectiveLayout(settings);
    const allBlocks = layout ? new Set(layout.flatMap(r => [...r.left, ...r.right])) : null;
    const hasCacheBlock = allBlocks
      ? (allBlocks.has('cache') || allBlocks.has('cacheLabel') || allBlocks.has('cacheCompact'))
      : (settings.show.cache || settings.show.cacheLabel);
    const needLastResponseAt = hasCacheBlock && color && settings.cache !== 'off';
    const needCacheRead = Boolean(allBlocks && allBlocks.has('cacheRead'));
    const { lastResponseAtMs, sessionCacheReadTokens } = await readConversationStats(payload, homedir(), { needLastResponseAt, needCacheRead });
    process.stdout.write(renderOutput(payload, { color, lastResponseAtMs, sessionCacheReadTokens, settings, theme }));
  } catch {
    // A missing or malformed update should not disable the CLI's statusline.
    const fallback = fallbackStatusline(settings);
    process.stdout.write(fallback ? `${fallback}\n` : '\n');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
