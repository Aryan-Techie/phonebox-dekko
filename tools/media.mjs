// Makes every picture and video in docs/media from the demo, so nothing in them is real (the photos in tools/scenes show a real phone, with a green screen): node tools/media.mjs [name ...]
//
// Videos are recorded in slow motion. Every clock in the page runs SLOW times slower while screenshots are taken as fast
// as they come, each with its time. Played back at normal speed that gives even, sharp frames on any computer.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { ROOT, buildPictures, openBrowser, openDeck } from '../tests/browser/deck.mjs';

const OUT = ROOT + 'docs/media/', WORK = ROOT + 'build/media/';
const THEMES = JSON.parse(readFileSync(ROOT + 'pages/shared/themes.json', 'utf8'));
const TIME = '2026-09-15T10:09:00', SLOW = 5, FPS = 30;
const tool = (name, ...words) => execFileSync(name, words.map(String), { stdio: ['ignore', 'ignore', 'pipe'] });
const ffmpeg = (...words) => tool('ffmpeg', '-loglevel', 'error', '-y', ...words);
const webp = (name) => tool('cwebp', '-quiet', '-metadata', 'none', '-q', 90, `${WORK}${name}.png`, '-o', `${OUT}${name}.webp`);

// ---- stills: the bare screen, 780x360 at three times the pixels

