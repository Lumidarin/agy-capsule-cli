import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COUNTDOWN_STYLES, DEFAULT_SETTINGS, THEME_SETTINGS, TTFT_LABELS, QUOTA_MARK_SPACES, defaultTextColor, DEFAULT_THRESHOLDS, MODES, QUOTA_MARKS, SHOW_KEYS, TEXT_COLOR_MODES, THRESHOLD_KEYS, THRESHOLD_LIMITS,
  normalizeSettings, parseLayoutSpec, validThreshold,
} from './statusline.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ALERT_KEYS = ['context', 'cache', 'quota'];
const MODE_NAMES = Object.keys(MODES);

const SHOW_ALIASES = Object.freeze({
  contextlabel: ['contextLabel'],
  'context-label': ['contextLabel'],
  context_label: ['contextLabel'],
  context: ['context'],
  capacity: ['capacity'],
  cachelabel: ['cacheLabel'],
  'cache-label': ['cacheLabel'],
  cache_label: ['cacheLabel'],
  cache: ['cache'],
  quotagroup: ['quotaGroup'],
  'quota-group': ['quotaGroup'],
  quota_group: ['quotaGroup'],
  quota5hicon: ['quota5hIcon'],
  'quota-5h-icon': ['quota5hIcon'],
  quota_5h_icon: ['quota5hIcon'],
  quota5h: ['quota5h'],
  'quota-5h': ['quota5h'],
  quota_5h: ['quota5h'],
  reset5h: ['reset5h'],
  'reset-5h': ['reset5h'],
  reset_5h: ['reset5h'],
  quotaweeklyicon: ['quotaWeeklyIcon'],
  'quota-weekly-icon': ['quotaWeeklyIcon'],
  quota_weekly_icon: ['quotaWeeklyIcon'],
  quotaweekly: ['quotaWeekly'],
  'quota-weekly': ['quotaWeekly'],
  quota_weekly: ['quotaWeekly'],
  resetweekly: ['resetWeekly'],
  'reset-weekly': ['resetWeekly'],
  reset_weekly: ['resetWeekly'],
  reset: ['reset5h', 'resetWeekly'],
  quota: ['quotaGroup', 'quota5hIcon', 'quota5h', 'reset5h', 'quotaWeeklyIcon', 'quotaWeekly', 'resetWeekly'],
});

// cacheAmber / cache-amber / cache_amber -> cacheAmber
const THRESHOLD_ALIASES = Object.freeze(Object.fromEntries(THRESHOLD_KEYS.flatMap(key => {
  const [head, tail] = key.split(/(?=[A-Z])/);
  return [key.toLowerCase(), `${head}-${tail}`.toLowerCase(), `${head}_${tail}`.toLowerCase()].map(alias => [alias, key]);
})));

const TEXT_COLOR_ALIASES = Object.freeze({
  inherit: 'inherit',
  default: 'inherit',
  body: 'inherit',
  fixed: 'fixed',
  black: 'fixed',
  white: 'fixed',
  bw: 'fixed',
  muted: 'muted',
  faint: 'faint',
  soft: 'faint',
  dim: 'faint',
  gray: 'muted',
  grey: 'muted',
  plain: 'plain',
  mono: 'plain',
  none: 'plain',
});

export const USAGE = [
  'Usage: node settings.mjs <command>',
  '',
  'Commands:',
  '  show                              Show effective settings (read-only)',
  `  mode <${MODE_NAMES.join('|')}>           Switch layout preset (alias: preset)`,
  `  enable <item...>                  Show items (${SHOW_KEYS.join(', ')})`,
  '  disable <item...>                 Hide display items',
  '  set <key> <value> [...]           Set mode, textColor (inherit|fixed|muted|faint|plain),',
  '                                    quotaMark (symbol|emoji|zh|en: ◷ / 🕔 / 伍 / 5h),',
  '                                    quotaMarkSpace (off|on: "◷96%" or "◷ 96%"),',
  '                                    countdownStyle (tight|spaced|zhTight|zhSpaced:',
  '                                    4h13m / 4h 13m / 4时13分 / 4时 13分),',
  '                                    theme (auto|light|dark: follow AGY/OS, or force one),',
  '                                    ttftLabel (on|off: "TTFT 1.2s" or "1.2s"),',
  '                                    alerts (context|cache|quota), show.<item> (on|off),',
  '                                    thresholds cacheAmber|cacheRed (minutes, 1-999),',
  '                                    contextAmber|contextRed (used %, 1-100),',
  '                                    quotaAmber|quotaRed (remaining %, 0-100),',
  '                                    or layout (<left|right[;left|right]>|default)',
  '  layout <spec|default>             Set custom block order & 1/2-row layout',
  '  reset                             Restore default mode, visibility and alerts',
].join('\n');

