import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const functions = ['removeBlockFromLayout', 'returnBlockToPool', 'poolDropBefore', 'wirePoolDrop'].map(name => {
  const start = script.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `Missing ${name}`);
  return script.slice(start, script.indexOf('\nfunction ', start + 1));
}).join('\n');

function fixture(rectangles = [
  ['context', 0, 0, 100, 28],
  ['shortcuts', 108, 0, 140, 28],
]) {
  const chips = rectangles.map(([g, left, top, width, height]) => ({
    dataset: { poolBlock: g },
    getBoundingClientRect: () => ({ left, top, width, bottom: top + height }),
    classList: { add() {} },
  }));
  const handlers = {};
  const pool = {
    querySelectorAll: () => chips,
    addEventListener: (type, callback) => { handlers[type] = callback; },
    classList: { add() {} },
    contains: el => chips.includes(el),
  };
  let updates = 0;
  const ctx = vm.createContext({
    state: { layout: [{ left: [{ g: 'tokens', v: 'out' }, { g: 'cache', v: 'compact' }], right: [] }] },
    poolOrder: ['tokens', 'context', 'cache', 'shortcuts'],
    poolVariant: {}, poolReturned: null,
    dragData: { item: { g: 'tokens', v: 'out' }, source: 'editor' },
    document: { getElementById: () => pool },
    clearDropIndicators() {}, removeSlot() {},
    finishDrag() { ctx.dragData = null; },
    syncUI() { updates++; },
  });
  vm.runInContext(functions + '\nwirePoolDrop();', ctx);
  return {
    ctx, chips,
    drop(x, y) { handlers.drop({ clientX: x, clientY: y, preventDefault() {} }); },
    updates: () => updates,
  };
}

test('returning a block follows the release point, preserves other pool items and keeps its style', () => {
  const f = fixture();
  f.drop(110, 14);
  const used = new Set(f.ctx.state.layout.flatMap(row => [...row.left, ...row.right].map(it => it.g)));
  assert.deepEqual(f.ctx.poolOrder.filter(g => !used.has(g)), ['context', 'tokens', 'shortcuts']);
  assert.equal(f.ctx.poolVariant.tokens, 'out');
  assert.equal(f.ctx.poolReturned, 'tokens');
  assert.equal(f.ctx.dragData, null);
  assert.equal(f.updates(), 1);
  assert.deepEqual(f.ctx.state.layout[0].left.map(it => it.g), ['cache']);
});

test('empty pool, beginning and end drops have predictable insertion points', () => {
  const first = fixture();
  first.drop(0, 14);
  assert.equal(first.ctx.poolOrder[0], 'tokens');
  const last = fixture();
  last.drop(300, 14);
  assert.equal(last.ctx.poolOrder.at(-1), 'tokens');
  const empty = fixture([]);
  empty.drop(0, 0);
  assert.equal(empty.ctx.poolOrder.at(-1), 'tokens');
});

test('drop targeting follows wrapped rows instead of jumping back to an earlier row', () => {
  const { ctx } = fixture([
    ['context', 0, 0, 100, 28],
    ['shortcuts', 0, 34, 140, 28],
  ]);
  assert.equal(ctx.poolDropBefore(20, 45).dataset.poolBlock, 'shortcuts');
  assert.equal(ctx.poolDropBefore(160, 45), null);
  assert.equal(ctx.poolDropBefore(160, 30).dataset.poolBlock, 'shortcuts');
});

test('double-click return appends once and removing a different block keeps the chosen order', () => {
  const { ctx } = fixture();
  ctx.returnBlockToPool({ g: 'tokens', v: 'out' });
  ctx.returnBlockToPool({ g: 'cache', v: 'compact' }, 'context');
  assert.deepEqual(ctx.poolOrder, ['cache', 'context', 'shortcuts', 'tokens']);
  ctx.returnBlockToPool({ g: 'tokens', v: 'out' });
  assert.deepEqual(ctx.poolOrder, ['cache', 'context', 'shortcuts', 'tokens']);
  assert.equal(ctx.poolVariant.cache, 'compact');
});

test('a cancelled or pool-origin drag does not remove any statusline block', () => {
  for (const dragData of [null, { source: 'pool', item: { g: 'context', v: 'full' } }]) {
    const f = fixture();
    f.ctx.dragData = dragData;
    f.drop(10, 14);
    assert.equal(f.updates(), 0);
    assert.deepEqual(f.ctx.state.layout[0].left.map(it => it.g), ['tokens', 'cache']);
  }
});
