import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { settingsCommand } from '../cli/settings.mjs';
import { configure, parseArgs } from '../cli/install.mjs';
import { skillPath } from '../cli/skill-install.mjs';
import { DEFAULT_SETTINGS, MODES } from '../cli/statusline.mjs';

function setup(t, opts = {}) {
  const home = mkdtempSync(join(tmpdir(), 'capsule portable '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  configure('install', { home, ...opts });
  const dir = join(home, '.gemini', 'config', 'agy-capsule', 'cli');
  return { home, dir, path: join(dir, 'settings.json') };
}

test('settings helper views without writing, patches selected values, preserves extensions, resets', t => {
  const { dir, path } = setup(t);
  writeFileSync(path, '\uFEFF' + JSON.stringify({ mode: 'standard', context: 'off', cache: 'dot', quota: 'text', extra: 7 }));
  const before = readFileSync(path);
  const shown = settingsCommand(['show'], dir);
  assert.deepEqual(shown.settings, { ...DEFAULT_SETTINGS, mode: 'standard', context: 'off', cache: 'dot', quota: 'text', show: { ...MODES.standard } });
  assert.deepEqual(shown.overrides, {});
  assert.deepEqual(shown.defaultsUsed, []);
  assert.deepEqual(readFileSync(path), before);

  assert.deepEqual(settingsCommand(['set', 'cache', 'text', 'quota', 'off'], dir).settings,
    { ...DEFAULT_SETTINGS, mode: 'standard', context: 'off', cache: 'text', quota: 'off', show: { ...MODES.standard } });
  assert.equal(JSON.parse(readFileSync(path)).extra, 7);

  assert.deepEqual(settingsCommand(['reset'], dir).settings, DEFAULT_SETTINGS);
  assert.equal(JSON.parse(readFileSync(path)).extra, 7);
});

test('mode switching, 12 visibility toggles, quota labels, textColor and legacy compact migration work cleanly', t => {
  const { dir, path } = setup(t);
  // Legacy personal config with compact: true
  writeFileSync(path, JSON.stringify({ context: 'text', cache: 'dot', quota: 'dot', compact: true }));
  const legacyShown = settingsCommand(['show'], dir);
  assert.equal(legacyShown.settings.mode, 'compact');
  assert.deepEqual(legacyShown.settings.show, MODES.compact);
  assert.deepEqual(legacyShown.defaultsUsed, []);

  // Enable cache + quota-group on top of compact mode (also migrates legacy compact -> mode)
  const withCache = settingsCommand(['enable', 'cache', 'quota-group'], dir);
  assert.equal(withCache.settings.mode, 'compact');
  assert.equal(withCache.settings.show.cache, true);
  assert.equal(withCache.settings.show.quotaGroup, true);
  assert.deepEqual(withCache.overrides, { cache: true, quotaGroup: true });
  const savedDisk = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal('compact' in savedDisk, false);
  assert.deepEqual(savedDisk.show, { cache: true, quotaGroup: true });

  // Disabling back to preset default prunes overrides cleanly
  const backToCompact = settingsCommand(['disable', 'cache', 'quotaGroup'], dir);
  assert.deepEqual(backToCompact.overrides, {});
  assert.equal('show' in JSON.parse(readFileSync(path, 'utf8')), false);

  // Shorthand reset toggles both reset5h and resetWeekly
  const noReset = settingsCommand(['disable', 'reset'], dir);
  assert.equal(noReset.settings.show.reset5h, false);
  assert.equal(noReset.settings.show.resetWeekly, false);
  const onlyWeeklyReset = settingsCommand(['enable', 'reset-weekly'], dir);
  assert.equal(onlyWeeklyReset.settings.show.reset5h, false);
  assert.equal(onlyWeeklyReset.settings.show.resetWeekly, true);

  // textColor + icon toggles
  const styled = settingsCommand(['set', 'textColor', 'fixed', 'show.quota5hIcon', 'off', 'show.quotaWeeklyIcon', 'off'], dir);
  assert.equal(styled.settings.textColor, 'fixed');
  assert.equal(styled.settings.show.quota5hIcon, false);
  assert.equal(styled.settings.show.quotaWeeklyIcon, false);

  // Switch preset with mode command resets show overrides and preserves alerts & textColor
  const toStandard = settingsCommand(['mode', 'standard'], dir);
  assert.equal(toStandard.settings.mode, 'standard');
  assert.equal(toStandard.settings.textColor, 'fixed');
  assert.equal(toStandard.settings.show.reset5h, true);
  assert.equal(toStandard.settings.show.quota5hIcon, true);
  assert.deepEqual(toStandard.overrides, {});

  // Full idempotent configurator command round-trip
  const fromConfigurator = settingsCommand([
    'set', 'mode', 'compact', 'textColor', 'inherit', 'context', 'text', 'cache', 'dot', 'quota', 'text',
    'show.cache', 'on', 'show.quota5hIcon', 'off', 'show.resetWeekly', 'off',
  ], dir);
  assert.equal(fromConfigurator.settings.mode, 'compact');
  assert.equal(fromConfigurator.settings.textColor, 'inherit');
  assert.equal(fromConfigurator.settings.quota, 'text');
  assert.equal(fromConfigurator.settings.show.cache, true);
  assert.equal(fromConfigurator.settings.show.quota5hIcon, false);
  assert.equal(fromConfigurator.settings.show.resetWeekly, false);
  assert.deepEqual(fromConfigurator.overrides, { cache: true, quota5hIcon: false, resetWeekly: false });
});

test('invalid settings edits and malformed JSON leave the file unchanged', t => {
  const { dir, path } = setup(t);
  for (const args of [
    ['set', 'cache', 'off', 'context', 'dot'],
    ['set', 'unknown', 'text'],
    ['set', 'mode', 'ultra'],
    ['set', 'textColor', 'rainbow'],
    ['set', 'quota5hLabel', 'bogus'],
    ['set', 'show.cache', 'maybe'],
    ['set', 'show.unknown', 'on'],
    ['mode', 'ultra'],
    ['enable', 'unknown'],
    ['disable'],
    ['reset', 'extra'],
  ]) {
    const before = readFileSync(path);
    assert.throws(() => settingsCommand(args, dir));
    assert.deepEqual(readFileSync(path), before);
  }
  writeFileSync(path, '{broken');
  assert.throws(() => settingsCommand(['reset'], dir));
  assert.equal(readFileSync(path, 'utf8'), '{broken');
});

test('alert thresholds are set in minutes / whole percents, validated, persisted sparsely and reset', t => {
  const { dir, path } = setup(t);
  const saved = settingsCommand(['set', 'cacheAmber', '30', 'cache-red', '60', 'context_amber', '60', 'contextRed', '85'], dir);
  assert.deepEqual(saved.settings.thresholds, { ...DEFAULT_SETTINGS.thresholds, cacheAmber: 30, cacheRed: 60, contextAmber: 60, contextRed: 85 });
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).thresholds, { cacheAmber: 30, cacheRed: 60, contextAmber: 60, contextRed: 85 });

  // Switching mode keeps thresholds; setting back to the default prunes that key.
  settingsCommand(['mode', 'compact'], dir);
  const partial = settingsCommand(['set', 'contextAmber', '75', 'contextRed', '90'], dir);
  assert.deepEqual(partial.settings.thresholds, { ...DEFAULT_SETTINGS.thresholds, cacheAmber: 30, cacheRed: 60 });

  const quota = settingsCommand(['set', 'quota-amber', '40', 'quotaRed', '0'], dir);
  assert.equal(quota.settings.thresholds.quotaAmber, 40);
  assert.equal(quota.settings.thresholds.quotaRed, 0);
  settingsCommand(['set', 'quotaAmber', '25', 'quotaRed', '10'], dir);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).thresholds, { cacheAmber: 30, cacheRed: 60 });

  for (const args of [
    ['set', 'cacheAmber', '0'],
    ['set', 'cacheRed', '2.5'],
    ['set', 'contextRed', '101'],
    ['set', 'contextAmber', 'abc'],
    ['set', 'cacheAmber', '61'],
    ['set', 'contextAmber', '95', 'contextRed', '80'],
    ['set', 'quotaAmber', '5'],
    ['set', 'quotaRed', '101'],
  ]) {
    const before = readFileSync(path);
    assert.throws(() => settingsCommand(args, dir));
    assert.deepEqual(readFileSync(path), before);
  }

  writeFileSync(path, JSON.stringify({ thresholds: { cacheAmber: -1, cacheRed: 10 } }));
  const shown = settingsCommand(['show'], dir);
  assert.deepEqual(shown.defaultsUsed, ['mode', 'context', 'cache', 'quota', 'thresholds.cacheAmber']);
  assert.equal(shown.settings.thresholds.cacheRed, 10);

  assert.deepEqual(settingsCommand(['reset'], dir).settings.thresholds, DEFAULT_SETTINGS.thresholds);
  assert.equal('thresholds' in JSON.parse(readFileSync(path, 'utf8')), false);
});