function resolveShowKeys(name) {
  return SHOW_ALIASES[String(name || '').toLowerCase()] || null;
}

function parseToggle(value) {
  const normalized = String(value || '').toLowerCase();
  if (['on', 'true', '1', 'show'].includes(normalized)) return true;
  if (['off', 'false', '0', 'hide'].includes(normalized)) return false;
  return null;
}

function computeOverrides(mode, show) {
  const base = MODES[mode];
  const overrides = {};
  for (const key of SHOW_KEYS) {
    if (show[key] !== base[key]) overrides[key] = show[key];
  }
  return overrides;
}

function computeDefaultsUsed(raw, effective) {
  const used = [];
  if (raw.mode !== effective.mode && !(raw.mode === undefined && raw.compact === true)) used.push('mode');
  if (Object.hasOwn(raw, 'textColor') && !TEXT_COLOR_MODES.includes(raw.textColor)) used.push('textColor');
  if (Object.hasOwn(raw, 'quotaMark') && !Object.hasOwn(QUOTA_MARKS, raw.quotaMark)) used.push('quotaMark');
  if (Object.hasOwn(raw, 'countdownStyle') && !COUNTDOWN_STYLES.includes(raw.countdownStyle)) used.push('countdownStyle');
  if (Object.hasOwn(raw, 'theme') && !THEME_SETTINGS.includes(raw.theme)) used.push('theme');
  if (Object.hasOwn(raw, 'ttftLabel') && !TTFT_LABELS.includes(raw.ttftLabel)) used.push('ttftLabel');
  if (Object.hasOwn(raw, 'quotaMarkSpace') && !QUOTA_MARK_SPACES.includes(raw.quotaMarkSpace)) used.push('quotaMarkSpace');
  for (const key of ALERT_KEYS) {
    if (raw[key] !== effective[key]) used.push(key);
  }
  if (raw.show !== undefined) {
    if (!raw.show || typeof raw.show !== 'object' || Array.isArray(raw.show)) used.push('show');
    else {
      if (Object.hasOwn(raw.show, 'reset') && typeof raw.show.reset !== 'boolean') used.push('show.reset');
      for (const key of SHOW_KEYS) {
        if (Object.hasOwn(raw.show, key) && typeof raw.show[key] !== 'boolean') used.push(`show.${key}`);
      }
    }
  }
  if (raw.layout !== undefined && raw.layout !== null && !effective.layout) used.push('layout');
  if (raw.thresholds !== undefined) {
    if (!raw.thresholds || typeof raw.thresholds !== 'object' || Array.isArray(raw.thresholds)) used.push('thresholds');
    else {
      for (const key of THRESHOLD_KEYS) {
        if (Object.hasOwn(raw.thresholds, key) && !validThreshold(key, raw.thresholds[key])) used.push(`thresholds.${key}`);
      }
    }
  }
  return used;
}

function persistSettings(raw, mode, textColor, alerts, show, layout, thresholds, quotaMark, countdownStyle, theme, ttftLabel, quotaMarkSpace) {
  const next = { ...raw, mode, ...alerts };
  for (const legacy of ['compact', 'contextLabel', 'cacheLabel', 'quota5hLabel', 'quotaWeeklyLabel']) {
    delete next[legacy];
  }
  if (textColor !== defaultTextColor(mode)) next.textColor = textColor;
  else delete next.textColor;
  if (quotaMark !== DEFAULT_SETTINGS.quotaMark) next.quotaMark = quotaMark;
  else delete next.quotaMark;
  if (countdownStyle !== DEFAULT_SETTINGS.countdownStyle) next.countdownStyle = countdownStyle;
  else delete next.countdownStyle;
  if (theme !== DEFAULT_SETTINGS.theme) next.theme = theme;
  else delete next.theme;
  if (ttftLabel !== DEFAULT_SETTINGS.ttftLabel) next.ttftLabel = ttftLabel;
  else delete next.ttftLabel;
  if (quotaMarkSpace !== DEFAULT_SETTINGS.quotaMarkSpace) next.quotaMarkSpace = quotaMarkSpace;
  else delete next.quotaMarkSpace;
  const overrides = computeOverrides(mode, show);
  if (Object.keys(overrides).length && !layout) next.show = overrides;
  else delete next.show;
  if (layout) next.layout = layout;
  else delete next.layout;
  const changed = Object.fromEntries(THRESHOLD_KEYS.filter(k => thresholds[k] !== DEFAULT_THRESHOLDS[k]).map(k => [k, thresholds[k]]));
  if (Object.keys(changed).length) next.thresholds = changed;
  else delete next.thresholds;
  return next;
}

