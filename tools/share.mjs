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

// pages about tablets show the screen of one instead of the phone
const SCREENS = { 'dekko-1-9': 'tablet-music', 'old-ipad': 'tablet-shortcuts' };

const LOOK = `
  #head nav, #head::before, .opening :is(.lead, .acts, .aside, form), .copy, #note, .tour .lead { display: none !important; } .tour section { visibility: hidden; }
  html { overflow: hidden; } ::-webkit-scrollbar { display: none; } * { transition: none !important; }
  #head { height: 118px !important; padding: 0 48px !important; } .name { font-size: 34px !important; } .name img { width: 50px; height: 50px; }
  .opening { --w: 770px !important; height: 630px !important; min-height: 0 !important; padding: 44px 48px 0 !important; } .stand { top: 52% !important; right: -38px !important; } .tour { --w: 770px !important; }
  .opening h1, .tour h1 { width: auto !important; max-width: 480px !important; font-size: var(--big, 88px) !important; line-height: .92 !important; }
  h1.sign { top: 106px !important; font-size: 102px !important; }
  .land #top { height: 100vh; padding: 0 !important; } .land #top :is(.lead, .acts, .why), #pick, .land::after { display: none !important; }
  .land h1 { position: absolute; z-index: 2; left: 0; top: 50px; width: 100%; font-size: 76px !important; } .land h1 span { display: inline !important; }
  .land #set { --p: 1264px; position: absolute; left: calc(50vw - 630px); top: 146px; margin: 0 !important; }
  .land #head { position: fixed; top: auto !important; bottom: 0; padding: 26px 36px !important; background: none !important; }
  .tour header { margin-left: 48px !important; padding: 0 !important; height: 630px; display: flex; align-items: center; }
  body::after { content: "dekko.aroice.in"; position: fixed; z-index: 9; left: 48px; bottom: 32px; font-size: 25px; }
  .day .morning { height: 630px !important; } .day .say { padding: 122px 48px 0 !important; } .day :is(.lead, .acts) { display: none !important; } .day h1 { max-width: 800px !important; font-size: 84px !important; } .day .morning img { inset: auto -40px -46px auto !important; width: 1240px !important; } body.day::after { color: #f1eee6; }
  body.try::after { content: "dekko.aroice.in/try"; }
  .write .opening { display: flex !important; } .write #paper { top: 315px !important; height: 530px !important; } .held { background: radial-gradient(circle at 75% 46%, #4a4a45, #2b2b28 24%, #0b0b0b 56%) !important; }`;

async function take(browser, address, file = '') {
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, reducedMotion: 'no-preference' }), tab = await context.newPage(), name = nameOf(address), kept = Boolean(file);
  file ||= `${ROOT}build/share-${name}.png`;
  if (kept) await tab.setViewportSize({ width: 1280, height: 640 });      // GitHub wants it wider
  tab.on('pageerror', (error) => console.error(address, String(error)));
  await moveClock(context, new Date(2026, 11, 25, 10, 9));      // the same on every picture
  await tab.goto(site.address + address);
  await tab.addStyleTag({ content: LOOK });
  if (SCREENS[name]) await tab.evaluate(async (screen) => {
    const picture = new Image();
    picture.src = `/media/${screen}.webp`;
    picture.style.cssText = 'position:absolute;z-index:4;right:-60px;top:70px;width:680px;border-radius:26px;box-shadow:0 34px 60px -24px #0007';
    await picture.decode();
    document.querySelector('.stand').style.visibility = 'hidden';
    document.querySelector('.opening').append(picture);
  }, SCREENS[name]);
  await tab.evaluate(async () => {
    const title = document.querySelector('h1');
    let big = 108;
    do { title.style.setProperty('--big', `${big}px`); big -= 3; } while (big > 46 && (title.offsetHeight > 330 || title.scrollWidth > 481));
    await document.fonts.ready;
    window.dispatchEvent(new Event('resize'));
  });
  if (await tab.locator('iframe#demo').count()) await tab.locator('body.ready').waitFor();
  await tab.waitForTimeout(Number(process.env.SETTLE) || 900);
  await tab.screenshot({ path: file });
  await context.close();
  if (kept) return;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', file, '-pix_fmt', 'yuvj420p', '-huffman', 'optimal', '-q:v', '5', '-map_metadata', '-1', '-bitexact', `${OUT}${name}.jpg`], { stdio: 'inherit' });
  rmSync(file);
}
const queue = wanted.map((address) => [address]);
if (wanted.includes('/')) queue.push(['/', ROOT + 'docs/media/social-preview.png']);
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) {      // a new browser now and then: with a hundred pages one gives up
    const browser = await openBrowser({ flat: true });
    for (let i = 0; i < 10 && queue.length; i++) await take(browser, ...queue.shift());
    await browser.close();
  }
}));
site.close();
console.log(wanted.length + ' pictures in docs/media/share');
