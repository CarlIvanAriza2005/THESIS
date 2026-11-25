// Renders Graphviz .dot files to 2048-px-wide black-and-white PNGs and checks the print rule
// (2026-11-25): printed 6.5 in wide, the smallest text must be 8 pt or larger and the figure
// 8.5 in tall or less. Exits with code 1 if any figure breaks the rule (split it, do not shrink it).
//   node docs/figures/render.mjs docs/figures/*.dot --graphviz <dir of @hpcc-js/wasm-graphviz>
// Layout: Graphviz (dot engine) compiled to WebAssembly, @hpcc-js/wasm-graphviz@1.6.1, so no system
// install is needed; install it anywhere outside the repo and pass its folder. The SVG is rasterized
// by the frontend's Playwright (Microsoft Edge) with the installed Arial font, scaled to exactly
// 2048 px wide. With Graphviz installed, the same sources render with: dot -Tsvg file.dot
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const at = args.indexOf('--graphviz');
const sources = args.filter((a, i) => a.endsWith('.dot') && i !== at + 1);
if (!sources.length || at === -1) throw new Error('Usage: render.mjs <file.dot>... --graphviz <dir of @hpcc-js/wasm-graphviz>');
const WIDTH = 2048, PRINT_WIDTH_IN = 6.5, MIN_PT = 8, MAX_HEIGHT_IN = 8.5;
const { Graphviz } = await import(pathToFileURL(resolve(args[at + 1], 'dist/index.js')).href);
const { chromium } = await import(new URL('../../frontend/node_modules/@playwright/test/index.mjs', import.meta.url));
const graphviz = await Graphviz.load();
const browser = await chromium.launch({ channel: 'msedge' });
let failed = 0;
try {
  for (const source of sources) {
    const svg = graphviz.dot(readFileSync(source, 'utf8'), 'svg');
    const [, w, h] = svg.match(/<svg width="([\d.]+)pt" height="([\d.]+)pt"/).map(Number);
    const smallest = Math.min(...[...svg.matchAll(/font-size="([\d.]+)"/g)].map(m => Number(m[1])));
    const printedPt = smallest * PRINT_WIDTH_IN * 72 / w, printedHeightIn = PRINT_WIDTH_IN * h / w;
    const height = Math.ceil(WIDTH * h / w);
    const page = await browser.newPage({ viewport: { width: WIDTH, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">${svg.replace(/<svg width="[\d.]+pt" height="[\d.]+pt"/, `<svg width="${WIDTH}" height="${height}"`)}</body></html>`);
    const out = source.replace(/\.dot$/, '.png');
    writeFileSync(out, await page.locator('svg').screenshot());
    await page.close();
    const ok = printedPt >= MIN_PT && printedHeightIn <= MAX_HEIGHT_IN;
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${out}: ${WIDTH} x ${height} px; printed ${PRINT_WIDTH_IN} x ${printedHeightIn.toFixed(2)} in, smallest text ${printedPt.toFixed(1)} pt`);
  }
} finally { await browser.close(); }
if (failed) { console.error(`${failed} figure(s) break the print rule (text >= ${MIN_PT} pt, height <= ${MAX_HEIGHT_IN} in at ${PRINT_WIDTH_IN} in wide): split them.`); process.exit(1); }