// Real lyrics belong to their writers. In the pictures the lines say what the page does instead (tools/pictures.json).
const middle = (deck) => deck.mac('run', 'seek', 61000);      // here one of them says "This line is playing now"
const layer = (name) => async (deck) => { await deck.mac('go', name); await deck.wait(1300); };
const STILLS = {
  shortcuts: ['shortcuts'],
  tasks: ['tasks'],
  music: ['music'],
  controls: ['shortcuts', layer('controls')],
  standby: ['shortcuts', async (deck) => { await deck.mac('run', 'play'); await layer('standby')(deck); }],
  lyrics: ['music', async (deck) => { await middle(deck); await deck.press(await deck.frame('music'), '#toggle'); await deck.wait(1500); }],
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
  // the one on the photo: without a line and a finger, and it ends as it starts
  desk: { page: 'shortcuts', async play(d) {
    await d.rest(1100);
    await d.touch(await d.frame('shortcuts'), '.app[data-id="youtube-music"]');
    await d.rest(700);
    await d.slide([600, 300], [330, 304]);
    await d.rest(2500);
    await d.slide([176, 300], [440, 303]);
    await d.rest(900);
    await d.slide([462, 290], [460, 90], 380);
    await d.rest(2500);
    await d.slide([200, 70], [202, 270], 380);
    await d.rest(1100);
  } },
  apps: { page: 'shortcuts', line: 'Open, hide and quit your apps', async play(d) {
    const page = await d.frame('shortcuts');
    await d.rest(500);
    await d.touch(page, '.app[data-id="telegram"]');
    await d.rest(1200);
    await d.touch(page, '.app[data-id="figma"]');
    await d.rest(1200);
    await d.touch(page, '.app[data-id="whatsapp"]', 650);
    await d.rest(1100);
  } },
  layers: { page: 'shortcuts', line: 'Down for controls, up for Standby', async play(d) {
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
    await middle(d);
    await d.rest(1200);
    d.begin();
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
  commands: { page: 'shortcuts', line: 'Run a command, see how it went', async play(d) {
    const page = await d.frame('shortcuts');
    await d.rest(600);
    await d.touch(page, '.app[data-id="publish"]');
    await d.rest(4300);
  } },
  themes: { page: 'shortcuts', line: 'Wears the colours of your desktop', async play(d) {
    await d.rest(900);
    for (const name of ['tokyo-night', 'gruvbox', 'rose-pine', 'latte']) {
      await d.mac('push', 'theme', THEMES[name]);
      await d.rest(1000);
    }
    await d.mac('push', 'theme', false);
    await d.rest(700);
  } },
  standby: { page: 'shortcuts', line: 'Lock the computer, and the phone is a clock', async play(d) {
    await d.rest(900);
    await d.mac('lock', true);
    await d.rest(2900);
  } },
};
// the overview: scene and how many of its seconds to use, from its start
const OVERVIEW = [['title', 2.4], ['desk', 6.4], ['apps', 5], ['layers', 7], ['lyrics', 6.2], ['tasks', 9.2], ['commands', 4.8], ['popup', 6], ['themes', 5.4], ['standby', 3.8], ['end', 3]];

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
    caption.textContent = line || '';
    finger.hidden = !line;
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
function loop(name, from = name, cut = 'crop=1752:912:84:12,scale=1168:-2:flags=lanczos', quality = 70) {
  const folder = WORK + name + '/';
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder);
  ffmpeg('-i', `${WORK}${from}.mkv`, '-vf', cut, `${folder}%04d.png`);
  const pictures = readdirSync(folder).sort().map((file) => folder + file);
  tool('img2webp', '-loop', 0, '-d', Math.round(1000 / FPS), '-lossy', '-q', quality, '-m', 4, ...pictures, '-o', `${OUT}loop-${name}.webp`);
  rmSync(folder, { recursive: true });
}

// ---- cards and compositions: HTML with the stills in them

const uri = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = () => `@font-face{font-family:D;font-weight:100 900;src:url(${uri(ROOT + 'demo/roboto.woff2', 'font/woff2')})}*{box-sizing:border-box}body{margin:0;background:#0c0c0e;color:#f5f5f7;font-family:D;overflow:hidden}`;
const phone = (name, style) => `<div style="position:absolute;padding:12px;border-radius:46px;background:#050506;box-shadow:0 0 0 1.5px #44444b,0 0 0 5px #232327,0 40px 90px rgba(0,0,0,.65);${style}"><img style="display:block;width:780px;height:360px;border-radius:35px" src="${uri(WORK + name + '.png', 'image/png')}"></div>`;

const logo = (size, style) => `<img style="display:block;width:${size}px;${style}" src="${uri(ROOT + 'docs/media/logo.png', 'image/png')}">`;

const CARDS = {
  title: [960, 540, 2, () => `<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center">${logo(120, 'margin:0 auto 10px')}<b style="font-size:92px;letter-spacing:-.035em">Dekko</b><span style="font-size:30px;color:#a1a1aa">Your computer at a glance</span></div>`],
  end: [960, 540, 2, () => `<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center;row-gap:14px"><b style="font-size:58px;letter-spacing:-.03em">A spare phone is enough</b><span style="font-size:26px;color:#a1a1aa">Dekko is an open source add-on for PhoneBox</span></div>`],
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
}

/** The settings page, with a home folder of its own. The preview on it has the same apps as the other pictures. */
async function settings(browser) {
  const home = mkdtempSync(tmpdir() + '/dekko-'), folder = home + '/.config/dekko/', state = home + '/.local/share/dekko/state/';
  const { browsers, shortcuts } = JSON.parse(readFileSync(ROOT + 'tools/pictures.json', 'utf8'));
  for (const path of [folder, state, home + '/Library/Caches']) mkdirSync(path, { recursive: true });
  writeFileSync(folder + 'config.json', JSON.stringify({ browsers, shortcuts }));
  writeFileSync(state + 'install.json', '{}');      // as if it were installed
  symlinkSync(process.env.DEKKO_ICONS || ROOT + 'build/icons', folder + 'icons');
  symlinkSync(homedir() + '/Library/Caches/dekko', home + '/Library/Caches/dekko');      // the icon reader tools/pictures.py has built
  const program = spawn('python3', ['-u', ROOT + 'dekko', 'settings', '--no-open'], { env: { ...process.env, HOME: home } });
  try {
    const link = await new Promise((done) => program.stdout.once('data', (text) => done(String(text).match(/http:\S+/)[0])));
    const context = await browser.newContext({ viewport: { width: 1360, height: 850 }, deviceScaleFactor: 2 });
    const tab = await context.newPage();
    await tab.goto(link);
    await tab.getByText('Everything is applied').waitFor();
    await tab.locator('#grid .tile', { hasText: 'Notion' }).click();
    await tab.waitForTimeout(1500);
    await tab.screenshot({ path: WORK + 'settings.png' });
    await context.close();
  } finally {
    program.kill();
    rmSync(home, { recursive: true, force: true });
  }
  webp('settings');
}

// ---- scenes: photos of a real phone whose screen was made flat green, and the stills put in there

const MIXES = {   // picture: [scene, width, height, the photo's width and place, still, what else is on it]
  hero: ['side', 1920, 1080, [1920, 0, 0], 'shortcuts', ''],
  'desk-standby': ['clock', 2000, 1200, [2000, 0, -120], 'standby', ''],
  'desk-music': ['desk', 2000, 1200, [2000, 0, -120], 'music', ''],
  'social-preview': ['side', 2560, 1280, [2290, 450, -6], 'shortcuts',
    `<div style="position:absolute;inset:0;background:linear-gradient(90deg,#0c0c0e 700px,transparent 1040px)"></div><div style="position:absolute;left:56px;top:178px;zoom:2">${logo(104, 'margin-bottom:18px')}<b style="font-size:92px;line-height:1;letter-spacing:-.035em">Dekko</b><div style="margin-top:14px;font-size:27px;color:#b9b9c0">Your computer at a glance</div></div>`],
};

/** Runs in the browser. Finds the green screen, lays the still under it, and makes the green see-through above it. */
async function mixInPage([photo, stills, wide]) {
  const LOOK = 'blur(1.6px) brightness(.97)';   // as soft as the photo around it; in the still's own, smaller pixels
  const load = async (src) => { const image = new Image(); image.src = src; await image.decode(); return image; };
  const image = await load(photo), W = image.width, H = image.height, zoom = wide / W;
  const draw = (w, h) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const pen = canvas.getContext('2d', { willReadFrequently: true }); pen.imageSmoothingQuality = 'high'; pen.drawImage(image, 0, 0, w, h); return [canvas, pen]; };
  const small = draw(W, H)[1].getImageData(0, 0, W, H).data;
  const greenness = (d, i) => d[i + 1] - Math.max(d[i], d[i + 2]);

  const seen = new Uint8Array(W * H), screens = [];
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || greenness(small, start * 4) < 128) continue;
    const todo = [start], top = {}, bottom = {}, left = {}, right = {};
    let size = 0;
    seen[start] = 1;
    while (todo.length) {
      const at = todo.pop(), x = at % W, y = (at - x) / W;
      size++;
      top[x] = Math.min(top[x] ?? H, y); bottom[x] = Math.max(bottom[x] ?? 0, y + 1);
      left[y] = Math.min(left[y] ?? W, x); right[y] = Math.max(right[y] ?? 0, x + 1);
      for (const next of [at - 1, at + 1, at - W, at + W]) if (next >= 0 && next < W * H && !seen[next] && greenness(small, next * 4) >= 128) { seen[next] = 1; todo.push(next); }
    }
    if (size > 5000) screens.push({ top, bottom, left, right });
  }

  /** The straight line that most points of an edge are on. The others belong to a corner or to the next edge. */
  const line = (edge) => {
    const points = Object.entries(edge).map(([a, b]) => [Number(a), b]).sort((p, q) => p[0] - q[0]);
    const through = (p, q) => { const slope = (q[1] - p[1]) / (q[0] - p[0]), base = p[1] - slope * p[0]; return points.filter(([a, b]) => Math.abs(base + slope * a - b) < 1.5); };
    const tries = Array.from({ length: 40 }, (_, i) => points[Math.floor((i + .5) / 40 * points.length)]);
    let on = [];
    tries.forEach((p, i) => tries.slice(i + 4).forEach((q) => { const found = through(p, q); if (found.length > on.length) on = found; }));
    const n = on.length, ma = on.reduce((sum, p) => sum + p[0], 0) / n, mb = on.reduce((sum, p) => sum + p[1], 0) / n;
    const slope = on.reduce((sum, p) => sum + (p[0] - ma) * (p[1] - mb), 0) / on.reduce((sum, p) => sum + (p[0] - ma) ** 2, 0);
    return { slope, base: mb - slope * ma };
  };
  const cross = (flat, steep) => { const y = (flat.base + flat.slope * steep.base) / (1 - flat.slope * steep.slope); return [steep.base + steep.slope * y, y]; };
  screens.sort((a, b) => Math.min(...Object.keys(a.top)) - Math.min(...Object.keys(b.top)));

  const [canvas, pen] = draw(Math.round(W * zoom), Math.round(H * zoom)), shift = document.getElementById('photo'), found = [];
  for (const [i, screen] of screens.entries()) {
    const top = line(screen.top), bottom = line(screen.bottom), left = line(screen.left), right = line(screen.right);
    const corners = [cross(top, left), cross(top, right), cross(bottom, right), cross(bottom, left)].map(([x, y]) => [x * zoom, y * zoom]);
    const mx = corners.reduce((sum, c) => sum + c[0], 0) / 4, my = corners.reduce((sum, c) => sum + c[1], 0) / 4;
    const [a, b, c, d] = corners.map(([x, y]) => [x + Math.sign(x - mx), y + Math.sign(y - my)]);   // a little larger, under the edge
    found.push([a, b, c, d]);
    const still = await load(stills[i]), w = still.width, h = still.height;
    // the usual four point projection, as a CSS matrix
    const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], dx1 = b[0] - c[0], dy1 = b[1] - c[1], dx2 = d[0] - c[0], dy2 = d[1] - c[1], det = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
    const m = [(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + k * d[0]) / h, (d[1] - a[1] + k * d[1]) / h, 0, k / h, 0, 0, 1, 0, a[0], a[1], 0, 1];
    still.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;transform:matrix3d(' + m.join(',') + ');filter:' + LOOK;
    shift.append(still);

    const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]), x0 = Math.floor(Math.min(...xs)) - 8, y0 = Math.floor(Math.min(...ys)) - 8;
    const part = pen.getImageData(x0, y0, Math.ceil(Math.max(...xs)) + 8 - x0, Math.ceil(Math.max(...ys)) + 8 - y0), p = part.data;
    for (let j = 0; j < p.length; j += 4) {
      const cover = 1 - Math.min(1, Math.max(0, (greenness(p, j) - 12) / 190));   // how much of this point is not screen
      p[j + 1] = Math.min(p[j + 1], Math.max(p[j], p[j + 2]));
      p[j + 3] = Math.round(255 * cover);
    }
    // a lit screen in a dim room is never quite black
    const glow = document.createElement('div');
    glow.style.cssText = `position:absolute;left:${x0}px;top:${y0}px;width:${part.width}px;height:${part.height}px;background:linear-gradient(200deg,rgba(96,104,128,.17),rgba(70,72,96,.07) 55%,rgba(70,72,96,.1))`;
    shift.append(glow);
    pen.putImageData(part, x0, y0);
  }
  canvas.style.cssText = 'position:absolute;left:0;top:0';
  shift.append(canvas);
  return found;
}

