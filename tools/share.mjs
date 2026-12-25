// Makes the pictures that go with a link to a page of the website, from the opening of that page: node tools/share.mjs [address ...]
//
// Without an address: all pages that have no picture yet. With "all": every page. "/" also makes docs/media/social-preview.png, the one for GitHub.
// Needs a Chromium browser and ffmpeg.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { ROOT, moveClock, openBrowser } from '../tests/browser/deck.mjs';
import { serveWebsite } from '../tests/browser/website.mjs';

const OUT = ROOT + 'docs/media/share/', site = await serveWebsite('site-share');
mkdirSync(OUT, { recursive: true });
const pages = [...readFileSync(site.folder + 'sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map((found) => found[1]);
const nameOf = (address) => { const [kind, one] = address.split('/').filter(Boolean); return !kind ? 'index' : !one ? kind : kind === 'phones' ? 'phone-' + one : one; };
const asked = process.argv.slice(2), wanted = asked.length && asked[0] !== 'all' ? asked : pages.filter((page) => asked[0] === 'all' || !existsSync(`${OUT}${nameOf(page)}.jpg`));

const LOOK = `
  #head nav, #head .button, #head .menu, .opening .lead, .opening .acts, .under, .contents, #find, #told, #tag, #note, .small, #head::before { display: none !important; }
  html { overflow: hidden; } ::-webkit-scrollbar { display: none; }
  #head { padding: 34px 48px !important; background: none !important; -webkit-mask-image: none !important; mask-image: none !important; } #head .logo, #head a { font-size: 34px !important; } #head img, #head svg { width: 50px !important; height: 50px !important; }
  .opening { height: 630px !important; min-height: 0 !important; padding: 0 48px !important; display: flex !important; flex-direction: column; justify-content: center; }
  h1 { margin: 34px 0 0 !important; max-width: var(--room, 560px) !important; width: auto !important; font-size: var(--big, 88px) !important; line-height: .93 !important; }
  .opening::after, #top::after { content: "dekko.aroice.in"; position: absolute; left: 48px; bottom: 34px; font-size: 25px; }
  #top { min-height: 100svh !important; padding: 0 48px !important; } #top .words { position: static !important; padding: 118px 0 0 !important; } #top h1 { --room: 700px; --big: 122px !important; margin: 0 !important; } #top ~ section { visibility: hidden; }
  .scene canvas { -webkit-mask-image: none !important; mask-image: none !important; } .opening:has([data-shape="chain"]) h1 { --room: 480px; }
  .opening.photo { justify-content: flex-start; } .opening.photo h1 { --room: none; margin-top: 128px !important; white-space: nowrap; } .opening.photo::after { bottom: auto; top: 46px; left: auto; right: 48px; z-index: 30; }
  .write form { display: none !important; } .write #paper { top: 315px !important; height: 490px !important; }
  .tour :is(p, h2, dl, ul, a) { visibility: hidden; } .tour h1 { margin-top: 150px !important; }`;

async function take(browser, address, file = '') {
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, reducedMotion: 'no-preference' }), tab = await context.newPage(), name = nameOf(address), kept = Boolean(file);
  file ||= `${ROOT}build/share-${name}.png`;
  if (kept) await tab.setViewportSize({ width: 1280, height: 640 });      // GitHub wants it wider
  tab.on('pageerror', (error) => console.error(address, String(error)));
  await moveClock(context, new Date(2026, 11, 25, 10, 9));      // the same on every picture
  await tab.goto(site.address + address);
  await tab.addStyleTag({ content: LOOK });
  await tab.evaluate(async () => {
    const title = document.querySelector('h1');
    let big = 104;
    do { title.style.setProperty('--big', `${big}px`); big -= 4; } while (big > 48 && title.offsetHeight > 400);
    await document.fonts.ready;
    window.dispatchEvent(new Event('resize'));
  });
  await tab.waitForTimeout(Number(process.env.SETTLE) || 3600);
  await tab.screenshot({ path: file });
  await context.close();
  if (kept) return;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', file, '-pix_fmt', 'yuvj420p', '-huffman', 'optimal', '-q:v', '7', '-map_metadata', '-1', '-bitexact', `${OUT}${name}.jpg`], { stdio: 'inherit' });
  rmSync(file);
}
const queue = wanted.map((address) => [address]);
if (wanted.includes('/')) queue.push(['/', ROOT + 'docs/media/social-preview.png']);
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {      // a new browser now and then: with a hundred pages one gives up
    const browser = await openBrowser({ flat: true, gpu: true });
    for (let i = 0; i < 10 && queue.length; i++) await take(browser, ...queue.shift());
    await browser.close();
  }
}));
site.close();
console.log(wanted.length + ' pictures in docs/media/share');
