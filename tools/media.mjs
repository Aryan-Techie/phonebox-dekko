// Makes every picture and video in docs/media from the demo, so nothing in them is real: node tools/media.mjs [name ...]
//
// Videos are recorded in slow motion. Every clock in the page runs SLOW times slower while screenshots are taken as fast
// as they come, each with its time. Played back at normal speed that gives even, sharp frames on any computer.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ROOT, buildDemo, openBrowser, openDeck } from '../tests/browser/deck.mjs';

const OUT = ROOT + 'docs/media/', WORK = ROOT + 'build/media/';
const TIME = '2026-09-15T10:09:00', SLOW = 5, FPS = 30;
const tool = (name, ...words) => execFileSync(name, words.map(String), { stdio: ['ignore', 'ignore', 'pipe'] });
const ffmpeg = (...words) => tool('ffmpeg', '-loglevel', 'error', '-y', ...words);
const webp = (name) => tool('cwebp', '-quiet', '-metadata', 'none', '-q', 90, `${WORK}${name}.png`, '-o', `${OUT}${name}.webp`);

// ---- stills: the bare screen, 780x360 at three times the pixels

const layer = (name) => async (deck) => { await deck.mac('go', name); await deck.wait(1300); };
const STILLS = {
  shortcuts: ['shortcuts'],
  tasks: ['tasks'],
  music: ['music'],
  controls: ['shortcuts', layer('controls')],
  standby: ['shortcuts', layer('standby')],
  lyrics: ['music', async (deck) => { await deck.press(await deck.frame('music'), '#toggle'); await deck.wait(1500); }],
  'task-menu': ['tasks', async (deck) => { await deck.press(await deck.frame('tasks'), '.task[data-n="4"] h2', 650); await deck.wait(700); }],
  popup: ['shortcuts', async (deck) => { await deck.mac('finishSession'); await deck.wait(1500); }],
  'popup-open': ['shortcuts', async (deck) => {
    await deck.mac('announceMeeting');
    await deck.wait(1500);
    await deck.press(await deck.frame('shortcuts'), '#popup');
    await deck.wait(900);
  }],
};

async function still(browser, name) {
  const [page, prepare] = STILLS[name];
  const deck = await openDeck(browser, { page, scale: 3, time: TIME });
  if (prepare) await prepare(deck);
  await deck.wait(400);
  await deck.tab.screenshot({ path: `${WORK}${name}.png` });
  await deck.close();
  webp(name);
}

// ---- videos

const SCENES = {
  apps: { page: 'shortcuts', line: 'Open, hide and quit your apps', async play(d) {
    const page = await d.frame('shortcuts');
    await d.rest(500);
    await d.touch(page, '.app[data-id="terminal"]');
    await d.rest(1200);
    await d.touch(page, '.app[data-id="reader"]');
    await d.rest(1200);
    await d.touch(page, '.app[data-id="mail"]', 650);
    await d.rest(1100);
  } },
  pages: { page: 'shortcuts', line: 'Swipe between pages', async play(d) {
    await d.rest(500);
    await d.slide([600, 300], [330, 304]);
    await d.rest(1100);
    await d.slide([250, 336], [520, 334]);
    await d.rest(900);
    await d.slide([176, 300], [440, 303]);
    await d.rest(1200);
    await d.slide([560, 330], [300, 332]);
    await d.rest(800);
  } },
  layers: { page: 'shortcuts', line: 'Down for your Mac, up for Standby', async play(d) {
    await d.rest(500);
    await d.slide([462, 70], [464, 270], 380);
    await d.rest(1500);
    await d.slide([250, 290], [252, 90], 380);
    await d.rest(700);
    await d.slide([462, 290], [460, 90], 380);
    await d.rest(1700);
    await d.slide([200, 70], [202, 270], 380);
    await d.rest(800);
  } },
  volume: { page: 'shortcuts', line: 'Volume under your thumb', async play(d) {
    await d.mac('go', 'controls');
    await d.rest(700);
    d.begin();
    await d.rest(400);
    const [x, y] = await d.middle(await d.frame('controls'), '#volume');
    await d.slide([x, y], [x, y - 120], 900);
    await d.rest(300);
    await d.slide([x, y - 60], [x, y + 90], 900);
    await d.rest(400);
    await d.touch(await d.frame('controls'), '.output[data-n="2"]');
    await d.rest(900);
  } },
  lyrics: { page: 'music', line: 'Lyrics in time with the song', async play(d) {
    const page = await d.frame('music');
    await d.rest(700);
    await d.touch(page, '#toggle');
    await d.rest(2200);
    const now = Number(await page.locator('.line.near-0').getAttribute('data-i'));
    await d.touch(page, `.line[data-i="${now + 3}"]`);
    await d.rest(2400);
  } },
  tasks: { page: 'tasks', line: 'Hold a task to move it', async play(d) {
    const page = await d.frame('tasks');
    await d.rest(600);
    await d.touch(page, '.task[data-n="4"] h2', 650);
    await d.rest(1000);
    await d.touch(page, '.choice[data-move="tomorrow"]');
    await d.rest(1100);
    await d.touch(page, '.task[data-n="1"] .tick');
    await d.rest(5900);
  } },
  popup: { page: 'music', line: 'Know when your AI session is done', async play(d) {
    await d.rest(500);
    await d.mac('finishSession');
    await d.rest(1700);
    const page = await d.frame('music');
    await d.touch(page, '#popup');
    await d.rest(1900);
    const [x, y] = await d.middle(page, '#popup');
    await d.slide([x, y], [x + 230, y], 260);
    await d.rest(900);
  } },
  standby: { page: 'shortcuts', line: 'Lock the Mac, and the phone is a clock', async play(d) {
    await d.rest(900);
    await d.mac('lock', true);
    await d.rest(2900);
  } },
};
// the overview: scene and how many of its seconds to use, from its start
const OVERVIEW = [['title', 2.4], ['apps', 5], ['pages', 5.6], ['layers', 7], ['lyrics', 6.2], ['tasks', 9.2], ['popup', 6], ['standby', 3.8], ['end', 3]];

