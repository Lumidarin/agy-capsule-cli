import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  renderStatusline, renderOutput, formatCountdown, renderLayoutRows, resetText, renderModelLine, responseCompletedAt, readLastResponseAt,
  DEFAULT_SETTINGS, MODES, LAYOUT_PRESETS, normalizeSettings, readSettings, PALETTES, readTheme, displayWidth, THEME_TTL_MS, sessionCacheRead, lastRequestTiming, formatSeconds,
  shortModelName, formatCompactTokens, parseLayoutSpec, formatLayoutSpec,
} from '../cli/statusline.mjs';
import { configure } from '../cli/install.mjs';
import { buildBrowserRender } from '../scripts/sync-docs.mjs';

const samples = JSON.parse(readFileSync(new URL('./fixtures/cli-statusline-1.5.10.json', import.meta.url), 'utf8'));
const now = Date.parse('2026-11-17T12:30:00Z');
const plain = p => renderStatusline(p, { now });

test('compact mode (and legacy compact: true) hides labels, cache and extra state without moving or recoloring quota', () => {
  const p = { ...samples.cachedResponse, agent_state: 'working', terminal_width: 120 };
  for (const theme of ['light', 'dark']) {
    const opts = { now, theme, color: true };
    const full = renderStatusline(p, opts);
    const compact = renderStatusline(p, { ...opts, settings: { mode: 'compact' } });
    const legacyCompact = renderStatusline(p, { ...opts, settings: { compact: true } });
    assert.equal(compact, legacyCompact);
    const right = full.slice(full.lastIndexOf('\x1b[38;2;', full.indexOf('Gemini')));
    assert.match(compact, /^1\.5%\(1\.0M\) +\x1b/);
    assert.ok(compact.endsWith(right.replace('Gemini ', '')));
    assert.equal(displayWidth(compact.replace(/\x1b\[[\d;]+m/g, '')), 119);
    assert.doesNotMatch(compact, /Ctx|Cache|working/);
  }
});

test('all 12 flat visibility switches operate independently without parent gates', () => {
  const p = { ...samples.cachedResponse, agent_state: 'working', terminal_width: 120 };
  // Row 2 never prints agent_state even while working
  assert.doesNotMatch(renderStatusline(p, { now }), /working/);

  // Hide context % independently: Ctx and (1.0M) can remain or be toggled separately, and context alert never colors cache %
  const noCtxPayload = structuredClone(p);
  noCtxPayload.context_window.used_percentage = 79.6; // intentionally matches cache hit 79.6%
  const noCtxBlock = renderStatusline(noCtxPayload, { now, color: true, settings: { show: { contextLabel: false, context: false, capacity: false } } });
  assert.match(noCtxBlock, /^Cache 79\.6% /);
  assert.doesNotMatch(noCtxBlock, /\x1b\[38;2;152;97;0m79\.6%/);
  assert.doesNotMatch(noCtxBlock, /Ctx|\(1\.0M\)/);

  // Capacity alone works independently even if context is off
  const capOnly = renderStatusline(p, { now, settings: { show: { contextLabel: false, context: false, cacheLabel: false, cache: false } } });
  assert.match(capOnly, /^\(1\.0M\) +● Gemini/);

  // Hide capacity only
  const noCap = renderStatusline(p, { now, settings: { show: { capacity: false } } });
  assert.match(noCap, /^Ctx 1\.5% Cache 79\.6% ●/);
  assert.doesNotMatch(noCap, /\(1\.0M\)/);

  // Hide contextLabel only
  const noCtxLabel = renderStatusline(p, { now, settings: { show: { contextLabel: false } } });
  assert.match(noCtxLabel, /^1\.5%\(1\.0M\) Cache 79\.6% ●/);

  // Hide cacheLabel only
  const noCacheLabel = renderStatusline(p, { now, settings: { show: { cacheLabel: false } } });
  assert.match(noCacheLabel, /^Ctx 1\.5%\(1\.0M\) 79\.6% ● +● Gemini/);
  assert.doesNotMatch(noCacheLabel, /Cache/);

  // Hide cache % and label in standard mode
  const noCache = renderStatusline(p, { now, settings: { show: { cacheLabel: false, cache: false } } });
  assert.match(noCache, /^Ctx 1\.5%\(1\.0M\) +● Gemini/);
  assert.doesNotMatch(noCache, /Cache/);

  // Enable cache % on top of compact mode
  const compactWithCache = renderStatusline(p, { now, settings: { mode: 'compact', show: { cache: true } } });
  assert.match(compactWithCache, /^1\.5%\(1\.0M\) 79\.6% ● +● ◷97%/);

  // Independent 5h & weekly icons
  const noIcons = renderStatusline(p, { now, settings: { show: { quota5hIcon: false, quotaWeeklyIcon: false } } });
  assert.ok(noIcons.endsWith('● Gemini 97%(3h0m) 19%(4d0h)'));
  assert.doesNotMatch(noIcons, /◷|▦/);

  // Independent 5h & weekly reset countdowns + legacy show.reset compatibility
  const noReset5h = renderStatusline(p, { now, settings: { show: { reset5h: false } } });
  assert.ok(noReset5h.endsWith('● Gemini ◷97% ▦19%(4d0h)'));
  const noResetWeekly = renderStatusline(p, { now, settings: { show: { resetWeekly: false } } });
  assert.ok(noResetWeekly.endsWith('● Gemini ◷97%(3h0m) ▦19%'));
  const legacyNoReset = renderStatusline(p, { now, settings: { show: { reset: false } } });
  assert.ok(legacyNoReset.endsWith('● Gemini ◷97% ▦19%'));

  // Independent 5h & weekly quota items + dot tone ignores completely hidden weekly bucket
  const only5h = renderStatusline(p, { now, settings: { show: { quotaWeeklyIcon: false, quotaWeekly: false, resetWeekly: false } } });
  assert.ok(only5h.endsWith('● Gemini ◷97%(3h0m)'));
  assert.doesNotMatch(only5h, /▦|19%/);
  const onlyWeekly = renderStatusline(p, { now, settings: { show: { quota5hIcon: false, quota5h: false, reset5h: false } } });
  assert.ok(onlyWeekly.endsWith('● Gemini ▦19%(4d0h)'));
  assert.doesNotMatch(onlyWeekly, /◷|97%/);

  const hiddenRedWeekly = structuredClone(p);
  hiddenRedWeekly.quota['gemini-weekly'].remaining_fraction = 0.05;
  const hiddenWeeklyColor = renderStatusline(hiddenRedWeekly, {
    now, color: true, settings: { show: { quotaWeeklyIcon: false, quotaWeekly: false, resetWeekly: false } },
  });
  assert.doesNotMatch(hiddenWeeklyColor, /208;42;48/);

  // Hide quotaGroup only
  const noGroup = renderStatusline(p, { now, settings: { show: { quotaGroup: false } } });
  assert.ok(noGroup.endsWith('● ◷97%(3h0m) ▦19%(4d0h)'));

  // Hide all right-side quota items (or legacy show.quota: false): no trailing padding, fits narrow widths
  const noQuota = renderStatusline(p, { now, settings: { show: { quota: false } } });
  assert.equal(noQuota, 'Ctx 1.5%(1.0M) Cache 79.6% ●');
  const noQuotaNarrow = renderStatusline({ ...p, terminal_width: 14 }, { now, settings: { show: { quota: false } } });
  assert.ok(displayWidth(noQuotaNarrow) <= 12);

  // Hide all 12 items -> empty line
  const allOff = Object.fromEntries(Object.keys(MODES.standard).map(k => [k, false]));
  assert.equal(renderStatusline(p, { now, settings: { show: allOff } }), '');
});

test('textColor controls row-2 body color (inherit, fixed, muted, plain) while keeping row-1 muted', () => {
  const p = structuredClone(samples.cachedResponse);
  p.context_window.used_percentage = 92;
  // Row 1 stays muted in inherit/fixed/muted and only drops ANSI in plain
  assert.notEqual(renderModelLine(p, true, 'dark', 'inherit'), renderModelLine(p, true, 'light', 'inherit'));
  assert.equal(renderModelLine(p, true, 'light', 'inherit'), renderModelLine(p, true, 'light', 'fixed'));
  assert.equal(renderModelLine(p, true, 'light', 'inherit'), renderModelLine(p, true, 'light', 'muted'));
  assert.equal(renderModelLine(p, true, 'dark', 'plain'), renderModelLine(p));

  // inherit (default): row 2 body has no base RGB, alerts & neutral dots tint normally
  const inheritOut = renderStatusline(p, { now, color: true, settings: { textColor: 'inherit' } });
  assert.match(inheritOut, /^Ctx \x1b\[38;2;208;42;48m92\.0%\x1b\[0m\(1\.0M\)/);

  // fixed: row 2 body painted in fixed black (light) / white (dark), alerts preserved
  const fixedLight = renderStatusline(p, { now, color: true, theme: 'light', settings: { textColor: 'fixed' } });
  const fixedDark = renderStatusline(p, { now, color: true, theme: 'dark', settings: { textColor: 'fixed' } });
  assert.match(fixedLight, /^\x1b\[38;2;22;22;22mCtx \x1b\[38;2;208;42;48m92\.0%\x1b\[38;2;22;22;22m\(1\.0M\)/);
  assert.match(fixedDark, /^\x1b\[38;2;241;243;245mCtx /);
  assert.equal(fixedLight.replace(/\x1b\[[\d;]+m/g, ''), plain(p));

  // muted: row 2 body painted in muted gray, alerts preserved
  const mutedLight = renderStatusline(p, { now, color: true, theme: 'light', settings: { textColor: 'muted' } });
  assert.match(mutedLight, /^\x1b\[38;2;91;107;115mCtx \x1b\[38;2;208;42;48m92\.0%\x1b\[38;2;91;107;115m\(1\.0M\)/);
  assert.equal(mutedLight.replace(/\x1b\[[\d;]+m/g, ''), plain(p));

  // plain: zero ANSI codes even with red alerts
  const plainOut = renderStatusline(p, { now, color: true, lastResponseAtMs: now - 240000, settings: { textColor: 'plain' } });
  assert.doesNotMatch(plainOut, /\x1b/);
});

test('real 1.5.10 cached response: context, cache hit and only the current Gemini pool', () => {
  const text = plain({ ...samples.cachedResponse, terminal_width: 120 });
  assert.match(text, /Ctx 1\.5%\(1\.0M\) Cache 79\.6% ●/);
  assert.match(text, /● Gemini ◷97%\(3h0m\) ▦19%\(4d0h\)/);
  assert.doesNotMatch(text, /Argon|Claude|Left:|Last out|Cache read|3P|TTFT|tok\/s|Think|Expired/);
  // 2,171 + 8,456 is not the CLI's 15,205-token context occupancy.
  assert.notEqual(samples.cachedResponse.context_window.used_percentage,
    (2171 + 8456) / 1048576 * 100);
  assert.equal(text.split('\n').length, 1);
  assert.equal(displayWidth(text), 119);
  assert.ok(text.endsWith('▦19%(4d0h)'));
});

test('before first response and missing fields never invent latest usage or limits', () => {
  // Nothing renders until the context window size is known, so startup never flashes "--" placeholders.
  assert.equal(plain(samples.initial), '');
  assert.equal(plain({}), '');
  assert.equal(renderOutput(samples.initial, { now }), '');
  const win = { context_window_size: 1000 };
  assert.match(plain({ context_window: { ...win, used_percentage: null, current_usage: {} } }), /^Ctx --\(1\.0K\) Cache --/);
  assert.match(plain({ context_window: { ...win, current_usage: { input_tokens: 0, cache_read_input_tokens: 0 } } }), /Cache --/);
  assert.doesNotMatch(plain({ context_window: win }), /Cache|Last out|Cache read/);
  assert.match(plain(samples.firstResponse), /Cache 0\.0%/);
});

test('quota semantics retain real zero, disabled windows disappear, amounts are not percentages', () => {
  const context_window = { context_window_size: 1000 };
  const text = plain({ context_window, model: { id: 'gemini' }, quota: {
    'gemini-5h': { remaining_fraction: 0 },
    'gemini-weekly': { remaining_fraction: 1, disabled: true },
    'new-pool': { remaining_amount: 1200 },
    'unreported': {},
  } });
  assert.match(text, /Gemini ◷0%/);
  assert.doesNotMatch(text, /▦|new-pool|unreported/);
  assert.match(plain({ context_window, model: { id: 'gemini' }, quota: { 'gemini-weekly': { remaining_amount: 1200 } } }), /Gemini ▦1\.2K units/);
  assert.match(plain({ context_window, model: { id: 'gemini' }, quota: { 'gemini-weekly': {} } }), /Gemini ▦--/);
});

test('model switches select Argon or Claude; unknown models do not borrow another pool', () => {
  const argon = plain({ ...samples.cachedResponse, model: { display_name: 'Gemini 4 Argon' } });
  assert.match(argon, /Argon ▦16%/);
  assert.doesNotMatch(argon, /Gemini|Claude|◷/);
  const claude = plain({ ...samples.cachedResponse, model: { id: 'claude-sonnet-4-6' } });
  assert.match(claude, /Claude ▦0%/);
  assert.doesNotMatch(claude, /Gemini|Argon|◷/);
  assert.doesNotMatch(plain({ ...samples.cachedResponse, model: { id: 'custom-model' } }), /Gemini|Argon|Claude/);
  const quota = { ...samples.cachedResponse.quota };
  delete quota['gemini-argon-wtu-weekly'];
  assert.match(plain({ ...samples.cachedResponse, quota, model: { id: 'gemini-argon' } }), /Gemini ◷/);
});

test('narrow rendering removes details and countdowns, retaining quota values without overflow', () => {
  for (const width of [1, 12, 20, 30, 40, 60, 80, 120]) {
    const text = plain({ ...samples.cachedResponse, terminal_width: width });
    assert.ok(displayWidth(text) <= Math.max(1, width - 1), `${width}: ${text}`);
    assert.equal(text.split('\n').length, 1);
    assert.ok(text.isWellFormed());
    if (width >= 40) assert.match(text, /◷97%/);
  }
  const narrow = plain({ ...samples.cachedResponse, terminal_width: 40 });
  assert.doesNotMatch(narrow, /~|Last out|Cache read/);
});

test('absolute reset time wins over stale relative countdown; expired data never claims full quota', () => {
  assert.equal(resetText({ reset_time: '2026-11-17T12:32:00Z', reset_in_seconds: 9999 }, now), ' (2m)');
  assert.equal(resetText({ reset_in_seconds: 30 }, now), ' (<1m)');
  assert.equal(resetText({ reset_time: '2026-11-17T12:29:00Z' }, now), ' (due)');
  assert.equal(resetText({}, now), '');
});

test('color is optional and only adds controls owned by the renderer', () => {
  const p = { context_window: { used_percentage: 101, context_window_size: 1000 }, quota: { '\x1b[2Jbad\nlabel': { remaining_fraction: 0 } } };
  const text = renderStatusline(p, { color: true, now });
  assert.match(text, /\x1b\[38;2;208;42;48m101\.0%/);
  assert.doesNotMatch(text, /\x1b\[2J/);
  assert.equal(text.replace(/\x1b\[[\d;]+m/g, ''), plain(p));
});

test('cache warning turns yellow at 3m, red at 4m, and unknown times remain neutral', () => {
  const p = samples.cachedResponse;
  const renderAge = age => renderStatusline(p, {
    color: true, now, lastResponseAtMs: age === null ? null : now - age,
  });
  for (const age of [null, 179999, -1]) {
    assert.match(renderAge(age), /Cache 79\.6% \x1b\[38;2;138;144;151m●/);
  }
  assert.match(renderAge(180000), /Cache 79\.6% \x1b\[38;2;152;97;0m●\x1b\[0m/);
  assert.match(renderAge(239999), /Cache 79\.6% \x1b\[38;2;152;97;0m●/);
  assert.match(renderAge(240000), /Cache 79\.6% \x1b\[38;2;208;42;48m●\x1b\[0m/);
  assert.equal(renderAge(240000).replace(/\x1b\[[\d;]+m/g, ''), plain(p));
});

test('custom thresholds move cache and context yellow/red points; invalid values fall back', () => {
  const settings = { thresholds: { cacheAmber: 30, cacheRed: 60, contextAmber: 50, contextRed: 80 } };
  const p = structuredClone(samples.cachedResponse);
  const render = (age, pct) => {
    p.context_window.used_percentage = pct;
    return renderStatusline(p, { color: true, now, lastResponseAtMs: now - age, settings });
  };
  assert.match(render(29 * 60000, 49), /Cache 79\.6% \x1b\[38;2;138;144;151m●/);
  assert.doesNotMatch(render(29 * 60000, 49), /\x1b\[[\d;]+m49\.0%/);
  assert.match(render(30 * 60000, 50), /Cache 79\.6% \x1b\[38;2;152;97;0m●/);
  assert.match(render(30 * 60000, 50), /\x1b\[38;2;152;97;0m50\.0%/);
  assert.match(render(60 * 60000, 80), /Cache 79\.6% \x1b\[38;2;208;42;48m●/);
  assert.match(render(60 * 60000, 80), /\x1b\[38;2;208;42;48m80\.0%/);

  p.terminal_width = 160;
  const pi = renderOutput(p, { color: true, now, lastResponseAtMs: now - 30 * 60000,
    settings: { ...settings, mode: 'pi', cache: 'dot' } });
  assert.match(pi, /\x1b\[38;2;208;42;48m80\.0%/);
  assert.match(pi, /\x1b\[38;2;152;97;0m●/);

  const q = structuredClone(samples.cachedResponse);
  q.terminal_width = 120;
  q.quota['gemini-5h'].remaining_fraction = .45;
  q.quota['gemini-weekly'].remaining_fraction = .30;
  const qs = { quota: 'text', thresholds: { quotaAmber: 50, quotaRed: 30 } };
  const qText = renderStatusline(q, { now, color: true, settings: qs });
  assert.match(qText, /\x1b\[38;2;152;97;0m45%/);
  assert.match(qText, /\x1b\[38;2;208;42;48m30%/);
  assert.match(renderStatusline(q, { now, color: true, settings: { thresholds: { quotaAmber: 50, quotaRed: 30 } } }),
    /\x1b\[38;2;208;42;48m●\x1b\[0m Gemini/);

  assert.deepEqual(normalizeSettings({ thresholds: { cacheAmber: 0, cacheRed: 2.5, contextAmber: 101, contextRed: '60' } }).thresholds,
    DEFAULT_SETTINGS.thresholds);
});

test('quota marker setting replaces the 5h/weekly symbol in both renderers', () => {
  const p = structuredClone(samples.cachedResponse);
  p.terminal_width = 160;
  for (const [mark, a, b] of [['symbol', '◷', '▦'], ['emoji', '🕔', '📅'], ['zh', '伍', '周'], ['en', '5h', 'wk']]) {
    for (const [space, sep] of [['off', ''], ['on', ' ']]) {
      const settings = { quotaMark: mark, quotaMarkSpace: space };
      const legacy = renderStatusline(p, { now, settings });
      assert.ok(legacy.includes(`${a}${sep}97%`) && legacy.includes(`${b}${sep}19%`), legacy);
      if (mark !== 'symbol') assert.doesNotMatch(legacy, /◷|▦/);
      const pi = renderOutput(p, { now, settings: { mode: 'pi', ...settings } });
      assert.ok(pi.includes(`${a}${sep}97%`) && pi.includes(`${b}${sep}19%`), pi);
    }
  }
  assert.equal(normalizeSettings({}).quotaMarkSpace, 'off');
  assert.equal(normalizeSettings({ quotaMarkSpace: 'nope' }).quotaMarkSpace, 'off');
  assert.equal(normalizeSettings({ quotaMark: 'nope' }).quotaMark, 'symbol');
  const spaced = renderStatusline(p, { now, settings: { countdownStyle: 'spaced' } });
  assert.ok(spaced.endsWith('◷97%(3h 0m) ▦19%(4d 0h)'), spaced);
  assert.ok(renderStatusline(p, { now }).endsWith('◷97%(3h0m) ▦19%(4d0h)'));
  assert.equal(normalizeSettings({ countdownStyle: 'nope' }).countdownStyle, 'tight');
  // Pi mode defaults to the faint gray body, like pi's own footer; other modes keep inherit.
  assert.equal(normalizeSettings({ mode: 'pi' }).textColor, 'faint');
  assert.equal(normalizeSettings({ mode: 'pi', textColor: 'inherit' }).textColor, 'inherit');
  assert.equal(normalizeSettings({}).textColor, 'inherit');
  const faint = renderOutput(p, { now, color: true, theme: 'light', settings: { mode: 'pi' } });
  assert.match(faint, /^\x1b\[38;2;135;144;149m/);
  for (const [style, five, week] of [['zhTight', '(3时0分)', '(4天0时)'], ['zhSpaced', '(3时 0分)', '(4天 0时)']]) {
    const zh = renderStatusline(p, { now, settings: { countdownStyle: style } });
    assert.ok(zh.endsWith(`◷97%${five} ▦19%${week}`), zh);
    assert.ok(displayWidth(zh) <= 159);
  }
  assert.equal(formatCountdown('(due)', 'zhTight'), '(到期)');
  assert.equal(formatCountdown('(<1m)', 'zhSpaced'), '(<1分)');
});

test('one quota dot: weekly red overrides, otherwise follows 5h; numbers stay neutral', () => {
  for (const [five, weekly, rgb] of [[.96,.68,'138;144;151'],[.25,.68,'152;97;0'],[.10,.68,'208;42;48'],[.96,.08,'208;42;48'],[.96,.19,'138;144;151']]) {
    const p = structuredClone(samples.cachedResponse);
    p.quota['gemini-5h'].remaining_fraction = five;
    p.quota['gemini-weekly'].remaining_fraction = weekly;
    const text = renderStatusline(p, { now, color: true });
    assert.ok(text.includes(`\x1b[38;2;${rgb}m●\x1b[0m Gemini`));
    assert.doesNotMatch(text, /\x1b\[[\d;]+m\d+%/);
    assert.equal((text.match(/●/g) || []).length, 2);
  }
  const p = structuredClone(samples.cachedResponse);
  p.model = { id: 'gemini-argon' };
  p.quota['gemini-argon-wtu-weekly'].remaining_fraction = .19;
  assert.match(renderStatusline(p, { now, color: true }), /\x1b\[38;2;138;144;151m●\x1b\[0m Argon/);
  p.quota['gemini-argon-wtu-weekly'].remaining_fraction = .08;
  assert.match(renderStatusline(p, { now, color: true }), /\x1b\[38;2;208;42;48m●\x1b\[0m Argon/);
});

test('all 18 reminder combinations independently control text, dots and off without affecting alignment', () => {
  const p = structuredClone(samples.cachedResponse);
  p.terminal_width = 120;
  p.context_window.used_percentage = 92;
  p.quota['gemini-5h'].remaining_fraction = .25;
  p.quota['gemini-weekly'].remaining_fraction = .08;
  for (const context of ['text', 'off']) for (const cache of ['text', 'dot', 'off']) for (const quota of ['text', 'dot', 'off']) {
    const settings = { context, cache, quota };
    const output = renderStatusline(p, { now, color: true, lastResponseAtMs: now - 240000, settings });
    const stripped = output.replace(/\x1b\[[\d;]+m/g, '');
    assert.equal(displayWidth(stripped), 119);
    assert.equal(stripped.split('\n').length, 1);
    assert.equal(output.includes('\x1b[38;2;208;42;48m92.0%'), context === 'text');
    assert.equal(output.includes('\x1b[38;2;208;42;48mCache\x1b[0m \x1b[38;2;208;42;48m79.6%'), cache === 'text');
    assert.equal(/Cache 79\.6% \x1b\[38;2;208;42;48m●/.test(output), cache === 'dot');
    assert.equal(output.includes('\x1b[38;2;152;97;0m25%'), quota === 'text');
    assert.equal(output.includes('\x1b[38;2;208;42;48m8%'), quota === 'text');
    assert.equal(output.includes('\x1b[38;2;208;42;48m●\x1b[0m Gemini'), quota === 'dot');
    assert.equal((output.match(/●/g) || []).length, Number(cache === 'dot') + Number(quota === 'dot'));
    assert.equal(stripped, renderStatusline(p, { now, settings }));
  }
});

test('settings reload on each read; missing or invalid fields fall back independently', t => {
  const { home } = temporaryHome(t);
  const path = join(home, 'display.json');
  assert.deepEqual(readSettings(path), DEFAULT_SETTINGS);
  writeFileSync(path, JSON.stringify({ context: 'off', cache: 'text', quota: 'off' }));
  assert.deepEqual(readSettings(path), { ...DEFAULT_SETTINGS, context: 'off', cache: 'text', quota: 'off', show: { ...MODES.standard } });
  writeFileSync(path, JSON.stringify({
    context: 'dot', cache: 'off', quota: 'bad', mode: 'compact', textColor: 'fixed',
    show: { cache: true, reset: 'nope' },
  }));
  assert.deepEqual(readSettings(path), {
    mode: 'compact', textColor: 'fixed', quotaMark: 'symbol', countdownStyle: 'tight', theme: 'auto', ttftLabel: 'on', quotaMarkSpace: 'off', context: 'text', cache: 'off', quota: 'dot',
    thresholds: DEFAULT_SETTINGS.thresholds,
    show: { ...MODES.compact, cache: true },
  });
  writeFileSync(path, JSON.stringify({ compact: true }));
  assert.deepEqual(readSettings(path), {
    ...DEFAULT_SETTINGS, mode: 'compact', show: { ...MODES.compact },
  });
  writeFileSync(path, '{broken');
  assert.deepEqual(readSettings(path), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
});

test('install creates display defaults, updates and uninstall keep user choices', t => {
  const { home } = temporaryHome(t);
  configure('install', { home });
  const path = join(home, '.gemini', 'config', 'agy-capsule', 'cli', 'settings.json');
  assert.deepEqual(readSettings(path), DEFAULT_SETTINGS);
  const custom = { mode: 'compact', textColor: 'muted', context: 'off', cache: 'text', quota: 'off', show: { cache: true, quota5hIcon: false } };
  writeFileSync(path, JSON.stringify(custom));
  const expected = normalizeSettings(custom);
  configure('install', { home });
  assert.deepEqual(readSettings(path), expected);
  configure('uninstall', { home });
  assert.deepEqual(readSettings(path), expected);
});

test('model row keeps name, effort and shortcut hint, without credits', () => {
  const row = renderModelLine(samples.cachedResponse);
  assert.match(row, /^\? for shortcuts +Gemini 4 Hydrogen • medium$/);
  assert.equal(displayWidth(row), 79);
  assert.doesNotMatch(row, /Credits|Out of credits/i);
});

test('cache time comes from the last completed model response, not later tool or running steps', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const { home } = temporaryHome(t);
  const id = '00000000-0000-0000-0000-000000000001';
  const dir = join(home, '.gemini', 'antigravity-cli', 'conversations');
  mkdirSync(dir, { recursive: true });
  const metadata = Buffer.from([0x0a, 2, 8, 9, 0x42, 2, 8, 1]);
  assert.equal(responseCompletedAt(metadata), 1000);
  assert.equal(responseCompletedAt(Buffer.from([0x42, 9, 8])), null);
  const db = new DatabaseSync(join(dir, id + '.db'));
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB)');
  const insert = db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)');
  insert.run(1, 15, 3, metadata);
  insert.run(2, 20, 3, Buffer.from([0x42, 2, 8, 2]));
  insert.run(3, 15, 1, Buffer.from([0x42, 2, 8, 3]));
  db.close();
  assert.equal(await readLastResponseAt({ ...samples.cachedResponse, conversation_id: id }, home), 1000);
  assert.equal(await readLastResponseAt({ ...samples.cachedResponse, conversation_id: '../outside' }, home), null);
});

test('stdin entry point renders a real payload and survives malformed JSON', () => {
  for (const input of [JSON.stringify(samples.cachedResponse), '{bad']) {
    const result = spawnSync(process.execPath, ['cli/statusline.mjs', '--plain'], { cwd: resolve('.'), input, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Ctx /);
    assert.doesNotMatch(result.stdout, /\x1b/);
  }
});

function temporaryHome(t) {
  const home = mkdtempSync(join(tmpdir(), 'agy capsule test '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const settingsPath = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  mkdirSync(join(home, '.gemini', 'antigravity-cli'), { recursive: true });
  return { home, settingsPath, read: () => JSON.parse(readFileSync(settingsPath, 'utf8')) };
}

test('install and re-install preserve unrelated settings; uninstall restores original renderer', t => {
  const { home, settingsPath, read } = temporaryHome(t);
  const original = { model: 'keep-me', statusLine: { command: 'original', enabled: false }, other: { nested: true } };
  writeFileSync(settingsPath, JSON.stringify(original));
  configure('install', { home });
  configure('install', { home });
  assert.equal(read().model, 'keep-me');
  assert.equal(read().statusLine.stack_with_default, false);
  configure('uninstall', { home });
  assert.deepEqual(read(), original);
});

test('uninstall respects a subsequently selected renderer and absent original statusLine', t => {
  const { home, settingsPath, read } = temporaryHome(t);
  configure('install', { home });
  configure('uninstall', { home });
  assert.deepEqual(read(), {});
  configure('install', { home });
  writeFileSync(settingsPath, JSON.stringify({ ...read(), statusLine: { command: 'new-user-choice' } }));
  configure('uninstall', { home });
  assert.equal(read().statusLine.command, 'new-user-choice');
});

test('installed command works through the host shell with spaces in paths', t => {
  const { home, read } = temporaryHome(t);
  configure('install', { home });
  const command = read().statusLine.command;
  const windows = process.platform === 'win32';
  // Default Windows argv escaping reproduces the host's Go exec behavior.
  const result = spawnSync(windows ? process.env.ComSpec : '/bin/sh', windows ? ['/c', command] : ['-c', command], {
    input: JSON.stringify(samples.cachedResponse), encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Cache 79\.6%/);
});

test('theme follows Windows day/night on each refresh while explicit AGY schemes win', t => {
  const { home, settingsPath } = temporaryHome(t);
  writeFileSync(settingsPath, JSON.stringify({ colorScheme: 'terminal' }));
  let light = true;
  const options = { home, platform: 'win32', env: {}, queryWindows: () => `AppsUseLightTheme REG_DWORD 0x${light ? 1 : 0}` };
  assert.equal(readTheme(options), 'light');
  light = false;
  assert.equal(readTheme(options), 'dark');
  writeFileSync(settingsPath, JSON.stringify({ colorScheme: 'solarized light' }));
  assert.equal(readTheme({ ...options, queryWindows: () => { throw new Error('must not query'); } }), 'light');
  writeFileSync(settingsPath, JSON.stringify({ colorScheme: 'tokyo night' }));
  assert.equal(readTheme(options), 'dark');
  writeFileSync(settingsPath, '{}');
  assert.equal(readTheme({ ...options, queryWindows: () => { throw new Error('registry unavailable'); } }), 'dark');
  assert.equal(readTheme({ home, platform: 'linux', env: { COLORFGBG: '15;0' } }), 'dark');
  assert.equal(readTheme({ home, platform: 'linux', env: { COLORFGBG: '0;15' } }), 'light');
});

test('theme: own setting wins, macOS is detected, unknown terminals default to dark', t => {
  const { home, settingsPath } = temporaryHome(t);
  writeFileSync(settingsPath, JSON.stringify({ colorScheme: 'tokyo night' }));
  assert.equal(readTheme({ home, platform: 'linux', env: {}, setting: 'light' }), 'light');
  writeFileSync(settingsPath, '{}');
  assert.equal(readTheme({ home, platform: 'win32', env: {}, setting: 'dark', queryWindows: () => 'AppsUseLightTheme REG_DWORD 0x1' }), 'dark');
  assert.equal(readTheme({ home, platform: 'darwin', env: {}, queryMac: () => 'dark' }), 'dark');
  assert.equal(readTheme({ home, platform: 'darwin', env: {}, queryMac: () => 'light' }), 'light');
  assert.equal(readTheme({ home, platform: 'darwin', env: { COLORFGBG: '0;15' }, queryMac: () => null }), 'light');
  assert.equal(readTheme({ home, platform: 'linux', env: {} }), 'dark');
});

test('theme: the OS answer is cached briefly, then asked again', t => {
  const { home } = temporaryHome(t);
  const cacheDir = mkdtempSync(join(tmpdir(), 'capsule cache '));
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }));
  let calls = 0;
  let light = true;
  const options = { home, platform: 'win32', env: {}, cacheDir,
    queryWindows: () => { calls++; return `AppsUseLightTheme REG_DWORD 0x${light ? 1 : 0}`; } };
  assert.equal(readTheme({ ...options, now: 1000 }), 'light');
  light = false;
  assert.equal(readTheme({ ...options, now: 1000 + THEME_TTL_MS - 1 }), 'light');
  assert.equal(calls, 1);
  assert.equal(readTheme({ ...options, now: 1000 + THEME_TTL_MS }), 'dark');
  assert.equal(calls, 2);
  writeFileSync(join(cacheDir, 'theme.json'), '{broken');
  assert.equal(readTheme({ ...options, now: 5000000 }), 'dark');
  assert.equal(calls, 3);
});

test('both palettes keep alert text readable on the light and dark preview backgrounds', () => {
  const luminance = rgb => rgb.map(c => c / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
  for (const [theme, bg] of [['light', [250,249,246]], ['dark', [40,44,52]]]) {
    for (const tone of ['muted', 'amber', 'red']) {
      assert.ok(contrast(PALETTES[theme][tone], bg) >= 4.5, `${theme} ${tone} text contrast`);
    }
    assert.ok(contrast(PALETTES[theme].neutral, bg) >= 3, `${theme} neutral dot contrast`);
  }
});

test('day/night changes only colors, retaining values, layout and reminder modes', () => {
  const strip = text => text.replace(/\x1b\[[\d;]+m/g, '');
  const p = structuredClone(samples.cachedResponse);
  p.context_window.used_percentage = 90;
  p.quota['gemini-weekly'].remaining_fraction = .08;
  for (const mode of ['text', 'dot', 'off']) {
    const options = { now, color: true, lastResponseAtMs: now - 240000,
      settings: { context: 'text', cache: mode, quota: mode } };
    const day = renderStatusline(p, { ...options, theme: 'light' });
    const night = renderStatusline(p, { ...options, theme: 'dark' });
    assert.equal(strip(day), strip(night));
    assert.notEqual(day, night);
    assert.match(night, /\x1b\[38;2;255;133;133m90\.0%/);
    if (mode === 'off') assert.doesNotMatch(night, /●|mCache/);
  }
  assert.equal(strip(renderModelLine(p, true, 'dark', 'muted')), renderModelLine(p));
  assert.notEqual(renderModelLine(p, true, 'dark', 'muted'), renderModelLine(p, true, 'light', 'muted'));
});

test('interactive configurator page, installation guide and release workflows exist for GitHub release', () => {
  assert.equal(existsSync(new URL('../docs/index.html', import.meta.url)), true);
  assert.equal(existsSync(new URL('../docs/install.md', import.meta.url)), true);
  assert.equal(existsSync(new URL('../.github/workflows/ci.yml', import.meta.url)), true);
  assert.equal(existsSync(new URL('../.github/workflows/release.yml', import.meta.url)), true);
  assert.equal(existsSync(new URL('../scripts/release.mjs', import.meta.url)), true);
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.match(html, /\/capsule-guide /);
  for (const key of Object.keys(MODES.standard)) {
    assert.ok(html.includes(`'${key}'`), `configurator missing interactive token for ${key}`);
  }
  for (const key of ['context', 'cache', 'quota', 'textColor']) {
    assert.ok(html.includes(`data-select="${key}"`) || html.includes(`pills('${key}'`), `configurator missing selector for ${key}`);
  }
  assert.ok(html.includes('id="agy-preview"') && html.includes('id="block-pool"'));
  assert.ok(html.includes('id="theme-toggle"') && html.includes('id="lang-toggle"'));
  assert.ok(html.includes('data-preset="pi"') && html.includes('data-rows="1"') && html.includes('data-rows="2"'));
});

test('pi preset renders single-row merged layout with full model name, token stats and zero dots when alerts off', () => {
  const payload = {
    model: { id: 'gemini-neon', display_name: 'Gemini 4 Neon (Medium)', effort: 'medium' },
    agent_state: 'idle',
    terminal_width: 120,
    context_window: {
      total_input_tokens: 27000,
      total_output_tokens: 8500,
      used_percentage: 2.4,
      context_window_size: 1048576,
      current_usage: { input_tokens: 70, cache_read_input_tokens: 9930 },
    },
    quota: {
      'gemini-5h': { remaining_fraction: 1.0, reset_in_seconds: 18060 },
      'gemini-weekly': { remaining_fraction: 1.0, reset_in_seconds: 604800 },
    },
  };
  const out = renderOutput(payload, {
    now,
    sessionCacheReadTokens: 483000,
    settings: { mode: 'pi', context: 'text', cache: 'off', quota: 'off' },
  });
  const lines = out.trimEnd().split('\n');
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith('↑27k ↓8.5k R483k CH99.3% 2.4%/1.0M'));
  assert.ok(lines[0].endsWith('◷100%(5h1m) ▦100%(7d0h) Gemini 4 Neon • medium'));
  assert.doesNotMatch(lines[0], /shortcuts|●/);
  assert.equal(displayWidth(lines[0]), 119);
  assert.equal(formatCompactTokens(8500), '8.5k');
  assert.equal(formatCompactTokens(27000), '27k');
  assert.equal(formatCompactTokens(483000), '483k');
});

test('pi preset hides zero/empty token and cache blocks on a new conversation, keeping contextCompact', () => {
  const newChat = {
    model: { id: 'gemini-hydrogen', display_name: 'Gemini 4 Hydrogen (High)', effort: 'high' },
    agent_state: 'idle',
    terminal_width: 120,
    context_window: {
      total_input_tokens: 0,
      total_output_tokens: 0,
      used_percentage: 0,
      context_window_size: 1048576,
      current_usage: null,
    },
    quota: {
      'gemini-5h': { remaining_fraction: 1.0, reset_in_seconds: 18060 },
      'gemini-weekly': { remaining_fraction: 1.0, reset_in_seconds: 604800 },
    },
  };
  const out = renderOutput(newChat, {
    now,
    sessionCacheReadTokens: null,
    settings: { mode: 'pi', context: 'text', cache: 'dot', quota: 'off' },
  });
  const lines = out.trimEnd().split('\n');
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith('0.0%/1.0M '));
  assert.doesNotMatch(lines[0], /↑|↓|R--|CH--|●/);
  assert.ok(lines[0].endsWith('◷100%(5h1m) ▦100%(7d0h) Gemini 4 Hydrogen • high'));

  // Empty current_usage (0 input + 0 cached) after a turn shows R0 while omitting CH--.
  const emptyUsage = renderOutput({
    ...newChat,
    context_window: {
      ...newChat.context_window,
      total_input_tokens: 1200,
      total_output_tokens: 50,
      used_percentage: 0.1,
      current_usage: { input_tokens: 0, cache_read_input_tokens: 0 },
    },
  }, { now, settings: { mode: 'pi', cache: 'off', quota: 'off' } }).trimEnd();
  assert.ok(emptyUsage.startsWith('↑1.2k ↓50 R0 0.1%/1.0M '));
  assert.doesNotMatch(emptyUsage, /R--|CH--/);

  // First response with uncached input shows R0 and CH0.0%.
  const firstTurn = renderOutput(
    { ...samples.firstResponse, terminal_width: 120 },
    { now, settings: { mode: 'pi', cache: 'off', quota: 'off' } },
  ).trimEnd();
  assert.ok(firstTurn.startsWith('↑15k ↓33 R0 CH0.0% 1.4%/1.0M '));
  assert.doesNotMatch(firstTurn, /R--/);

  // Stale 0 in SQLite does not hide a live non-zero turn cache read.
  const staleDb = renderOutput(
    { ...samples.cachedResponse, terminal_width: 120 },
    { now, sessionCacheReadTokens: 0, settings: { mode: 'pi', cache: 'off', quota: 'off' } },
  ).trimEnd();
  assert.ok(staleDb.startsWith('↑15k ↓67 R8.5k CH79.6% 1.5%/1.0M '));

  // Startup payloads (authenticating, window size 0, or quota not yet loaded) emit empty output.
  assert.equal(renderOutput(samples.initial, { now, settings: { mode: 'pi', cache: 'off', quota: 'off' } }), '');
  assert.equal(renderOutput({ ...newChat, quota: undefined }, { now, settings: { mode: 'pi', cache: 'off', quota: 'off' } }), '');
  assert.equal(renderOutput({ ...newChat, context_window: { ...newChat.context_window, context_window_size: 0 } }, { now, settings: { mode: 'pi', cache: 'off', quota: 'off' } }), '');
});

test('custom layout supports arbitrary block ordering, 1/2 rows and graceful narrow clipping', () => {
  const layout = parseLayoutSpec('contextCompact,tokensIn|model,effort,quota5h');
  assert.equal(formatLayoutSpec(layout), 'contextCompact,tokensIn|model,effort,quota5h');
  const p = { ...samples.cachedResponse, terminal_width: 100 };
  const rows = renderLayoutRows(p, { now, settings: { layout, cache: 'off', quota: 'off' } });
  assert.equal(rows.length, 1);
  assert.ok(rows[0].startsWith('1.5%/1.0M ↑15k'));
  assert.ok(rows[0].endsWith('Gemini 4 Hydrogen • medium 97%'));
  assert.equal(displayWidth(rows[0]), 99);

  const narrow = renderLayoutRows({ ...p, terminal_width: 24 }, { now, settings: { layout, cache: 'off', quota: 'off' } });
  assert.ok(displayWidth(narrow[0]) <= 23);
});

test('session cache-read sum is cached and only new rows are decoded; changed history triggers a rescan', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const varint = n => { const out = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n); return out; };
  const field = (num, bytes) => [...varint((num << 3) | 2), ...varint(bytes.length), ...bytes];
  // gen_metadata row: field 1 -> field 4 (usage) -> field 5 (cached tokens, varint)
  const row = cached => Buffer.from(field(1, field(4, [...varint((5 << 3) | 0), ...varint(cached)])));
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE gen_metadata (data BLOB)');
  const insert = db.prepare('INSERT INTO gen_metadata (data) VALUES (?)');
  const cacheDir = mkdtempSync(join(tmpdir(), 'capsule cache '));
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }));
  const id = '11111111-2222-3333-4444-555555555555';

  assert.equal(sessionCacheRead(db, id, cacheDir), null);
  insert.run(row(1000));
  insert.run(row(2000));
  assert.equal(sessionCacheRead(db, id, cacheDir), 3000);
  const saved = JSON.parse(readFileSync(join(cacheDir, 'cache-read.json'), 'utf8'))[id];
  assert.equal(saved.count, 2);
  assert.equal(saved.sum, 3000);

  // A cached sum that disagrees with the rows proves only new rows were read.
  writeFileSync(join(cacheDir, 'cache-read.json'), JSON.stringify({ [id]: { ...saved, sum: 9000 } }));
  insert.run(row(500));
  assert.equal(sessionCacheRead(db, id, cacheDir), 9500);

  // Deleting history is noticed and the total is recomputed from scratch.
  db.exec('DELETE FROM gen_metadata WHERE rowid = 1');
  assert.equal(sessionCacheRead(db, id, cacheDir), 2500);
  // A broken cache file is ignored.
  writeFileSync(join(cacheDir, 'cache-read.json'), '{broken');
  assert.equal(sessionCacheRead(db, id, cacheDir), 2500);
  // Without a cache dir it is a plain full scan.
  assert.equal(sessionCacheRead(db, id), 2500);
});

test('the web configurator renders with docs/render.js built from cli/render.mjs (run npm run sync-docs)', () => {
  const cli = readFileSync(new URL('../cli/render.mjs', import.meta.url), 'utf8');
  const docs = readFileSync(new URL('../docs/render.js', import.meta.url), 'utf8');
  assert.equal(docs, buildBrowserRender(cli), 'docs/render.js is out of date: run npm run sync-docs');
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  // A plain script (not type="module") so the page also works opened from disk.
  assert.match(html, /<script src="render\.js"><\/script>/);
  assert.doesNotMatch(html, /type="module"/);
  assert.doesNotMatch(cli, /from 'node:|require\(|\bBuffer\b|process\./, 'render.mjs must stay browser-safe');
  // The built file runs without modules and exposes the renderer.
  const sandbox = { window: {} };
  new Function('window', docs)(sandbox.window);
  assert.equal(typeof sandbox.window.CapsuleRender.fitRow, 'function');
  assert.equal(typeof sandbox.window.CapsuleRender.prepareFrame, 'function');
});

test('speed blocks: TTFT, total time and tok/s come from the newest finished request; unfinished or failed rows are skipped', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const varint = n => { const out = []; do { let b = n & 127; n = Math.floor(n / 128); if (n) b |= 128; out.push(b); } while (n); return out; };
  const msg = (num, bytes) => [...varint((num << 3) | 2), ...varint(bytes.length), ...bytes];
  const int = (num, n) => [...varint(num << 3), ...varint(n)];
  const duration = (s, nanos) => [...(s ? int(1, s) : []), ...(nanos ? int(2, nanos) : [])];
  // gen_metadata row: chat_model (1) { usage (4) { output (3) }, ttft (11), streaming (12) }
  const row = ({ output, ttft, streaming }) => Buffer.from(msg(1, [
    ...(output !== undefined ? msg(4, int(3, output)) : []),
    ...(ttft ? msg(11, duration(...ttft)) : []),
    ...(streaming ? msg(12, duration(...streaming)) : []),
  ]));
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  assert.equal(lastRequestTiming(db), null);
  db.exec('CREATE TABLE gen_metadata (data BLOB)');
  const insert = db.prepare('INSERT INTO gen_metadata (data) VALUES (?)');
  assert.equal(lastRequestTiming(db), null);
  // 0.8s to first token + 9.2s streaming, 500 tokens -> 50 tok/s
  insert.run(row({ output: 500, ttft: [0, 800000000], streaming: [9, 200000000] }));
  // Newer rows: still streaming (no timings), a failed attempt (no output), garbage
  insert.run(row({ output: 120 }));
  insert.run(row({ output: 0, ttft: [1, 0], streaming: [1, 0] }));
  insert.run(Buffer.from([0xff, 0xff]));
  const timing = lastRequestTiming(db);
  assert.ok(Math.abs(timing.ttft - 0.8) < 1e-9);
  assert.ok(Math.abs(timing.tps - 50) < 1e-9);
  assert.ok(Math.abs(timing.duration - 10) < 1e-9);

  const p = { model: { id: 'gemini-x', display_name: 'Gemini 4 Neon', effort: 'medium' },
    context_window: { used_percentage: 2, context_window_size: 1000000 }, terminal_width: 100 };
  const layout = [{ left: ['ttft', 'tps', 'context'], right: ['model', 'effort'] }];
  assert.match(renderLayoutRows(p, { lastRequest: timing, layout })[0], /^TTFT 0\.8s 50 tok\/s 2\.0% /);
  assert.match(renderLayoutRows(p, { lastRequest: { ttft: 12.4, tps: 7.25 }, layout })[0], /^TTFT 12s 7\.3 tok\/s /);
  // TTFT block styles: TTFT only, total only, or both glued as "TTFT 0.8s-10s".
  const one = ids => renderLayoutRows(p, { lastRequest: timing, layout: [{ left: ids, right: [] }] })[0];
  assert.equal(one(['ttft', 'duration', 'tps']), 'TTFT 0.8s-10s 50 tok/s');
  assert.equal(one(['duration']), 'Total 10s');
  assert.equal(one(['ttft']), 'TTFT 0.8s');
  // ttftLabel off drops the words but keeps the numbers.
  const bare = ids => renderLayoutRows(p, { lastRequest: timing, settings: { ttftLabel: 'off' }, layout: [{ left: ids, right: [] }] })[0];
  assert.equal(bare(['ttft', 'duration', 'tps']), '0.8s-10s 50 tok/s');
  assert.equal(bare(['duration']), '10s');
  assert.equal(bare(['ttft']), '0.8s');
  // No finished request yet: the blocks stay out instead of showing placeholders.
  assert.match(renderLayoutRows(p, { lastRequest: null, layout })[0], /^2\.0% /);
  // Narrow terminals drop the speed blocks before the model name or quota.
  assert.doesNotMatch(renderLayoutRows({ ...p, terminal_width: 34 }, { lastRequest: timing, layout })[0], /TTFT|tok\/s/);
  assert.equal(formatSeconds(0.04), '0.0s');
  assert.equal(formatSeconds(75), '1m15s');
  assert.deepEqual(parseLayoutSpec('ttft,tps|model'), [{ left: ['ttft', 'tps'], right: ['model'] }]);
});
