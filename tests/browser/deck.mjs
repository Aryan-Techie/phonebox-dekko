// Opens the demo in an installed Chromium browser with a throwaway profile, and drives it with real touch events.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { chromium, webkit } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let demoFile = ROOT + 'build/demo.html';
const BROWSERS = [
  process.env.DEKKO_BROWSER,
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Helium.app/Contents/MacOS/Helium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

/** Builds the demo from the sources as they are now. Test files run side by side, so each builds its own. `changes`: settings that
 *  differ from the demo's own, one group at a time. `edit`: changes the finished file. The other tests go on meanwhile: a finger that
 *  stands still for it is no swipe. */
export async function buildDemo(name, changes, edit) {
  const file = ROOT + `build/demo-${name}.html`;
  const own = changes ? ['--config', ROOT + `build/demo-${name}.json`] : [];
  if (changes) {
    const config = JSON.parse(readFileSync(ROOT + 'demo/config.json', 'utf8'));
    for (const [group, values] of Object.entries(changes)) config[group] = typeof values === 'object' ? { ...config[group], ...values } : values;
    mkdirSync(ROOT + 'build', { recursive: true });
    writeFileSync(own[1], JSON.stringify(config));
  }
  const nobody = ROOT + 'build/nobody', { XDG_CONFIG_HOME, XDG_STATE_HOME, XDG_CACHE_HOME, XDG_CURRENT_DESKTOP, ...rest } = process.env;      // or the wallpaper of whoever runs the tests is behind the pages
  mkdirSync(nobody, { recursive: true });
  await promisify(execFile)('python3', [ROOT + 'dekko', 'demo', '--build-only', '--out', file, ...own], { env: { ...rest, HOME: nobody } });
  if (edit) writeFileSync(file, edit(readFileSync(file, 'utf8')));
  demoFile = file;
}

/** The demo with the shortcuts of tools/pictures.json and the icons of this Mac. */
export function buildPictures(...more) {
  demoFile = ROOT + `build/pictures${more.join('')}.html`;
  execFileSync('python3', [ROOT + 'tools/pictures.py', demoFile, ...more], { stdio: ['ignore', 'ignore', 'inherit'] });
}

/** `flat`: for pictures. With sandboxed frames in a process of their own, as browsers have them, Chromium's emulated
 *  pixel density is applied to them twice. Tests keep the browser as it is: such frames start without a size. */
export async function openBrowser({ flat = false, gpu = false } = {}) {
  if (process.env.DEKKO_ENGINE === 'webkit') return webkit.launch({ executablePath: process.env.DEKKO_WEBKIT });      // Safari's engine, for shapes.test.mjs
  const executablePath = BROWSERS.find(existsSync);
  if (!executablePath) throw new Error('No Chromium browser found. Set DEKKO_BROWSER to the path of one.');
  return chromium.launch({ executablePath, args: [...(flat ? ['--disable-features=IsolateSandboxedIframes'] : []), ...(gpu ? ['--enable-gpu', process.platform === 'darwin' ? '--use-angle=metal' : '--ignore-gpu-blocklist'] : [])] });
}

/** Moves the clock of every frame, so pictures do not depend on when they were taken. The browser may run such a script in a frame only after the page in it
 *  has begun, and that page would have two times. So a frame gets it in its own text as well. */
export const moveClock = (context, time) => context.addInitScript(function move(offset) {
  if (window.clockMoved) return;
  window.clockMoved = true;
  const Real = Date;
  Date = class extends Real { constructor(...args) { super(...(args.length ? args : [Real.now() + offset])); } static now() { return Real.now() + offset; } };
  const own = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'srcdoc'), text = `<script>(${move})(${offset})</` + 'script>';
  Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', { ...own, set(html) { own.set.call(this, html.includes(text) ? html : text + html); } });
}, new Date(time) - Date.now());

/** A page's or a layer's own document. */
export async function frameOf(tab, name) {
  for (let i = 0; i < 100; i++) {
    for (const item of tab.frames()) {
      if (item === tab.mainFrame()) continue;
      const element = await item.frameElement().catch(() => null);
      if (element && await element.getAttribute('title') === name) return item;
    }
    await tab.waitForTimeout(50);
  }
  throw new Error('No frame ' + name);
}