/** Clocks, timers and CSS all run slower by the same amount. */
function slowClock([epoch, offset, slow]) {
  const Real = Date, now = () => Math.round(epoch + offset + (Real.now() - epoch) / slow);
  Date = class extends Real { constructor(...args) { super(...(args.length ? args : [now()])); } static now() { return now(); } };
  for (const name of ['setTimeout', 'setInterval']) {
    const real = window[name];
    window[name] = (fn, ms = 0, ...args) => real(fn, ms * slow, ...args);
  }
}

async function record(browser, name) {
  const scene = SCENES[name], epoch = Date.now();
  const deck = await openDeck(browser, { page: scene.page, width: 960, height: 540, scale: 2, look: 'stage',
    init: [slowClock, [epoch, new Date(TIME) - epoch, SLOW]] });
  const { tab } = deck, cdp = await deck.context.newCDPSession(tab);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
  await tab.evaluate((line) => {
    const caption = document.createElement('p'), finger = document.createElement('div');
    caption.textContent = line;
    caption.style.cssText = 'position:fixed;left:0;right:0;top:468px;margin:0;text-align:center;font-size:27px;font-weight:600;letter-spacing:-.01em';
    finger.id = 'finger';
    finger.style.cssText = 'position:fixed;left:-20px;top:-20px;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.34);box-shadow:0 0 0 1.5px rgba(255,255,255,.5),0 2px 10px rgba(0,0,0,.4);opacity:0;pointer-events:none;transition:opacity .15s';
    document.body.append(caption, finger);
  }, scene.line);
  const origin = await tab.evaluate(() => { const box = document.querySelector('#screen').getBoundingClientRect(); return [box.left, box.top]; });
  const finger = (x, y, on) => tab.evaluate(([left, top, shown]) => {
    const node = document.querySelector('#finger');
    if (left != null) node.style.transform = `translate(${left}px, ${top}px)`;
    node.style.opacity = shown ? 1 : 0;
  }, [x, y, on]);
  const input = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const wait = (ms) => new Promise((done) => setTimeout(done, ms * SLOW));

  const frames = [];
  let recording = false, began = 0;
  const director = {
    frame: deck.frame, mac: deck.mac,
    /** The middle of a thing, in the screen's px. */
    middle: async (...what) => (await deck.middle(...what)).map((value, k) => value - origin[k]),
    rest: wait,
    begin() { frames.length = 0; began = Date.now(); recording = true; },
    async touch(frame, selector, hold = 90) {
      const [x, y] = await deck.middle(frame, selector);
      await finger(x, y, true);
      await wait(120);
      await input('touchStart', x, y);
      await wait(hold);
      await input('touchEnd');
      await finger(null, null, false);
    },
    /** In the screen's own px. Starts slow and lets go in full movement, as a thumb does. */
    async slide(from, to, ms = 240) {
      const place = (t) => [0, 1].map((k) => origin[k] + from[k] + (to[k] - from[k]) * t * t * (2.2 - 1.2 * t));
      await finger(...place(0), true);
      await wait(100);
      await input('touchStart', ...place(0));
      const start = Date.now();
      for (let t = 0; t < 1;) {
        t = Math.min(1, (Date.now() - start) / (ms * SLOW));
        await Promise.all([input('touchMove', ...place(t)), finger(...place(t), true)]);
        await new Promise((done) => setTimeout(done, 25));
      }
      await input('touchEnd');
      await finger(null, null, false);
    },
  };

  await deck.wait(600);
  director.begin();
  let running = true;
  const camera = (async () => {
    while (running) {
      const at = Date.now();
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true, clip: { x: 0, y: 0, width: 960, height: 540, scale: 2 } });
      if (recording) frames.push([(at + Date.now()) / 2 - began, Buffer.from(data, 'base64')]);
    }
  })();
  await scene.play(director);
  const length = (Date.now() - began) / SLOW / 1000;
  running = false;
  await camera;
  if (deck.errors.length) throw new Error(name + ': ' + deck.errors);
  await deck.close();

  // each picture of the film is the screenshot nearest to its moment
  const folder = WORK + name + '/';
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  let k = 0, worst = 0, worstAt = 0;
  for (let i = 0; i < Math.floor(length * FPS); i++) {
    const moment = i / FPS * 1000 * SLOW;
    while (k + 1 < frames.length && Math.abs(frames[k + 1][0] - moment) <= Math.abs(frames[k][0] - moment)) k++;
    const off = Math.abs(frames[k][0] - moment) / SLOW;
    if (off > worst) [worst, worstAt] = [off, i / FPS];
    writeFileSync(`${folder}${String(i).padStart(4, '0')}.jpg`, frames[k][1]);
  }
  ffmpeg('-framerate', FPS, '-i', `${folder}%04d.jpg`, '-c:v', 'libx264', '-crf', 8, '-preset', 'veryfast', '-pix_fmt', 'yuv444p', `${WORK}${name}.mkv`);
  rmSync(folder, { recursive: true, force: true });
  console.log(`${name}: ${length.toFixed(1)} s from ${frames.length} screenshots, at most ${worst.toFixed(0)} ms off (at ${worstAt.toFixed(1)} s)`);
  return worst;
}

