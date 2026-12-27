// Makes the moving picture at the top of the README, docs/media/loop-studio.webp, and its still, studio.webp: the phone on its stand turns its pages, and the
// colour around it follows. Run tools/front.mjs and tools/front.py first, they make the parts: node tools/studio.mjs
// Needs a Chromium browser, img2webp and cwebp.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { ROOT, openBrowser } from '../tests/browser/deck.mjs';

const uri = (path, type = 'png') => `data:image/${type};base64,${readFileSync(ROOT + path).toString('base64')}`;
const WIDE = 1280, HIGH = 640, k = 900 / 1140, left = WIDE / 2 - 765 * k, top = 44;      // in the picture the phone is 1140 wide and its middle is at 765
// what is shown: file, colour, and where it comes from: a page from the right (1) or the left (-1), or it fades (0)
const SHOW = [['apps', '#ffb84a', 0], ['stand-lyrics', '#ff8a5c', 1], ['stand-agents', '#c4b1f5', 1], ['stand-tasks', '#8fd3a4', -1], ['stand-live', '#ff5d50', 0], ['clock', '#9fb0ff', 0]];
const STAY = 1580, FRAME = 42;

const browser = await openBrowser({ flat: true }), folder = mkdtempSync(tmpdir() + '/dekko-');
const tab = await (await browser.newContext({ viewport: { width: WIDE, height: HIGH } })).newPage();
await tab.setContent(`<style>body{margin:0;overflow:hidden}body>*{position:absolute}#body{left:${left}px;top:${top}px;width:${1536 * k}px}
  #wire{left:0;top:${top + 263 * k}px;width:${left + 1}px;height:${42 * k}px;background:url(${uri('site/front/wire.webp', 'webp')}) 0 0/100% 100%}
  #glass{left:${left + 252 * k}px;top:${top + 40 * k}px;width:${1033 * k}px;height:${462 * k}px;border-radius:${24 * k}px;overflow:hidden;background:#000}#glass img{position:absolute;inset:0;width:100%;height:100%}</style>
  <i id="wire"></i><img id="body" src="${uri('build/front/body.png')}"><div id="glass">${SHOW.map(([name]) => `<img src="${uri(`build/front/${name}.png`)}">`).join('')}</div>`);
await tab.evaluate(() => Promise.all([...document.images].map((one) => one.decode())));

/** The picture `much` of the way from one page to the next. */
const draw = (from, to, much) => tab.evaluate(([from, to, much, SHOW]) => {
  const m = 1 - (1 - much) ** 3.2, way = SHOW[to][2], mix = (at) => Math.round(parseInt(SHOW[from][1].slice(at, at + 2), 16) * (1 - m) + parseInt(SHOW[to][1].slice(at, at + 2), 16) * m);
  document.body.style.background = `rgb(${[1, 3, 5].map(mix)})`;
  [...document.querySelectorAll('#glass img')].forEach(({ style }, i) => {
    style.opacity = i === to ? (way ? 1 : m) : i === from ? 1 : 0;
    style.zIndex = i === to ? 2 : 1;
    style.transform = way && i === to ? `translateX(${way * (1 - m) * 100}%)` : way && i === from ? `translateX(${-way * m * 100}%)` : '';
  });
}, [from, to, much, SHOW]);

const frames = [];
async function take(ms) { const path = `${folder}/${frames.length}.png`; await tab.screenshot({ path }); frames.push('-lossy', '-q', '72', '-m', '6', '-d', String(ms), path); }
for (let at = 0; at < SHOW.length; at++) {
  const next = (at + 1) % SHOW.length, steps = SHOW[next][2] ? 13 : 8;
  await draw(at, at, 1);
  await take(STAY - steps * FRAME);
  for (let step = 1; step <= steps; step++) { await draw(at, next, step / (steps + 1)); await take(FRAME); }
}
await browser.close();
execFileSync('img2webp', ['-loop', '0', ...frames, '-o', ROOT + 'docs/media/loop-studio.webp'], { stdio: 'ignore' });
execFileSync('cwebp', ['-quiet', '-metadata', 'none', '-m', '6', '-q', '86', `${folder}/0.png`, '-o', ROOT + 'docs/media/studio.webp']);
rmSync(folder, { recursive: true });