export function settingsCommand(args = [], directory = here) {
  const [action = 'show', ...rest] = args;
  if (['help', '--help', '-h'].includes(action)) return { usage: USAGE };
  if (!existsSync(join(directory, 'statusline.mjs'))) throw new Error('agy-capsule-cli is not installed here.');
  const path = join(directory, 'settings.json');
  const raw = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) : {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('settings.json must contain a JSON object.');
  const effective = normalizeSettings(raw);

  if (action === 'show' && !rest.length) {
    return {
      settings: effective,
      overrides: computeOverrides(effective.mode, effective.show),
      defaultsUsed: computeDefaultsUsed(raw, effective),
    };
  }

  let mode = effective.mode;
  let textColor = effective.textColor;
  let quotaMark = effective.quotaMark;
  let countdownStyle = effective.countdownStyle;
  let theme = effective.theme;
  let ttftLabel = effective.ttftLabel;
  let quotaMarkSpace = effective.quotaMarkSpace;
  const alerts = { context: effective.context, cache: effective.cache, quota: effective.quota };
  let show = { ...effective.show };
  let layout = effective.layout ? effective.layout.map(r => ({ left: [...r.left], right: [...r.right] })) : null;
  let thresholds = { ...effective.thresholds };

  const parseLayoutArg = value => {
    const lower = String(value || '').toLowerCase();
    if (['none', 'default', 'reset', 'off'].includes(lower)) return null;
    const parsed = parseLayoutSpec(value);
    if (!parsed) throw new Error('layout: expected left,items|right,items (1 or 2 rows separated by ;) or default');
    return parsed;
  };

  if (action === 'reset' && !rest.length) {
    mode = DEFAULT_SETTINGS.mode;
    textColor = DEFAULT_SETTINGS.textColor;
    quotaMark = DEFAULT_SETTINGS.quotaMark;
    countdownStyle = DEFAULT_SETTINGS.countdownStyle;
    theme = DEFAULT_SETTINGS.theme;
    ttftLabel = DEFAULT_SETTINGS.ttftLabel;
    quotaMarkSpace = DEFAULT_SETTINGS.quotaMarkSpace;
    alerts.context = DEFAULT_SETTINGS.context;
    alerts.cache = DEFAULT_SETTINGS.cache;
    alerts.quota = DEFAULT_SETTINGS.quota;
    show = { ...MODES[mode] };
    layout = null;
    thresholds = { ...DEFAULT_THRESHOLDS };
  } else if ((action === 'mode' || action === 'preset') && rest.length === 1) {
    const target = rest[0];
    if (!Object.hasOwn(MODES, target)) throw new Error(`mode: choose ${MODE_NAMES.join(', ')}`);
    if (textColor === defaultTextColor(mode)) textColor = defaultTextColor(target);
    mode = target;
    show = { ...MODES[mode] };
    layout = null;
  } else if (action === 'layout' && rest.length === 1) {
    layout = parseLayoutArg(rest[0]);
  } else if ((action === 'enable' || action === 'disable') && rest.length) {
    const flag = action === 'enable';
    for (const item of rest) {
      const keys = resolveShowKeys(item);
      if (!keys) throw new Error(`Unknown display item: ${item}. Choose ${SHOW_KEYS.join(', ')}`);
      for (const key of keys) show[key] = flag;
    }
  } else if (action === 'set' && rest.length && rest.length % 2 === 0) {
    for (let i = 0; i < rest.length; i += 2) {
      const [key, value] = rest.slice(i, i + 2);
      const lowerKey = key.toLowerCase();
      if (key === 'mode' || key === 'preset') {
        if (!Object.hasOwn(MODES, value)) throw new Error(`mode: choose ${MODE_NAMES.join(', ')}`);
        if (textColor === defaultTextColor(mode)) textColor = defaultTextColor(value);
        mode = value;
        show = { ...MODES[mode] };
        layout = null;
      } else if (lowerKey === 'layout') {
        layout = parseLayoutArg(value);
      } else if (['textcolor', 'text-color', 'text_color'].includes(lowerKey)) {
        const parsed = TEXT_COLOR_ALIASES[String(value || '').toLowerCase()];
        if (!parsed) throw new Error(`textColor: choose ${TEXT_COLOR_MODES.join(', ')}`);
        textColor = parsed;
      } else if (['quotamark', 'quota-mark', 'quota_mark'].includes(lowerKey)) {
        const parsed = {
          symbol: 'symbol', icon: 'symbol',
          emoji: 'emoji',
          zh: 'zh', cn: 'zh',
          en: 'en', letter: 'en',
        }[String(value || '').toLowerCase()];
        if (!parsed) throw new Error(`quotaMark: choose ${Object.keys(QUOTA_MARKS).join(', ')}`);
        quotaMark = parsed;
      } else if (['countdownstyle', 'countdown-style', 'countdown_style', 'countdown'].includes(lowerKey)) {
        const parsed = {
          tight: 'tight', nospace: 'tight', spaced: 'spaced', space: 'spaced',
          zhtight: 'zhTight', zh: 'zhTight', 'zh-tight': 'zhTight', zhspaced: 'zhSpaced', 'zh-spaced': 'zhSpaced',
        }[String(value || '').toLowerCase()];
        if (!parsed) throw new Error(`countdownStyle: choose ${COUNTDOWN_STYLES.join(', ')}`);
        countdownStyle = parsed;
      } else if (lowerKey === 'theme') {
        const parsed = { auto: 'auto', system: 'auto', light: 'light', day: 'light', dark: 'dark', night: 'dark' }[String(value || '').toLowerCase()];
        if (!parsed) throw new Error(`theme: choose ${THEME_SETTINGS.join(', ')}`);
        theme = parsed;
      } else if (['ttftlabel', 'ttft-label', 'ttft_label'].includes(lowerKey)) {
        const parsed = parseToggle(value);
        if (parsed === null) throw new Error(`ttftLabel: choose ${TTFT_LABELS.join(', ')}`);
        ttftLabel = parsed ? 'on' : 'off';
      } else if (['quotamarkspace', 'quota-mark-space', 'quota_mark_space'].includes(lowerKey)) {
        const parsed = parseToggle(value);
        if (parsed === null) throw new Error(`quotaMarkSpace: choose ${QUOTA_MARK_SPACES.join(', ')}`);
        quotaMarkSpace = parsed ? 'on' : 'off';
      } else if (ALERT_KEYS.includes(key)) {
        const allowed = key === 'context' ? ['text', 'off'] : ['text', 'dot', 'off'];
        if (!allowed.includes(value)) throw new Error(`${key}: choose ${allowed.join(', ')}`);
        alerts[key] = value;
      } else if (THRESHOLD_ALIASES[lowerKey]) {
        const target = THRESHOLD_ALIASES[lowerKey];
        const parsed = /^\d+$/.test(String(value)) ? Number(value) : NaN;
        const [min, max] = THRESHOLD_LIMITS[target];
        if (!validThreshold(target, parsed)) throw new Error(`${target}: expected a whole number from ${min} to ${max}`);
        thresholds[target] = parsed;
      } else if (key.startsWith('show.')) {
        const keys = resolveShowKeys(key.slice(5));
        if (!keys) throw new Error(`Unknown setting: ${key}`);
        const parsed = parseToggle(value);
        if (parsed === null) throw new Error(`${key}: choose on, off`);
        for (const target of keys) show[target] = parsed;
      } else {
        throw new Error(`Unknown setting: ${key}`);
      }
    }
  } else {
    throw new Error(USAGE);
  }

  for (const kind of ['cache', 'context']) {
    const amber = thresholds[`${kind}Amber`];
    const red = thresholds[`${kind}Red`];
    if (amber > red) throw new Error(`${kind}Amber (${amber}) must not be greater than ${kind}Red (${red})`);
  }
  // Quota counts remaining %, so red sits at or below yellow.
  if (thresholds.quotaRed > thresholds.quotaAmber) {
    throw new Error(`quotaRed (${thresholds.quotaRed}) must not be greater than quotaAmber (${thresholds.quotaAmber})`);
  }

  const next = persistSettings(raw, mode, textColor, alerts, show, layout, thresholds, quotaMark, countdownStyle, theme, ttftLabel, quotaMarkSpace);
  writeFileSync(path, JSON.stringify(next, null, 2) + '\n', 'utf8');
  const saved = normalizeSettings(JSON.parse(readFileSync(path, 'utf8')));
  return {
    settings: saved,
    overrides: computeOverrides(saved.mode, saved.show),
    saved: true,
  };
}

// Node reports this module by its real path; argv[1] may go through a symlink
// (macOS /var -> /private/var, npm bin links), so compare real paths.
const isEntry = () => { try { return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (process.argv[1] && isEntry()) {
  try {
    const result = settingsCommand(process.argv.slice(2));
    console.log(result.usage ?? JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
