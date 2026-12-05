// Generated from cli/render.mjs by `npm run sync-docs`. Do not edit.
(() => {
// Pure rendering: no Node APIs. docs/render.js is built from this file for the web configurator.
const MODES = Object.freeze({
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

const SHOW_KEYS = Object.freeze(Object.keys(MODES.standard));
const BLOCK_KEYS = Object.freeze([
  'shortcuts',
  'model',
  'effort',
  'tokensIn',
  'tokensOut',
  'cacheRead',
  'ttft',
  'duration',
  'tps',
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

const LAYOUT_PRESETS = Object.freeze({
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

const TEXT_COLOR_MODES = Object.freeze(['inherit', 'fixed', 'muted', 'faint', 'plain']);
// Pi's own footer is light gray throughout, so pi mode defaults to the faint body color.
function defaultTextColor(mode) { return mode === 'pi' ? 'faint' : 'inherit'; }
// Markers in front of the 5h and weekly quota: [5h, weekly].
const QUOTA_MARKS = Object.freeze({ symbol: ['◷', '▦'], emoji: ['🕔', '📅'], zh: ['伍', '周'], en: ['5h', 'wk'] });
// Countdown look: "(4h13m)", "(4h 13m)", "(4时13分)" or "(4时 13分)".
// Terminal palette: follow AGY / the OS ('auto'), or force one.
const THEME_SETTINGS = Object.freeze(['auto', 'light', 'dark']);
// Whether the TTFT block keeps its "TTFT" / "Total" words: "TTFT 1.2s" or "1.2s".
const TTFT_LABELS = Object.freeze(['on', 'off']);
// Whether a space separates the quota mark from its number: ◷96% vs ◷ 96%.
const QUOTA_MARK_SPACES = Object.freeze(['off', 'on']);
const COUNTDOWN_STYLES = Object.freeze(['tight', 'spaced', 'zhTight', 'zhSpaced']);
const ZH_UNITS = { d: '天', h: '时', m: '分' };

function formatCountdown(text, style = DEFAULT_SETTINGS.countdownStyle) {
  let out = text;
  if (style === 'zhTight' || style === 'zhSpaced') {
    out = out.replace(/(\d)([dhm])/g, (_, n, u) => n + ZH_UNITS[u]).replace('due', '到期');
  }
  return style === 'tight' || style === 'zhTight' ? out.replace(' ', '') : out;
}

// Cache thresholds are minutes since the last response; context thresholds are used %;
// quota thresholds are remaining % (yellow at <= quotaAmber, red at <= quotaRed).
const DEFAULT_THRESHOLDS = Object.freeze({ cacheAmber: 3, cacheRed: 4, contextAmber: 75, contextRed: 90, quotaAmber: 25, quotaRed: 10 });
const THRESHOLD_LIMITS = Object.freeze({
  cacheAmber: [1, 999], cacheRed: [1, 999], contextAmber: [1, 100], contextRed: [1, 100], quotaAmber: [0, 100], quotaRed: [0, 100],
});
const THRESHOLD_KEYS = Object.freeze(Object.keys(DEFAULT_THRESHOLDS));

const DEFAULT_SETTINGS = Object.freeze({
  mode: 'standard',
  textColor: 'inherit',
  quotaMark: 'symbol',
  countdownStyle: 'tight',
  theme: 'auto',
  ttftLabel: 'on',
  quotaMarkSpace: 'off',
  context: 'text',
  cache: 'dot',
  quota: 'dot',
  thresholds: DEFAULT_THRESHOLDS,
  show: MODES.standard,
});

function validThreshold(key, value) {
  const [min, max] = THRESHOLD_LIMITS[key] || [];
  return Number.isInteger(value) && value >= min && value <= max;
}

function normalizeThresholds(value) {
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

const PALETTES = Object.freeze({
  light: Object.freeze({ body: [22, 22, 22], muted: [91, 107, 115], faint: [135, 144, 149], neutral: [138, 144, 151], amber: [152, 97, 0], red: [208, 42, 48] }),
  dark: Object.freeze({ body: [241, 243, 245], muted: [185, 195, 208], faint: [150, 158, 168], neutral: [185, 195, 208], amber: [255, 209, 102], red: [255, 133, 133] }),
});

function normalizeLayout(value) {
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

function parseLayoutSpec(spec) {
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

function formatLayoutSpec(layout) {
  if (!Array.isArray(layout) || !layout.length) return '';
  return layout.map(r => `${r.left.join(',')}|${r.right.join(',')}`).join(';');
}

// Every mode renders through a layout: an explicit one, or a preset filtered by
// the `show` flags. Standard and compact share the full standard layout and differ
// only in their default flags, so `show` can also turn a block back on in compact.
function effectiveLayout(settings) {
  const prefs = normalizeSettings(settings);
  if (prefs.layout) return prefs.layout;
  const keep = id => prefs.show[id] !== false;
  const base = prefs.mode === 'pi' ? LAYOUT_PRESETS.pi : LAYOUT_PRESETS.standard;
  return base.map(r => ({ left: r.left.filter(keep), right: r.right.filter(keep) }));
}

function normalizeSettings(value) {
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
    textColor: TEXT_COLOR_MODES.includes(value?.textColor) ? value.textColor : defaultTextColor(mode),
    quotaMark: Object.hasOwn(QUOTA_MARKS, value?.quotaMark ?? '') ? value.quotaMark : DEFAULT_SETTINGS.quotaMark,
    countdownStyle: COUNTDOWN_STYLES.includes(value?.countdownStyle) ? value.countdownStyle : DEFAULT_SETTINGS.countdownStyle,
    theme: THEME_SETTINGS.includes(value?.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    ttftLabel: TTFT_LABELS.includes(value?.ttftLabel) ? value.ttftLabel : DEFAULT_SETTINGS.ttftLabel,
    quotaMarkSpace: QUOTA_MARK_SPACES.includes(value?.quotaMarkSpace) ? value.quotaMarkSpace : DEFAULT_SETTINGS.quotaMarkSpace,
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

function displayWidth(text) {
  let w = 0;
  for (const ch of text) w += charWidth(ch);
  return w;
}

function cleanModelName(payload) {
  return label(payload?.model?.display_name || payload?.model?.id || '--').replace(/\s*\((?:low|medium|high|xhigh|max)\)$/i, '');
}

function shortModelName(payload) {
  const full = cleanModelName(payload);
  const stripped = full.replace(/^(?:Gemini\s+\d+(?:\.\d+)?|Gemini|Claude|OpenAI|GPT)\s+/i, '').trim();
  return stripped || full;
}

// Row helpers kept for callers that want one part of the default two-row output.
const MODEL_ROW = Object.freeze([Object.freeze({ left: Object.freeze(['shortcuts']), right: Object.freeze(['model', 'effort']) })]);

function renderModelLine(payload, color = false, theme = 'light', textColor = DEFAULT_SETTINGS.textColor) {
  return renderLayoutRows(payload, { color, theme, settings: { textColor }, layout: MODEL_ROW })[0] ?? '';
}

function renderStatusline(payload = {}, { now = Date.now(), color = false, lastResponseAtMs = null, settings = DEFAULT_SETTINGS, theme = 'light' } = {}) {
  const rows = effectiveLayout(settings).filter(r => ![...r.left, ...r.right].every(id => META_BLOCKS.has(id)));
  if (!rows.length) return '';
  return renderLayoutRows(payload, { now, color, lastResponseAtMs, settings, theme, layout: rows }).join('\n');
}

function formatTokens(value) {
  const n = number(value);
  if (n === null) return '--';
  if (n < 1000) return String(Math.round(n));
  return n < 999950 ? `${(n / 1000).toFixed(1)}K` : `${(n / 1000000).toFixed(1)}M`;
}

function formatCompactTokens(value) {
  const n = number(value);
  if (n === null) return '--';
  if (n < 1000) return String(Math.round(n));
  if (n < 10000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 999500) return `${Math.round(n / 1000)}k`;
  return `${(n / 1000000).toFixed(1)}M`;
}

// 0.8s / 12s / 1m05s
function formatSeconds(value) {
  const s = number(value);
  if (s === null) return '--';
  if (s < 10) return `${s.toFixed(1)}s`;
  if (s < 59.5) return `${Math.round(s)}s`;
  const total = Math.round(s);
  return `${Math.floor(total / 60)}m${String(total % 60).padStart(2, '0')}s`;
}

function resetText(bucket, now) {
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


// Optional pieces a row gives up when it runs out of room, least important first.
const FIT_DROP_ORDER = Object.freeze([
  'withShortcuts', 'withQuotaGroup', 'withCountdown', 'withCapacity',
  'withCacheRead', 'withSpeed', 'withTokens', 'withCache',
  'withQuotaIcon', 'withQuotaDot', 'withQuotaValue', 'withEffort',
]);
const FULL_OPTS = Object.freeze(Object.fromEntries(FIT_DROP_ORDER.map(key => [key, true])));

// Everything one refresh needs, computed once. Returns null when the statusline
// should stay empty (signing in, or the payload is missing data the layout needs).
function prepareFrame(payload = {}, { now = Date.now(), lastResponseAtMs = null, sessionCacheReadTokens = null, lastRequest = null, settings = DEFAULT_SETTINGS, layout = null } = {}) {
  const prefs = normalizeSettings(settings);
  const rows = layout || effectiveLayout(prefs);
  const p = payload && typeof payload === 'object' ? payload : {};
  const context = p.context_window || {};
  const percentage = number(context.used_percentage);
  const size = number(context.context_window_size);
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
  const { selected, b5h, bWeekly } = selectedQuotaBuckets(p.quota, p.model);
  const allIds = rows.flatMap(r => [...r.left, ...r.right]);
  const wantsWindow = allIds.some(id => id === 'contextCompact' || id === 'capacity');
  const wantsQuota = allIds.some(id => QUOTA_BLOCKS.has(id));
  const hasQuotaPayload = Boolean(p.quota && typeof p.quota === 'object' && Object.keys(p.quota).length > 0);
  if (p.agent_state === 'authenticating' || (wantsWindow && !size) || (wantsQuota && selected && !hasQuotaPayload)) return null;
  const age = number(lastResponseAtMs) !== null ? now - lastResponseAtMs : null;
  const ctxTone = contextToneFor(percentage, prefs.thresholds);
  return {
    p, prefs, layout: rows, now, selected, b5h, bWeekly,
    // Leave the last column free so the line never triggers the terminal's auto-wrap.
    width: Math.max(1, Math.floor(number(p.terminal_width) || 80) - 1),
    pct: percentage === null ? '--' : `${percentage.toFixed(1)}%`,
    size,
    capRaw: size > 0 ? formatTokens(size) : '--',
    cacheHit,
    cacheReadVal: dbCacheRead !== null && turnCacheRead !== null ? Math.max(dbCacheRead, turnCacheRead) : dbCacheRead ?? turnCacheRead,
    totalIn: number(context.total_input_tokens),
    totalOut: number(context.total_output_tokens),
    effortText: label(p.model?.effort),
    // Latest finished model request: time to first token, whole request time (s) and output speed.
    ttft: number(lastRequest?.ttft),
    duration: number(lastRequest?.duration),
    tps: number(lastRequest?.tps),
    cacheTone: cacheToneFor(age, prefs.thresholds),
    ctxAlert: prefs.context === 'text' && ctxTone !== 'neutral' ? ctxTone : null,
    qDotTone: quotaTone(p, layoutShowFlags(rows), prefs.thresholds),
  };
}

// A rendered block: text pieces with an optional alert tone each. `attach` glues
// it to the block before it with no space, e.g. "1.5%(1.0M)" or "96%(2h26m)".
const piece = (id, text, tone = null, attach = false) => ({ id, parts: [{ text, tone }], attach });
const itemText = item => item.parts.map(part => part.text).join('');
function joinItems(items, partText = part => part.text) {
  return items.map((it, i) => (i && !it.attach ? ' ' : '') + it.parts.map(partText).join('')).join('');
}
const itemsWidth = items => displayWidth(joinItems(items));

function renderAtom(f, id, prevId, opts) {
  const { p, prefs } = f;
  const cacheText = prefs.cache === 'text' && f.cacheTone !== 'neutral' ? f.cacheTone : null;
  const quotaValue = bucket => {
    const fraction = number(bucket?.remaining_fraction);
    if (fraction !== null) {
      const percent = Math.round(fraction * 100);
      const tone = quotaToneFor(percent, prefs.thresholds);
      return { text: `${percent}%`, tone: prefs.quota === 'text' && tone !== 'neutral' ? tone : null };
    }
    const amount = number(bucket?.remaining_amount);
    return { text: amount !== null ? `${formatTokens(amount)} units` : '--', tone: null };
  };
  const countdown = bucket => formatCountdown(resetText(bucket, f.now).trim(), prefs.countdownStyle);
  const timingText = (word, seconds) => prefs.ttftLabel === 'off' ? formatSeconds(seconds) : `${word} ${formatSeconds(seconds)}`;
  switch (id) {
    case 'shortcuts':
      if (!opts.withShortcuts) return null;
      return piece(id, ['working', 'tool_use'].includes(p.agent_state) ? 'esc to cancel' : '? for shortcuts');
    case 'model':
      return piece(id, cleanModelName(p));
    case 'effort':
      if (!opts.withEffort || !f.effortText) return null;
      return piece(id, prevId === 'model' ? `• ${f.effortText}` : f.effortText);
    case 'tokensIn':
      if (!opts.withTokens || !f.totalIn) return null;
      return piece(id, `↑${formatCompactTokens(f.totalIn)}`);
    case 'tokensOut':
      if (!opts.withTokens || !f.totalOut) return null;
      return piece(id, `↓${formatCompactTokens(f.totalOut)}`);
    case 'cacheRead':
      if (!opts.withCacheRead || f.cacheReadVal === null) return null;
      if (f.cacheReadVal === 0 && !f.totalIn && !f.totalOut) return null;
      return piece(id, `R${formatCompactTokens(f.cacheReadVal)}`);
    case 'ttft':
      if (!opts.withSpeed || f.ttft === null) return null;
      return piece(id, timingText('TTFT', f.ttft));
    case 'duration':
      if (!opts.withSpeed || f.duration === null) return null;
      // Right after TTFT it reads "TTFT 1.2s-10s".
      return prevId === 'ttft'
        ? piece(id, `-${formatSeconds(f.duration)}`, null, true)
        : piece(id, timingText('Total', f.duration));
    case 'tps':
      if (!opts.withSpeed || f.tps === null) return null;
      return piece(id, `${f.tps < 10 ? f.tps.toFixed(1) : Math.round(f.tps)} tok/s`);
    case 'contextLabel':
      return piece(id, 'Ctx');
    case 'context':
      return piece(id, f.pct, f.ctxAlert);
    case 'capacity':
      if (!opts.withCapacity) return null;
      return piece(id, `(${f.capRaw})`, null, prevId === 'context');
    case 'contextCompact': {
      if (!f.size) return null;
      const item = piece(id, f.pct, f.ctxAlert);
      if (opts.withCapacity) item.parts.push({ text: `/${f.capRaw}`, tone: null });
      return item;
    }
    case 'cacheLabel':
      if (!opts.withCache || f.cacheHit === null) return null;
      return piece(id, 'Cache', cacheText);
    case 'cache':
      if (!opts.withCache || f.cacheHit === null) return null;
      return piece(id, f.cacheHit, cacheText);
    case 'cacheCompact':
      if (!opts.withCache || f.cacheHit === null || f.cacheHit === '--') return null;
      return piece(id, `CH${f.cacheHit}`, cacheText);
    case 'quotaGroup':
      if (!opts.withQuotaGroup || !f.selected) return null;
      return piece(id, f.selected);
    case 'quota5hIcon':
      if (!opts.withQuotaIcon || !f.b5h) return null;
      return piece(id, QUOTA_MARKS[prefs.quotaMark][0]);
    case 'quota5h': {
      if (!opts.withQuotaValue || !f.b5h) return null;
      const { text, tone } = quotaValue(f.b5h);
      return piece(id, text, tone, prevId === 'quota5hIcon' && prefs.quotaMarkSpace !== 'on');
    }
    case 'reset5h': {
      if (!opts.withCountdown || !f.b5h) return null;
      const text = countdown(f.b5h);
      return text ? piece(id, text, null, prevId === 'quota5h') : null;
    }
    case 'quotaWeeklyIcon':
      if (!opts.withQuotaIcon || !f.bWeekly) return null;
      return piece(id, QUOTA_MARKS[prefs.quotaMark][1]);
    case 'quotaWeekly': {
      if (!opts.withQuotaValue || !f.bWeekly) return null;
      const { text, tone } = quotaValue(f.bWeekly);
      return piece(id, text, tone, prevId === 'quotaWeeklyIcon' && prefs.quotaMarkSpace !== 'on');
    }
    case 'resetWeekly': {
      if (!opts.withCountdown || !f.bWeekly) return null;
      const text = countdown(f.bWeekly);
      return text ? piece(id, text, null, prevId === 'quotaWeekly') : null;
    }
    default:
      return null;
  }
}

// One side of a row, alert dots included. Dots always carry their tone.
function sideItems(f, ids, opts = FULL_OPTS) {
  const items = [];
  let prevId = null;
  for (const id of ids) {
    const rendered = renderAtom(f, id, prevId, opts);
    if (rendered) {
      items.push(rendered);
      prevId = id;
    }
  }
  if (f.prefs.cache === 'dot') {
    const lastCache = items.findLastIndex(it => CACHE_BLOCKS.has(it.id));
    if (lastCache >= 0) items.splice(lastCache + 1, 0, piece('__cacheDot', '●', f.cacheTone));
  }
  if (opts.withQuotaDot && f.prefs.quota === 'dot') {
    const firstQuota = items.findIndex(it => QUOTA_BLOCKS.has(it.id));
    if (firstQuota >= 0) items.splice(firstQuota, 0, piece('__quotaDot', '●', f.qDotTone));
  }
  return items;
}

// Cut items to `budget` columns; same result as clipping their joined text.
function clipItems(items, budget) {
  const out = [];
  let used = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const sep = i && !it.attach ? 1 : 0;
    if (used + sep > budget) break;
    used += sep;
    const parts = [];
    let whole = true;
    for (const part of it.parts) {
      let text = '';
      for (const ch of part.text) {
        const w = charWidth(ch);
        if (used + w > budget) { whole = false; break; }
        text += ch;
        used += w;
      }
      if (text) parts.push({ ...part, text });
      if (!whole) break;
    }
    out.push({ ...it, parts });
    if (!whole) break;
  }
  return out;
}

// Fit one layout row into `width` columns: drop optional pieces first, clip last.
function fitRow(f, row, width = f.width) {
  let opts = { ...FULL_OPTS };
  let left = sideItems(f, row.left, opts);
  let right = sideItems(f, row.right, opts);
  let leftWidth = itemsWidth(left);
  let rightWidth = itemsWidth(right);
  const fits = () => leftWidth + (leftWidth && rightWidth ? 2 : 0) + rightWidth <= width;
  for (const drop of FIT_DROP_ORDER) {
    if (fits()) break;
    opts = { ...opts, [drop]: false };
    left = sideItems(f, row.left, opts);
    right = sideItems(f, row.right, opts);
    leftWidth = itemsWidth(left);
    rightWidth = itemsWidth(right);
  }
  if (!fits()) {
    if (rightWidth) {
      left = clipItems(left, Math.max(0, width - rightWidth - 1));
      leftWidth = itemsWidth(left);
      if (leftWidth + (leftWidth ? 1 : 0) + rightWidth > width) {
        right = clipItems(right, Math.max(1, width - leftWidth - (leftWidth ? 1 : 0)));
        rightWidth = itemsWidth(right);
      }
    } else {
      left = clipItems(left, width);
      leftWidth = itemsWidth(left);
    }
  }
  const padding = rightWidth > 0 ? Math.max(0, width - leftWidth - rightWidth) : 0;
  return { left, right, leftWidth, rightWidth, padding };
}

const isMetaRow = row => {
  const ids = [...row.left, ...row.right];
  return ids.length > 0 && ids.every(id => META_BLOCKS.has(id));
};

function renderLayoutRows(payload = {}, { now = Date.now(), color = false, lastResponseAtMs = null, sessionCacheReadTokens = null, lastRequest = null, settings = DEFAULT_SETTINGS, theme = 'light', layout = null } = {}) {
  const f = prepareFrame(payload, { now, lastResponseAtMs, sessionCacheReadTokens, lastRequest, settings, layout });
  if (!f) return [];
  const useColor = color && f.prefs.textColor !== 'plain';
  const baseTone = { fixed: 'body', muted: 'muted', faint: 'faint' }[f.prefs.textColor] ?? null;
  const paint = part => useColor && part.tone ? tint(part.text, part.tone, theme) : part.text;
  const lines = [];
  for (const row of f.layout) {
    const fitted = fitRow(f, row);
    const padding = ' '.repeat(fitted.padding);
    if (useColor && isMetaRow(row)) {
      lines.push(tint(joinItems(fitted.left) + padding + joinItems(fitted.right), f.prefs.textColor === 'faint' ? 'faint' : 'muted', theme));
      continue;
    }
    let leftText = joinItems(fitted.left, paint);
    let rightText = joinItems(fitted.right, paint);
    if (useColor && baseTone) {
      leftText = paintBase(leftText, baseTone, theme);
      rightText = paintBase(rightText, baseTone, theme);
    }
    const line = leftText + padding + rightText;
    if (line || lines.length === 0) lines.push(line);
  }
  return lines;
}


function renderOutput(payload = {}, { now = Date.now(), color = false, lastResponseAtMs = null, sessionCacheReadTokens = null, lastRequest = null, settings = DEFAULT_SETTINGS, theme = 'light' } = {}) {
  const rows = renderLayoutRows(payload, { now, color, lastResponseAtMs, sessionCacheReadTokens, lastRequest, settings, theme });
  return rows.length ? rows.join('\n') + '\n' : '';
}
window.CapsuleRender = Object.freeze({ MODES, SHOW_KEYS, BLOCK_KEYS, LAYOUT_PRESETS, TEXT_COLOR_MODES, defaultTextColor, QUOTA_MARKS, THEME_SETTINGS, TTFT_LABELS, QUOTA_MARK_SPACES, COUNTDOWN_STYLES, formatCountdown, DEFAULT_THRESHOLDS, THRESHOLD_LIMITS, THRESHOLD_KEYS, DEFAULT_SETTINGS, validThreshold, normalizeThresholds, PALETTES, normalizeLayout, parseLayoutSpec, formatLayoutSpec, effectiveLayout, normalizeSettings, displayWidth, cleanModelName, shortModelName, renderModelLine, renderStatusline, formatTokens, formatCompactTokens, formatSeconds, resetText, fallbackStatusline, CACHE_BLOCKS, FIT_DROP_ORDER, FULL_OPTS, prepareFrame, itemText, joinItems, sideItems, fitRow, isMetaRow, renderLayoutRows, renderOutput });
})();