test('quota marker switches between symbols, Chinese and letters, persists sparsely and resets', t => {
  const { dir, path } = setup(t);
  assert.equal(settingsCommand(['mode', 'pi'], dir).settings.textColor, 'faint');
  assert.equal('textColor' in JSON.parse(readFileSync(path, 'utf8')), false);
  assert.equal(settingsCommand(['set', 'textColor', 'inherit'], dir).settings.textColor, 'inherit');
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).textColor, 'inherit');
  assert.equal(settingsCommand(['mode', 'standard'], dir).settings.textColor, 'inherit');
  settingsCommand(['reset'], dir);
  assert.equal(settingsCommand(['set', 'quotaMark', 'zh'], dir).settings.quotaMark, 'zh');
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).quotaMark, 'zh');
  assert.equal(settingsCommand(['set', 'quota-mark', 'en'], dir).settings.quotaMark, 'en');
  assert.equal(settingsCommand(['set', 'quotaMarkSpace', 'on'], dir).settings.quotaMarkSpace, 'on');
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).quotaMarkSpace, 'on');
  assert.throws(() => settingsCommand(['set', 'quotaMark', 'zhSpaced'], dir));
  assert.equal(settingsCommand(['set', 'quotaMark', 'emoji'], dir).settings.quotaMark, 'emoji');
  const before = readFileSync(path);
  assert.throws(() => settingsCommand(['set', 'quotaMark', 'klingon'], dir));
  assert.deepEqual(readFileSync(path), before);
  assert.equal(settingsCommand(['set', 'countdownStyle', 'spaced'], dir).settings.countdownStyle, 'spaced');
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).countdownStyle, 'spaced');
  assert.throws(() => settingsCommand(['set', 'countdownStyle', 'wide'], dir));
  assert.equal(settingsCommand(['set', 'countdown', 'zh-spaced'], dir).settings.countdownStyle, 'zhSpaced');
  assert.equal(settingsCommand(['reset'], dir).settings.quotaMark, 'symbol');
  assert.equal(settingsCommand([], dir).settings.quotaMarkSpace, 'off');
  assert.equal('countdownStyle' in JSON.parse(readFileSync(path, 'utf8')), false);
  assert.equal('quotaMark' in JSON.parse(readFileSync(path, 'utf8')), false);
});