/** The loop on the README: only the phone, without the line under it. */
function loop(name) {
  const folder = WORK + name + '/';
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder);
  ffmpeg('-i', `${WORK}${name}.mkv`, '-vf', 'crop=1752:912:84:12,scale=1168:-2:flags=lanczos', `${folder}%04d.png`);
  const pictures = readdirSync(folder).sort().map((file) => folder + file);
  tool('img2webp', '-loop', 0, '-d', Math.round(1000 / FPS), '-lossy', '-q', 70, '-m', 4, ...pictures, '-o', `${OUT}loop-${name}.webp`);
  rmSync(folder, { recursive: true });
}

// ---- cards and compositions: HTML with the stills in them

const uri = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = () => `@font-face{font-family:D;font-weight:100 900;src:url(${uri(ROOT + 'demo/roboto.woff2', 'font/woff2')})}*{box-sizing:border-box}body{margin:0;background:#0c0c0e;color:#f5f5f7;font-family:D;overflow:hidden}`;
const phone = (name, style) => `<div style="position:absolute;padding:12px;border-radius:46px;background:#050506;box-shadow:0 0 0 1.5px #44444b,0 0 0 5px #232327,0 40px 90px rgba(0,0,0,.65);${style}"><img style="display:block;width:780px;height:360px;border-radius:35px" src="${uri(WORK + name + '.png', 'image/png')}"></div>`;