async function mix(browser, name) {
  const [scene, width, height, [wide, x, y], shown, words] = MIXES[name];
  const context = await browser.newContext({ viewport: { width, height } }), tab = await context.newPage();
  await tab.setContent(`<!doctype html><meta charset="utf-8"><style>${font()}</style><div id="photo" style="position:absolute;left:${x}px;top:${y}px"></div>${words}`);
  const found = await tab.evaluate(mixInPage, [uri(`${ROOT}tools/scenes/${scene}.webp`, 'image/webp'), [uri(`${WORK}${shown}.png`, 'image/png')], wide]);
  if (found.length !== 1) throw new Error(`${scene} has ${found.length} green screens, not one.`);
  await tab.evaluate(() => document.fonts.load('700 20px D'));
  await tab.waitForTimeout(200);
  await tab.screenshot({ path: `${WORK}${name}.png` });
  await context.close();
  ffmpeg('-i', `${WORK}${name}.png`, '-vf', 'noise=c0s=5:c0f=u', '-pix_fmt', 'rgb24', `${WORK}${name}-grain.png`);   // the photo's own grain, on the screen too
  if (name !== 'social-preview') tool('cwebp', '-quiet', '-metadata', 'none', '-q', 86, `${WORK}${name}-grain.png`, '-o', `${OUT}${name}.webp`);
  else ffmpeg('-i', `${WORK}${name}-grain.png`, '-map_metadata', -1, '-vf', 'scale=1280:-1:flags=lanczos', '-pix_fmt', 'rgb24', `${OUT}${name}.png`);
}