test('pi preset and custom layout commands persist, validate and reset cleanly', t => {
  const { dir, path } = setup(t);
  const pi = settingsCommand(['set', 'mode', 'pi', 'cache', 'off', 'quota', 'off'], dir);
  assert.equal(pi.settings.mode, 'pi');
  assert.equal(pi.settings.cache, 'off');
  assert.equal(pi.settings.quota, 'off');
  assert.equal(pi.settings.layout, undefined);

  const custom = settingsCommand(['layout', 'tokensIn,contextCompact|quota5h,model,effort'], dir);
  assert.deepEqual(custom.settings.layout, [{ left: ['tokensIn', 'contextCompact'], right: ['quota5h', 'model', 'effort'] }]);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).layout, custom.settings.layout);

  assert.throws(() => settingsCommand(['layout', 'notARealBlock|modelShort'], dir));
  assert.throws(() => settingsCommand(['set', 'layout', 'missingPipe'], dir));

  const cleared = settingsCommand(['layout', 'default'], dir);
  assert.equal(cleared.settings.layout, undefined);
  assert.equal('layout' in JSON.parse(readFileSync(path, 'utf8')), false);
});

test('default install registers /capsule-guide skill without creating .codex; --no-skill skips skill', t => {
  const { home, dir, path } = setup(t);
  const targetSkill = skillPath(home);
  assert.equal(existsSync(targetSkill), true);
  assert.equal(existsSync(join(home, '.codex')), false);
  assert.equal(existsSync(join(dir, 'settings.mjs')), true);
  assert.match(readFileSync(targetSkill, 'utf8'), /<!-- agy-capsule-cli: managed skill -->/);
  assert.match(readFileSync(targetSkill, 'utf8'), /^name: capsule-guide$/m);

  // Re-install succeeds (owned by us)
  const msg = configure('install', { home });
  assert.match(msg, /\/capsule-guide skill/);

  // Uninstall keeps display preferences and skill
  settingsCommand(['set', 'cache', 'off'], dir);
  configure('uninstall', { home });
  assert.equal(existsSync(join(dir, 'settings.mjs')), false);
  assert.equal(JSON.parse(readFileSync(path)).cache, 'off');
  assert.equal(existsSync(targetSkill), true);
  assert.throws(() => settingsCommand(['show'], dir), /not installed/);

  // --no-skill install leaves skill directories alone
  const homeNoSkill = mkdtempSync(join(tmpdir(), 'capsule noskill '));
  t.after(() => rmSync(homeNoSkill, { recursive: true, force: true }));
  const noSkillMsg = configure('install', { home: homeNoSkill, withSkill: false });
  assert.match(noSkillMsg, /without agent skill/);
  assert.equal(existsSync(skillPath(homeNoSkill)), false);
});