/** One phone, at another `time` if asked. `idle`: seconds without a touch until the panel goes to its first page, as PhoneBox does after 90. */
export async function openDeck(browser, { page = 'shortcuts', width = 780, height = 360, scale = 1, time, zone, look = 'bare', idle, init } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: scale, hasTouch: true, isMobile: false, locale: 'en-GB', timezoneId: zone,
  });
  if (time) await moveClock(context, time);
  if (init) await context.addInitScript(...init);
  const tab = await context.newPage();
  const errors = [], requests = [];
  tab.on('pageerror', (error) => errors.push(String(error)));
  // a hold vibrates; the browser says so when it will not, which on a busy computer happens in slow drags too
  tab.on('console', (message) => { if (message.type() === 'error' && !message.text().includes('navigator.vibrate')) errors.push(message.text()); });
  tab.on('request', (request) => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
  await tab.goto(pathToFileURL(demoFile).href + '?' + look + '&page=' + page + (idle ? '&idle=' + idle : ''));
  const touch = await context.newCDPSession(tab);
  const deck = {
    tab, context, errors, requests,
    frame: (name) => frameOf(tab, name),
    state: (path) => tab.evaluate((p) => p.split('.').reduce((value, key) => value[key], window.demo), path),
    shown: () => tab.evaluate(() => window.demo.page),
    mac: (method, ...args) => tab.evaluate(([name, rest]) => window.demo.mac[name](...rest), [method, args]),
    /** Until no page slides any more. As long as two of them are on screen, both answer a hotkey. */
    still: () => tab.waitForFunction(() => !document.getAnimations().length),
    /** A finger that keeps to the clock, as a hand does. A busy computer takes its time for each step, and that must not add up: what lasts 0.7 s is no swipe any more.
     *  `half`: what happens to the page in the middle of it.
     *  Each touch says when it was. Otherwise the browser writes down when it came to it, and with many pages open a slow drag ends in a jump that no hand made. */
    async drag(from, to, { ms = 200, steps = Math.ceil(ms / 30), hold = 0, lift = true, half } = {}) {
      const began = Date.now() + hold, sent = [], finger = (at, type, ...touchPoints) => sent.push(touch.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: at / 1000 }));
      finger(began - hold, 'touchStart', { x: from[0], y: from[1] });
      for (let i = 1; i <= steps; i++) {
        await sleep(began + ms * i / steps - Date.now());
        if (half && i === Math.ceil(steps / 2)) { await Promise.all(sent); await half(); }
        finger(began + ms * i / steps, 'touchMove', { x: from[0] + (to[0] - from[0]) * i / steps, y: from[1] + (to[1] - from[1]) * i / steps });
      }
      if (lift) finger(began + ms, 'touchEnd');
      await Promise.all(sent);
    },
    lift: () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
    async tap(x, y, hold = 40) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await tab.waitForTimeout(hold);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    /** Where to put the finger, once it stands still: a page that slides in takes its tiles along. */
    async middle(frame, selector) {
      const look = async () => {
        let box = null;      // a list that is drawn anew between finding and measuring has none for a moment
        await until(async () => (box = await frame.locator(selector).first().boundingBox({ timeout: 5000 })), selector + ' on the screen');
        return [box.x + box.width / 2, box.y + box.height / 2];
      };
      let here = await look();
      for (let i = 0; i < 30; i++) {
        const before = here;
        await tab.waitForTimeout(20);
        here = await look();
        if (Math.hypot(here[0] - before[0], here[1] - before[1]) < 1) break;
      }
      return here;
    },
    async press(frame, selector, hold) { await deck.tap(...await deck.middle(frame, selector), hold); },
    wait: (ms) => tab.waitForTimeout(ms),
    close: () => context.close(),
  };
  await deck.frame(page);
  await tab.waitForTimeout(500);
  return deck;
}

/** Opens a deck for one test and, at its end, checks what must hold for all of them. */
export async function withDeck(browser, options, test) {
  const deck = await openDeck(browser, options);
  try {
    await test(deck);
    const problems = await deck.state('problems');
    if (problems.length) throw new Error('Pages ran shortcuts that the installer does not make: ' + problems);
    if (deck.errors.length) throw new Error('Script errors: ' + deck.errors.join('\n'));
    if (deck.requests.length) throw new Error('The demo went to the network: ' + deck.requests);
  } finally {
    await deck.close();
  }
}

/** Waits until check() is true. Slow machines get their time, fast ones lose none. */
export async function until(check, what, ms = 5000) {
  const end = Date.now() + ms;
  for (;;) {
    if (await check()) return;
    if (Date.now() > end) throw new Error('Never happened: ' + what);
    await new Promise((done) => setTimeout(done, 40));
  }
}