/** The hero with the film `desk` on its screen: once for the README, and as a film for the overview. */
async function alive(browser) {
  const [scene, width, height, [wide]] = MIXES.hero;
  const context = await browser.newContext({ viewport: { width, height } }), tab = await context.newPage();
  await tab.setContent('<!doctype html><style>body{margin:0;overflow:hidden}</style><div id="photo" style="position:absolute;left:0;top:0"></div>');
  const [[a, b, c, d]] = await tab.evaluate(mixInPage, [uri(`${ROOT}tools/scenes/${scene}.webp`, 'image/webp'), [uri(`${WORK}shortcuts.png`, 'image/png')], wide]);
  await tab.evaluate(() => document.querySelector('#photo > img').remove());
  await tab.screenshot({ path: `${WORK}desk-front.png`, omitBackground: true });   // the photo with a hole for the screen
  await context.close();
  const film = `${WORK}desk.mkv`, place = [a, b, d, c].map(([x, y], i) => `x${i}=${x.toFixed(2)}:y${i}=${y.toFixed(2)}`).join(':');
  // the screen's part of the film, put on the four corners, and the photo over it
  ffmpeg('-i', film, '-loop', 1, '-i', `${WORK}desk-front.png`, '-filter_complex',
    `[0:v]crop=1560:720:180:108,scale=${width}:${height}:flags=lanczos,format=gbrp,perspective=${place}:sense=destination:interpolation=cubic,gblur=.7,colorlevels=romax=.97:gomax=.97:bomax=.97[s];`
    + '[s][1:v]overlay=shortest=1:format=gbrp,noise=c0s=5:c0f=u,format=yuv444p', '-r', FPS, '-c:v', 'libx264', '-crf', 8, '-preset', 'veryfast', `${WORK}alive.mkv`);
}