const CARDS = {
  title: [960, 540, 2, () => `<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center"><b style="font-size:92px;letter-spacing:-.035em">Dekko</b><span style="font-size:30px;color:#a1a1aa">Your Mac at a glance</span></div>`],
  end: [960, 540, 2, () => `<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center;row-gap:14px"><b style="font-size:58px;letter-spacing:-.03em">A spare phone is enough</b><span style="font-size:26px;color:#a1a1aa">Dekko is an open source add-on for PhoneBox</span></div>`],
  hero: [1600, 860, 1.5, () => phone('music', 'left:34px;top:46px;transform:scale(.86);transform-origin:0 0;opacity:.96') + phone('standby', 'right:34px;top:92px;transform:scale(.86);transform-origin:100% 0') + phone('shortcuts', 'left:398px;top:418px')],
  'social-preview': [1280, 640, 1, () => `<div style="position:absolute;left:72px;top:64px"><b style="font-size:96px;line-height:1;letter-spacing:-.035em">Dekko</b><div style="margin-top:14px;font-size:34px;color:#b4b4bd">Your Mac at a glance</div></div>` + phone('standby', 'left:560px;top:72px') + phone('shortcuts', 'left:72px;top:318px;transform:scale(.92);transform-origin:0 0')],
};

async function card(browser, name) {
  const [width, height, scale, html] = CARDS[name];
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  const tab = await context.newPage();
  writeFileSync(`${WORK}${name}.html`, `<!doctype html><meta charset="utf-8"><style>${font()}</style>${html()}`);
  await tab.goto(pathToFileURL(`${WORK}${name}.html`).href);
  await tab.evaluate(() => document.fonts.load('700 20px D'));
  await tab.waitForTimeout(150);
  await tab.screenshot({ path: `${WORK}${name}.png` });
  await context.close();
  if (name === 'hero') webp(name);
  if (name === 'social-preview') ffmpeg('-i', `${WORK}${name}.png`, '-map_metadata', -1, '-pix_fmt', 'rgb24', `${OUT}${name}.png`);
}

const lengthOf = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));

function overview() {
  const fade = .45, inputs = [], filters = [];
  // a film shorter than its place here would end the whole video, so it gets no more than it has
  const parts = OVERVIEW.map(([name, seconds]) => [name, SCENES[name] ? Math.min(seconds, lengthOf(`${WORK}${name}.mkv`) - .05) : seconds]);
  parts.forEach(([name, seconds], i) => {
    inputs.push(...(SCENES[name] ? ['-i', `${WORK}${name}.mkv`] : ['-loop', 1, '-framerate', FPS, '-t', seconds, '-i', `${WORK}${name}.png`]));
    filters.push(`[${i}:v]trim=duration=${seconds},setpts=PTS-STARTPTS,fps=${FPS},scale=1920:1080,format=yuv420p,settb=AVTB[s${i}]`);
  });
  let last = 's0', at = 0;
  for (let i = 1; i < parts.length; i++) {
    at += parts[i - 1][1] - fade;
    filters.push(`[${last}][s${i}]xfade=transition=fade:duration=${fade}:offset=${at.toFixed(2)}[x${i}]`);
    last = 'x' + i;
  }
  ffmpeg(...inputs, '-filter_complex', filters.join(';'), '-map', `[${last}]`, '-map_metadata', -1, '-c:v', 'libx264', '-crf', 20, '-preset', 'slow',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}overview.mp4`);
  const planned = at + parts.at(-1)[1], length = lengthOf(`${OUT}overview.mp4`);
  console.log(`overview: ${length.toFixed(1)} s`);
  if (Math.abs(planned - length) > .5) throw new Error(`The overview should be ${planned.toFixed(1)} s long.`);
}

// ---- all of it, a few at a time

async function each(names, width, work) {
  const left = [...names];
  await Promise.all(Array.from({ length: width }, async () => { while (left.length) await work(left.shift()); }));
}

const asked = process.argv.slice(2);
const wants = (names) => names.filter((name) => !asked.length || asked.includes(name));
mkdirSync(OUT, { recursive: true });
mkdirSync(WORK, { recursive: true });
buildDemo('media');
const browser = await openBrowser({ flat: true });
await each(wants(Object.keys(STILLS)), 3, (name) => still(browser, name));
await each(wants(Object.keys(CARDS)), 2, (name) => card(browser, name));
await browser.close();
// a browser of its own per film, and only two at once: more would stutter
const films = wants(Object.keys(SCENES));
await each(films, 2, async (name) => {
  for (let take = 1; ; take++) {
    const own = await openBrowser({ flat: true });
    try {
      if (await record(own, name) < 80) return;
    } finally { await own.close(); }
    if (take === 4) throw new Error(`${name} stutters. Close what keeps this Mac busy and film it again.`);
  }
});
films.forEach(loop);
if (wants(['overview']).length) overview();