test('an unrelated capsule-guide skill blocks default install and stays untouched with --no-skill', t => {
  const home = mkdtempSync(join(tmpdir(), 'capsule conflict '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const targetSkill = skillPath(home);
  mkdirSync(join(home, '.gemini', 'skills', 'capsule-guide'), { recursive: true });
  writeFileSync(targetSkill, 'someone else owns this skill');

  // Default install refuses to overwrite unrelated skill
  assert.throws(() => configure('install', { home }), /not overwritten/);
  assert.equal(readFileSync(targetSkill, 'utf8'), 'someone else owns this skill');

  // --no-skill skips skill check and leaves unrelated skill untouched
  configure('install', { home, withSkill: false });
  assert.equal(readFileSync(targetSkill, 'utf8'), 'someone else owns this skill');
});

test('install CLI argument parsing handles default skill, --no-skill, uninstall, help and invalid options', () => {
  assert.deepEqual(parseArgs([]), { action: 'install', withSkill: true });
  assert.deepEqual(parseArgs(['install']), { action: 'install', withSkill: true });
  assert.deepEqual(parseArgs(['--no-skill']), { action: 'install', withSkill: false });
  assert.deepEqual(parseArgs(['install', '--no-skill']), { action: 'install', withSkill: false });
  assert.deepEqual(parseArgs(['uninstall']), { action: 'uninstall', withSkill: true });
  assert.deepEqual(parseArgs(['--help']), { action: 'help', withSkill: true });
  assert.throws(() => parseArgs(['uninstall', '--no-skill']));
  assert.throws(() => parseArgs(['uninstall', '--with-skill']));
  assert.throws(() => parseArgs(['--bogus']));
  assert.throws(() => parseArgs(['unknown']));
});