const lengthOf = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));

const filmOf = (name) => `${WORK}${name === 'desk' ? 'alive' : name}.mkv`;
function overview() {
  const fade = .45, inputs = [], filters = [];
  // a film shorter than its place here would end the whole video, so it gets no more than it has
  const parts = OVERVIEW.map(([name, seconds]) => [name, SCENES[name] ? Math.min(seconds, lengthOf(filmOf(name)) - .05) : seconds]);
  parts.forEach(([name, seconds], i) => {
    inputs.push(...(SCENES[name] ? ['-i', filmOf(name)] : ['-loop', 1, '-framerate', FPS, '-t', seconds, '-i', `${WORK}${name}.png`]));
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
buildPictures();
const browser = await openBrowser({ flat: true });
await each(wants(Object.keys(STILLS)), 3, (name) => still(browser, name));
if (wants(['settings']).length) await settings(browser);
await each(wants(Object.keys(CARDS)), 2, (name) => card(browser, name));
await each(wants(Object.keys(MIXES)), 1, (name) => mix(browser, name));
await browser.close();
// a browser of its own per film, and only two at once: more would stutter
const films = wants(Object.keys(SCENES)), stutters = [];
await each(films, 2, async (name) => {
  for (let take = 1; ; take++) {
    const own = await openBrowser({ flat: true });
    try {
      if (await record(own, name) < 80) return;
    } finally { await own.close(); }
    if (take === 4) return stutters.push(name);
  }
});
films.filter((name) => name !== 'desk' && !stutters.includes(name)).forEach((name) => loop(name));
if (wants(['desk']).length) {
  const own = await openBrowser({ flat: true });
  await alive(own);
  await own.close();
  loop('desk', 'alive', 'scale=1280:-2:flags=lanczos', 68);
}
if (wants(['overview']).length) overview();
if (stutters.length) throw new Error(`Close what keeps this Mac busy and film these again, they stutter: ${stutters.join(', ')}`);
