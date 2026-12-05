// Build docs/render.js from cli/render.mjs. The configurator loads it as a
// plain <script>, so the page also works when opened straight from disk
// (browsers refuse ES module imports on file:// pages).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SOURCE = new URL('../cli/render.mjs', import.meta.url);
export const TARGET = new URL('../docs/render.js', import.meta.url);

export function buildBrowserRender(source) {
  if (/^\s*(?:import|export\s+(?:\*|\{|default))/m.test(source)) {
    throw new Error('render.mjs must only use `export const` / `export function` and no imports');
  }
  const names = [...source.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]);
  const body = source.replace(/^export (const|function) /gm, '$1 ');
  return [
    '// Generated from cli/render.mjs by `npm run sync-docs`. Do not edit.',
    '(() => {',
    body.trimEnd(),
    `window.CapsuleRender = Object.freeze({ ${names.join(', ')} });`,
    '})();',
    '',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  writeFileSync(TARGET, buildBrowserRender(readFileSync(SOURCE, 'utf8')));
  console.log(`Wrote ${fileURLToPath(TARGET)}`);
}
