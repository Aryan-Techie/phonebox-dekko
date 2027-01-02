// Makes every picture and video in docs/media from the demo, so nothing in them is real (the photos in tools/scenes show a real phone, with a green screen): node tools/media.mjs [name ...]
//
// Videos are recorded in slow motion. Every clock in the page runs SLOW times slower while screenshots are taken as fast
// as they come, each with its time. Played back at normal speed that gives even, sharp frames on any computer.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { ROOT, buildDemo, buildPictures, openBrowser, openDeck } from '../tests/browser/deck.mjs';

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
/** The next page in the other half of a tablet, or the one before. */
const beside = (step) => async (deck) => {
  await deck.wait(600);
  const frame = await deck.frame('shortcuts');
  for (const one of frame.childFrames()) if ((await (await one.frameElement()).getAttribute('title')) === 'music beside') await one.evaluate((way) => parent.postMessage({ dekko: 'side', step: way }, '*'), step);
  await deck.wait(700);
};
/** The same project open two times, and both sessions wait. */
const twice = async (deck) => {
  await deck.tab.evaluate(() => {
    const { mac } = window.demo, minute = 60e3, now = Date.now();
    const session = (pid, title, status, since, more) => ({ id: 'two:' + pid, pid, tool: 'claude', name: title, title, project: 'recipe-site', status, since: now - since * minute, startedAt: now - 90 * minute, ...more });
    mac.data.work = { sessions: [session(1, 'Checkout form on phones', 'waiting', 2, { waitingFor: 'May it change 3 files?' }), session(2, 'Search that forgives typos', 'waiting', 5, { waitingFor: 'Which database should it use?' }),
      session(3, 'Watering plan for August', 'busy', 1, { lastTool: 'Reading plan.md' })] };
    mac.push('checkouts', { 1: { repo: 'recipe-site', branch: 'main', folder: '~/code/recipe-site' }, 2: { repo: 'recipe-site', branch: 'new-search', folder: '~/code/recipe-search' }, 3: { repo: 'garden-planner', branch: 'main', folder: '~/code/garden' } });
    mac.onChange('work');
  });
  await deck.wait(700);
};
/** OpenCode beside Claude Code, as PhoneBox sends it while it keeps the titles to itself, and three limits. */
const withOpenCode = async (deck) => {
  await deck.tab.evaluate(() => {
    const { mac } = window.demo, minute = 60e3, hour = 60 * minute, now = Date.now();
    const open = (id, project, status, since, model) => ({ id: 'opencode:ses_4b1f' + id, tool: 'opencode', name: id, project, status, since: now - since * minute, startedAt: now - 70 * minute, model });
    mac.data.work = { sessions: [open('2Z8AhR', 'tide-clock', 'busy', 3, 'glm-5'), open('Qm31xT', 'photo-index', 'idle', 2, 'glm-5'),
      { id: 'claude:1', pid: 1, tool: 'claude', name: 'recipe-site', project: 'recipe-site', status: 'waiting', waitingFor: 'May it change 3 files?', since: now - 2 * minute, startedAt: now - 90 * minute }] };
    const limit = (label, percent, hours, left) => ({ label, percent, windowSec: hours * 3600, resetsAt: now + left * hour, severity: 'normal' });
    mac.data.quotas = { providers: [{ id: 'claude', name: 'Claude', plan: 'Max', updatedAt: now, limits: [limit('5-hour session', 34, 5, 2.6), limit('Weekly', 52, 168, 76)] },
      { id: 'opencodego', name: 'OpenCode Go', updatedAt: now, limits: [limit('5-hour', 18, 5, 3.2), limit('Weekly', 41, 168, 90)] },
      { id: 'copilot', name: 'Copilot', plan: 'Pro', updatedAt: now, limits: [limit('Monthly', 27, 720, 310)] }] };
    mac.push('checkouts', {});
    mac.onChange('work');
    mac.onChange('quotas');
  });
  await deck.wait(700);
};
/** Somebody has been at it for a while. */
const works = (minutes, seconds) => async (deck) => {
  await deck.tab.evaluate((ago) => {
    const { mac } = window.demo;
    Object.assign(mac.watch, { state: 'running', name: 'Write the wall text', since: Date.now() - ago });
    mac.tellWatch();
  }, (minutes * 60 + seconds) * 1000);
  await deck.wait(700);
};
const STILLS = {
  shortcuts: ['shortcuts'],
  stopwatch: ['stopwatch'],
  timer: ['stopwatch', async (deck) => { await deck.press(await deck.frame('stopwatch'), '#kinds [data-kind="timer"]'); await deck.wait(900); await deck.tab.evaluate(() => { const { mac } = window.demo; Object.assign(mac.watch, { custom: 35, times: [['Writing', 45], ['Study', 60]] }); mac.tellWatch(); }); await deck.wait(5600); }],
  'stopwatch-settings': ['stopwatch', async (deck) => { await deck.wait(5500); await deck.press(await deck.frame('stopwatch'), '#begin .dots'); await deck.wait(800); }],
  year: ['stopwatch', async (deck) => { const page = await deck.frame('stopwatch'); await deck.press(page, '#week'); await deck.wait(700); await deck.press(page, '#views [data-view="3"]'); await deck.wait(5000); }],
  week: ['stopwatch', async (deck) => { const page = await deck.frame('stopwatch'); await deck.press(page, '#week'); await deck.wait(700); await deck.press(page, '#large .day:nth-child(6)'); await deck.wait(5000); }],
  weeks: ['stopwatch', async (deck) => { const page = await deck.frame('stopwatch'); await deck.press(page, '#week'); await deck.wait(700); await deck.press(page, '#views [data-view="2"]'); await deck.wait(5000); }],
  island: ['tasks', async (deck) => { await works(42, 5)(deck); await deck.mac('call', true); await deck.wait(6500); }],
  tasks: ['tasks'],
  music: ['music'],
  agents: ['agents'],
  'agents-branch': ['agents', twice],
  'agents-opencode': ['agents', withOpenCode],
  'tablet-agents': ['shortcuts', beside(1), [1024, 768, 2]],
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
  // the screen of a tablet, as it is, for the README and the pages about iPads
  'tablet-shortcuts': ['shortcuts', beside(-1), [1024, 768, 2]],
  'tablet-music': ['music', null, [1024, 768, 2]],
  // only parts of other pictures: a screen that stands, an iPad, an iPhone 8 and one with a notch
  'up-shortcuts': ['shortcuts', null, [360, 780, 3]],
  'up-music': ['music', null, [360, 780, 3]],
  'pad-standby': ['shortcuts', async (deck) => { await deck.mac('run', 'play'); await layer('standby')(deck); }, [1024, 768, 2]],
  'eight-shortcuts': ['shortcuts', async (deck) => edges(deck, 'shortcuts', 20, 0), [375, 667, 2]],
  'ten-music': ['music', async (deck) => edges(deck, 'music', 44, 34), [375, 812, 2]],
};
const edges = async (deck, name, top, bottom) => (await deck.frame(name)).evaluate(([a, b]) => { const { style } = document.documentElement; style.setProperty('--top', a + 'px'); style.setProperty('--bottom', b + 'px'); }, [top, bottom]);

async function still(browser, name) {
  const [page, prepare, size] = STILLS[name], [width, height, scale] = size || [780, 360, 3];
  const deck = await openDeck(browser, { page, width, height, scale, time: TIME });
  if (prepare) await prepare(deck);
  await deck.wait(400);
  await deck.tab.screenshot({ path: `${WORK}${name}.png` });
  await deck.close();
  if (!size || name.startsWith('tablet-')) webp(name);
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
  // with pages of tiles that no other picture has
  pages: { page: 'shortcuts', line: 'A page of tiles for every job', more: '--pages', async play(d) {
    await d.rest(900);
    await d.slide([600, 170], [330, 174]);
    await d.rest(1100);
    await d.touch(await d.frame('more-editing'), '.app[data-id="cut"]');
    await d.rest(900);
    await d.slide([600, 170], [330, 174]);
    await d.rest(900);
    await d.touch(await d.frame('more-servers'), '.app[data-id="tests"]');
    await d.rest(3300);
    await d.slide([176, 170], [440, 173]);
    await d.rest(700);
    await d.slide([176, 170], [440, 173]);
    await d.rest(700);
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
  around: { page: 'music', line: 'Controls and the clock, from every page', async play(d) {
    await d.rest(600);
    await d.slide([600, 60], [602, 260], 380);
    await d.rest(1300);
    await d.slide([250, 290], [252, 90], 380);
    await d.rest(700);
    await d.slide([600, 290], [598, 90], 380);
    await d.rest(1500);
    await d.slide([200, 70], [202, 270], 380);
    await d.rest(900);
  } },
  behind: { page: 'shortcuts', line: 'Your photo behind the pages', more: '--behind', async play(d) {
    await d.rest(1500);
    await d.slide([176, 300], [440, 303]);
    await d.rest(1900);
    await d.slide([600, 300], [330, 304]);
    await d.rest(900);
    await d.slide([462, 290], [460, 90], 380);
    await d.rest(1900);
    await d.slide([200, 70], [202, 270], 380);
    await d.rest(700);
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
  projects: { page: 'tasks', line: 'One of your projects beside Today', async play(d) {
    const page = await d.frame('tasks');
    await d.rest(700);
    await d.touch(page, '#inbox h1');
    await d.rest(1100);
    await d.touch(page, '#projects .choice[data-project="72"]');
    await d.rest(2300);
    await d.slide([200, 110], [202, 250], 700);
    await d.rest(1400);
  } },
  stopwatch: { page: 'shortcuts', line: 'See how much time really goes into it', prepare: works(41, 58), async play(d) {
    await d.rest(3300);
    await d.touch(await d.frame('shortcuts'), '#ticker');
    await d.rest(3300);
    await d.touch(await d.frame('stopwatch'), '#finish');
    await d.rest(3600);
  } },
  // a computer without any tasks. In the demo the name types itself
  names: { page: 'stopwatch', line: 'Your own things, without any list of tasks', prepare: async (d) => { await d.mac('push', 'music', false); await d.mac('push', 'tasks', { today: [], inbox: [] }); await d.tab.evaluate(() => { const { mac } = window.demo; mac.watch.own = []; mac.tellWatch(); }); await d.wait(5800); }, async play(d) {
    const page = await d.frame('stopwatch');
    await d.rest(1500);
    await d.touch(page, '#line .new');
    await d.rest(5200);
    await d.mac('beganBefore', 25 * 60e3);
    await d.rest(1500);
    await d.touch(page, '#finish');
    await d.rest(1900);
    await d.touch(page, '#kept b');
    await d.rest(1800);
  } },
  // the hours in between are left out: the computer in the demo is told that it began earlier
  timer: { page: 'stopwatch', line: 'Or count down, whatever page you are on', async play(d) {
    const page = await d.frame('stopwatch');
    await d.rest(900);
    await d.touch(page, '#kinds [data-kind="timer"]');
    await d.rest(1300);
    await d.touch(page, '.tile[data-minutes="25"]');
    await d.rest(1700);
    await d.touch(page, '#for .chip[data-for="task:2"]');
    await d.rest(1500);
    await d.mac('go', 'shortcuts');
    await d.rest(1700);
    await d.mac('beganBefore', 25 * 60e3 - 1900);
    await d.rest(4600);
    await d.touch(await d.frame('shortcuts'), '#ticker');
    await d.rest(2600);
    await d.touch(page, '#done');
    await d.rest(1600);
  } },
  call: { page: 'shortcuts', line: 'In a call, the whole phone is the button', prepare: async (d) => { await d.mac('push', 'music', false); await d.wait(5500); await d.mac('call', true); await d.wait(6000); }, async play(d) {
    const page = await d.frame('shortcuts');
    await d.rest(1000);
    await d.touch(page, '#live', 650);
    await d.rest(1900);
    await d.touch(page, '#call .large');
    await d.rest(1900);
    await d.touch(page, '#call .large');
    await d.rest(1500);
    await d.slide([390, 250], [392, 60], 260);
    await d.rest(1300);
  } },
  week: { page: 'stopwatch', line: 'See where your week went', async play(d) {
    const page = await d.frame('stopwatch');
    await d.rest(1200);
    await d.touch(page, '#week');
    await d.rest(1900);
    await d.touch(page, '#large .day:nth-child(6)');
    await d.rest(1700);
    await d.touch(page, '#views [data-view="2"]');
    await d.rest(1900);
    await d.touch(page, '#views [data-view="3"]');
    await d.rest(2600);
    await d.touch(page, '#back');
    await d.rest(1100);
  } },
  island: { page: 'shortcuts', line: 'Your music on every page', async play(d) {
    const page = await d.frame('shortcuts');
    await d.rest(1500);
    await d.touch(page, '#song');
    await d.rest(1500);
    await d.touch(page, '#song');
    await d.rest(1500);
    await d.slide([176, 300], [440, 303]);
    await d.rest(1300);
    await d.mac('change', 1);
    await d.rest(6000);
  } },
  split: { page: 'tasks', line: 'Give one list more room', async play(d) {
    const page = await d.frame('tasks');
    await d.rest(700);
    for (const way of [128, -262]) {
      const [x, y] = await d.middle(page, '#split');
      await d.slide([x, y + 20], [x + way, y + 24], 900, (t) => t * t * (3 - 2 * t), 420);
      await d.rest(900);
    }
    await d.rest(900);
  } },
  agents: { page: 'agents', line: 'See which AI agent waits for you', async play(d) {
    const page = await d.frame('agents');
    await d.rest(1500);
    await d.touch(page, '[data-id="demo:3"]');
    await d.rest(3300);      // the question is answered on the computer
    await d.mac('finishSession');
    await d.rest(2000);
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
  notices: { page: 'shortcuts', line: 'Messages from your computer, as much as you want to show', async play(d) {
    const page = await d.frame('shortcuts');
    const say = (id, title, body, ms) => d.mac('push', 'notify', { id, kind: 'app', app: 'Slack', title, body, open: false, ms });
    await d.rest(700);
    await say(1, 'Maria', 'Lunch at one? The place on the corner has ramen again.', 9000);
    await d.rest(1900);
    await d.touch(page, '#popup');
    await d.rest(2600);
    const [x, y] = await d.middle(page, '#popup');
    await d.slide([x, y], [x + 230, y], 260);
    await d.rest(1000);
  } },
  opens: { page: 'shortcuts', line: 'Open the app a message came from', async play(d) {
    const page = await d.frame('shortcuts');
    await d.rest(700);
    await d.mac('push', 'notify', { id: 1, kind: 'app', app: 'Slack', title: 'Maria', body: 'Can you look at the poster before I send it to print?', open: false, appId: 1, ms: 9000 });
    await d.rest(1900);
    await d.touch(page, '#popup');
    await d.rest(2400);
    await d.touch(page, '#popup .action', 160);
    await d.rest(1100);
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
  const since = performance.now.bind(performance);
  performance.now = () => since() / slow;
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
    async slide(from, to, ms = 240, way = (t) => t * t * (2.2 - 1.2 * t), hold = 0) {
      const place = (t) => [0, 1].map((k) => origin[k] + from[k] + (to[k] - from[k]) * way(t));
      await finger(...place(0), true);
      await wait(100);
      await input('touchStart', ...place(0));
      await wait(hold);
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

  if (scene.prepare) await scene.prepare(deck);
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
  // a whole picture once a second and a half: traces of what faded away would otherwise stay to the end
  tool('img2webp', '-loop', 0, '-kmin', 30, '-kmax', 45, '-d', Math.round(1000 / FPS), '-lossy', '-exact', '-q', quality, '-m', 4, ...pictures, '-o', `${OUT}loop-${name}.webp`);
  rmSync(folder, { recursive: true });
}

// ---- cards and compositions: HTML with the stills in them

const uri = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = () => `@font-face{font-family:D;font-weight:100 900;src:url(${uri(ROOT + 'demo/roboto.woff2', 'font/woff2')})}*{box-sizing:border-box}body{margin:0;background:#0c0c0e;color:#f5f5f7;font-family:D;overflow:hidden}`;
const phone = (name, style) => `<div style="position:absolute;padding:12px;border-radius:46px;background:#050506;box-shadow:0 0 0 1.5px #44444b,0 0 0 5px #232327,0 40px 90px rgba(0,0,0,.65);${style}"><img style="display:block;width:780px;height:360px;border-radius:35px" src="${uri(WORK + name + '.png', 'image/png')}"></div>`;

const logo = (size, style) => `<img style="display:block;width:${size}px;${style}" src="${uri(ROOT + 'docs/media/logo.png', 'image/png')}">`;

const CARDS = {
  title: [960, 540, 2, () => `<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center">${logo(120, 'margin:0 auto 10px')}<b style="font-size:92px;letter-spacing:-.035em">Dekko</b><span style="font-size:30px;color:#a1a1aa">Your old phone has a new job</span></div>`],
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

/** Old devices side by side, 2.7 px for each of their millimetres. */
function devices() {
  const body = (width, height, radius, left, [w, h, x, y, corner], still, more = '') => `<div style="position:absolute;left:${left}px;top:${540 - height}px;width:${width}px;height:${height}px;border-radius:${radius}px;background:#050506;box-shadow:0 0 0 1.5px #55555c,0 0 0 4px #26262a,0 34px 60px rgba(0,0,0,.6)">`
    + `<img style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${corner}px" src="${uri(`${WORK}${still}.png`, 'image/png')}">${more}</div>`;
  const dot = (x, y, size, look) => `<div style="position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;${look}"></div>`;
  const button = 'box-shadow:inset 0 0 0 2px #3a3a40', eye = 'background:#1d2230';
  return `<div style="position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 100%,#24262c,#0c0c0e 70%)"></div><div style="position:absolute;left:0;right:0;top:541px;bottom:0;background:linear-gradient(#17181b,#0c0c0e)"></div>`
    + body(648, 458, 26, 54, [532, 399, 58, 29.5, 2], 'pad-standby', dot(29, 229, 8, eye) + dot(619, 229, 34, button))
    + body(182, 374, 27, 752, [158, 281, 12, 46, 2], 'eight-shortcuts', dot(91, 351, 30, button) + '<div style="position:absolute;left:73px;top:22px;width:36px;height:4px;border-radius:2px;background:#26262b"></div>' + dot(60, 24, 6, eye))
    + body(192, 388, 34, 978, [168, 363.8, 12, 12, 24], 'ten-music', '<div style="position:absolute;left:49px;top:11px;width:94px;height:15px;border-radius:0 0 10px 10px;background:#050506"></div>');
}
CARDS.devices = [1224, 640, 2, devices];

/** The phone turned upright and back, drawn picture by picture from four stills. */
async function turn(browser) {
  const [LONG, SHORT, WIDTH, HEIGHT] = [620, 286, 1168, 720], seconds = 8.4, folder = `${WORK}turn/`;
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } }), tab = await context.newPage();
  const strip = (id, names, w, h) => `<div id="${id}" style="position:absolute;left:${(LONG - w) / 2}px;top:${(SHORT - h) / 2}px;width:${w}px;height:${h}px;overflow:hidden"><div style="display:flex;width:${w * 2}px">${names.map((name) => `<img style="width:${w}px;height:${h}px" src="${uri(`${WORK}${name}.png`, 'image/png')}">`).join('')}</div></div>`;
  await tab.setContent(`<!doctype html><meta charset="utf-8"><style>${font()}</style><div id="body" style="position:absolute;left:${(WIDTH - LONG) / 2 - 10}px;top:${(HEIGHT - SHORT) / 2 - 10}px;padding:10px;border-radius:40px;background:#050506;box-shadow:0 0 0 1.5px #44444b,0 0 0 5px #232327"><div style="position:relative;width:${LONG}px;height:${SHORT}px;border-radius:30px;overflow:hidden;background:#000">${strip('lying', ['shortcuts', 'music'], LONG, SHORT)}${strip('standing', ['up-shortcuts', 'up-music'], SHORT, LONG)}</div></div>`);
  await tab.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (let i = 0; i < seconds * FPS; i++) {
    await tab.evaluate((now) => {
      const part = (from, to) => Math.min(1, Math.max(0, (now - from) / (to - from))), soft = (t) => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2), quick = (t) => 1 - (1 - t) ** 3;
      const up = soft(part(1.1, 2)) - soft(part(5.3, 6.2)), page = quick(part(3.3, 3.75)) - quick(part(7.4, 7.85)), stands = Math.min(1, Math.max(0, (up - .38) / .24));
      const put = (id, css) => Object.assign(document.getElementById(id).style, css);
      put('body', { transform: `rotate(${-90 * up}deg)` });
      put('lying', { opacity: 1 - stands });
      put('standing', { opacity: stands, transform: 'rotate(90deg)' });
      for (const node of document.querySelectorAll('#lying > div, #standing > div')) node.style.transform = `translateX(${-50 * page}%)`;
    }, i / FPS);
    await tab.screenshot({ path: `${folder}${String(i).padStart(4, '0')}.png` });
  }
  await context.close();
  tool('img2webp', '-loop', 0, '-d', Math.round(1000 / FPS), '-lossy', '-q', 72, '-m', 4, ...readdirSync(folder).sort().map((file) => folder + file), '-o', `${OUT}loop-turn.webp`);
}

/** A tick on the phone, and the line in the note behind it. Drawn picture by picture like the one above. The six seconds in which a tick can be taken back are cut short. */
async function notes(browser) {
  buildPictures('--notes');
  const deck = await openDeck(browser, { page: 'tasks', scale: 3, time: TIME }), page = await deck.frame('tasks');
  const place = await deck.middle(page, '.task[data-n="3"] .tick'), take = (name) => deck.tab.screenshot({ path: `${WORK}notes-${name}.png` });
  await take('a');
  await deck.tap(...place);
  await deck.wait(700);
  await take('b');
  await deck.wait(7000);
  await take('c');
  await deck.close();
  buildPictures();
  const line = (text, more = '') => `<p ${more}>${text}</p>`, date = (day) => `<i>📅 2026-09-${day}</i>`, water = (day) => `Water the plants <i>🔁 every 3 days</i> ${date(day)}`;
  const text = line('<b># Home</b>') + line(`- [ ] ${water(18)}`, 'id="next"') + line(`- <s><u id="empty">[ ]</u><u id="full">[x]</u></s> ${water(15)}<span id="stamp"> <i>✅ 2026-09-15</i></span>`, 'id="line"')
    + line(`- [ ] Read two chapters <em>#evening</em> <i>🔁 every day</i> ${date(15)}`) + line('- [ ] Fix the squeaky door') + line('&nbsp;&nbsp;&nbsp;&nbsp;Oil is in the hall cupboard') + line('- [ ] Try the lentil recipe <em>#cooking</em>');
  const layouts = {      // [wide, high, the note's place and letters, the phone's place and width]
    'loop-notes': [1168, 716, [40, 34, 960, 520, 22], [436, 352, 670]],
    ...(process.env.DEKKO_CLIP ? { clip: [1080, 1350, [40, 130, 1000, 470, 24.5], [47, 690, 960]] } : {}),
  };
  for (const [name, [wide, high, [x, y, w, h, letters], [left, top, across]]] of Object.entries(layouts)) {
    const k = across / 780, tall = 360 * k, frame = 13 * k, folder = `${WORK}${name}/`, seconds = 7.6;
    const context = await browser.newContext({ viewport: { width: wide, height: high } }), tab = await context.newPage();
    await tab.setContent(`<!doctype html><meta charset="utf-8"><style>${font()}body{background:#e5e7ea}
      #note{position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:16px;background:#fdfdfc;color:#1d1d1f;box-shadow:0 0 0 1px rgba(0,0,0,.06),0 24px 60px rgba(40,46,60,.22);overflow:hidden;font:500 ${letters}px/1.75 ui-monospace,Menlo,monospace;padding:${letters * 2.5}px ${letters * 1.3}px 0;letter-spacing:-.03em;white-space:nowrap}
      #note::before{content:"Home.md";position:absolute;left:0;right:0;top:0;height:${letters * 1.75}px;background:#efeff1;font:500 ${letters * .68}px/${letters * 1.75}px D;text-align:center;color:#6e6e73;letter-spacing:0}
      p{margin:0;height:1.75em;padding:0 .35em;margin-left:-.35em;border-radius:.3em;overflow:hidden}i,em{font-style:normal}i{color:#6e6e73}em{color:#0a66d8}s,u{text-decoration:none}s{display:inline-grid}u{grid-area:1/1}
      #phone{position:absolute;left:${left}px;top:${top}px;padding:${frame}px;border-radius:${48 * k}px;background:#050506;box-shadow:0 0 0 1.5px #55555c,0 0 0 ${5 * k}px #26262a,0 30px 60px rgba(20,24,34,.45)}#screen{position:relative;width:${across}px;height:${tall}px;border-radius:${35 * k}px;overflow:hidden}
      img{position:absolute;inset:0;width:100%;height:100%}#finger{position:absolute;width:${50 * k}px;height:${50 * k}px;margin:-${25 * k}px;border-radius:50%;background:rgba(255,255,255,.34);box-shadow:0 0 0 1.5px rgba(255,255,255,.55),0 6px 18px rgba(0,0,0,.4)}
      </style><div id="note">${text}</div><div id="phone"><div id="screen">${['a', 'b', 'c'].map((one) => `<img id="${one}" src="${uri(`${WORK}notes-${one}.png`, 'image/png')}">`).join('')}</div></div><div id="finger"></div>${name === 'clip' ? `<div style="position:absolute;left:0;right:0;bottom:62px;display:flex;justify-content:center;align-items:center;gap:14px;font-size:30px;font-weight:600;color:#1d1d1f">${logo(46, 'position:static;height:auto;')}Dekko</div>` : ''}`);
    await tab.evaluate(() => Promise.all([document.fonts.load('500 20px D'), ...[...document.images].map((image) => image.decode())]));
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    for (let i = 0; i < seconds * FPS; i++) {
      await tab.evaluate(([now, end, [px, py], [far, low], row]) => {
        const part = (from, to) => Math.min(1, Math.max(0, (now - from) / (to - from))), soft = (t) => t * t * (3 - 2 * t), put = (id, css) => Object.assign(document.getElementById(id).style, css);
        const back = soft(part(end - .5, end - .05)), ticked = soft(part(1.85, 2.03)), gone = soft(part(3.5, 3.8)), changed = (1 - back) * soft(part(3.5, 3.75)), here = soft(part(.7, 1.6)) - soft(part(2.2, 3));
        put('b', { opacity: ticked * (1 - back) });
        put('c', { opacity: gone * (1 - back) });
        put('next', { height: `${1.75 * changed}em`, opacity: changed });
        put('full', { opacity: changed }); put('empty', { opacity: 1 - changed }); put('stamp', { opacity: changed });
        put('line', { background: `rgba(52,199,89,${.26 * changed * (1 - .55 * part(4.4, 6))})` });
        put('finger', { left: `${px + far * (1 - here)}px`, top: `${py + low * (1 - here)}px`, opacity: Math.min(1, here * 3), transform: `scale(${1 - .28 * (part(1.68, 1.8) - part(1.95, 2.1))})` });
      }, [i / FPS, seconds, [left + frame + place[0] * k, top + frame + place[1] * k], [across * .2, tall * .55]]);
      await tab.screenshot({ path: `${folder}${String(i).padStart(4, '0')}.png` });
    }
    await context.close();
    const pictures = readdirSync(folder).sort().map((file) => folder + file);
    if (name === 'clip') ffmpeg('-framerate', FPS, '-i', `${folder}%04d.png`, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest', '-c:v', 'libx264', '-crf', 17, '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', '-map_metadata', -1, process.env.DEKKO_CLIP);
    else tool('img2webp', '-loop', 0, '-d', Math.round(1000 / FPS), '-lossy', '-q', 72, '-m', 4, ...pictures, '-o', `${OUT}${name}.webp`);
  }
}

/** The apps of a KDE or a GNOME desktop, with the icons Dekko draws there. */
async function desktop(browser, name, running) {
  buildPictures(`--${name}`);
  const deck = await openDeck(browser, { page: 'shortcuts', width: 780, height: 360, scale: 3, time: TIME });
  await deck.tab.evaluate((running) => window.demo.mac.push('running', running), running);
  await deck.wait(700);
  await deck.tab.screenshot({ path: `${WORK}${name}.png` });
  await deck.close();
  buildPictures();
  webp(name);
}

/** One page before four wallpapers: the photo of mountains, and three made here, the way desktops bring them along. */
async function wallpapers(browser) {
  const tab = await browser.newPage(), made = await tab.evaluate(() => [
    { sky: ['#2b1055', '#d53a7a', '#ff9e5e'], sun: [860, 300, '#ffe3b0'], hills: ['#a3305f', '#7a1f57', '#4d1449', '#260a33'], rough: .8, seed: 2 },      // dunes in the evening
    { sky: ['#03132b', '#0b4a6f', '#36b3a8'], sun: [360, 210, '#d8fff4'], hills: ['#0f6a78', '#0b4c62', '#07324a', '#041b2c'], rough: 1.5, seed: 11 },      // a bay in the first light
    { sky: ['#10240f', '#3f7a2d', '#d3dc6a'], sun: [980, 250, '#fbffd2'], hills: ['#5d9a3a', '#3b742e', '#235123', '#102c16'], rough: 1.1, seed: 23 },      // hills in spring
  ].map(({ sky, sun: [x, y, light], hills, rough, seed }) => {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), fall = (from, to, colours) => { const g = pen.createLinearGradient(0, from, 0, to); colours.forEach((c, i) => g.addColorStop(i / (colours.length - 1), c)); return g; };
    [canvas.width, canvas.height] = [1280, 800];
    pen.fillStyle = fall(0, 620, sky); pen.fillRect(0, 0, 1280, 800);
    const glow = pen.createRadialGradient(x, y, 0, x, y, 460); glow.addColorStop(0, light); glow.addColorStop(.12, light + 'aa'); glow.addColorStop(1, light + '00');
    pen.fillStyle = glow; pen.fillRect(0, 0, 1280, 800);
    hills.forEach((colour, i) => {
      const base = 360 + i * 105, edge = (at) => base + Math.sin(at / 210 * rough + seed * (i + 1)) * 62 + Math.sin(at / 90 * rough + seed * 3 * (i + 2)) * 22;
      pen.beginPath(); pen.moveTo(0, 800); for (let at = 0; at <= 1280; at += 4) pen.lineTo(at, edge(at)); pen.lineTo(1280, 800);
      pen.fillStyle = fall(base - 90, base + 260, [colour, hills[Math.min(i + 1, 3)]]); pen.fill();
    });
    return canvas.toDataURL('image/jpeg', .92);
  }));
  await tab.close();
  const shown = await Promise.all([uri(ROOT + 'tools/scenes/mountains.webp', 'image/webp'), ...made].map(async (picture) => {
    const deck = await openDeck(browser, { page: 'shortcuts', width: 780, height: 360, scale: 2, time: TIME });
    await deck.mac('push', 'wallpaper', picture);
    await deck.wait(1500);
    const shot = (await deck.tab.screenshot()).toString('base64');
    await deck.close();
    return `<img src="data:image/png;base64,${shot}" style="width:584px;border-radius:30px;box-shadow:0 0 0 1px #3a3a40,0 0 0 7px #08080a,0 0 0 8px #2c2c31,0 24px 50px rgba(0,0,0,.55)">`;
  }));
  CARDS.wallpapers = [1290, 650, 2, () => `<div style="position:absolute;inset:0;background:radial-gradient(110% 100% at 50% 0,#2a2c33,#0d0d10 75%);display:grid;grid-template-columns:584px 584px;place-content:center;gap:38px 42px">${shown.join('')}</div>`];
  await card(browser, 'wallpapers');
  delete CARDS.wallpapers;
  webp('wallpapers');
}

/** The month on Standby in two countries: a week starts on the day it does there. */
async function weekStarts(browser) {
  const shown = [];
  for (const [locale, country] of [['en-US', 'United States'], ['en-GB', 'United Kingdom']]) {
    await buildDemo('week-' + locale, { locale });
    const deck = await openDeck(browser, { page: 'shortcuts', width: 780, height: 360, scale: 3, time: TIME });
    await deck.mac('pauseSince', 0);
    await deck.mac('push', 'meetings', { calendars: [], events: [] });
    await deck.mac('go', 'standby');
    await deck.wait(7000);      // the song stays above the page for some seconds
    const card = await (await deck.frame('standby')).locator('#calendars').screenshot();
    await deck.close();
    shown.push(`<figure><img src="data:image/png;base64,${card.toString('base64')}"><figcaption>${country}</figcaption></figure>`);
  }
  CARDS['week-starts'] = [1000, 520, 2, () => `<style>figure{margin:0;text-align:center}img{display:block;width:440px;border-radius:26px;box-shadow:0 0 0 1px #3a3a40,0 24px 50px rgba(0,0,0,.55)}figcaption{margin-top:18px;font-size:19px;font-weight:600;color:#b9bac2}</style><div style="position:absolute;inset:0;background:radial-gradient(110% 100% at 50% 0,#2a2c33,#0d0d10 75%);display:grid;grid-template-columns:440px 440px;place-content:center;gap:40px">${shown.join('')}</div>`];
  await card(browser, 'week-starts');
  delete CARDS['week-starts'];
  buildPictures();
  webp('week-starts');
}

/** A page of tiles that press keys. */
async function keys(browser) {
  await buildDemo('keys', { shortcuts: JSON.parse(readFileSync(ROOT + 'examples/decks/ableton.json', 'utf8')).shortcuts });
  const deck = await openDeck(browser, { page: 'shortcuts', width: 780, height: 360, scale: 3, time: TIME });
  await deck.wait(700);
  await deck.tab.screenshot({ path: `${WORK}keys.png` });
  await deck.close();
  buildPictures();
  webp('keys');
}

/** A made-up PhoneBox with one phone, so that the settings page asks no real one: { address, stop }. */
async function standIn() {
  const program = spawn('python3', ['-u', '-c', `
import sys, time
sys.path.insert(0, ${JSON.stringify(ROOT + 'tests/fakes')})
from phonebox import FakePhoneBox
with FakePhoneBox() as box:
    box.phones = [{"id": "phone", "name": "Phone", "lastSeen": (time.time() + 3600) * 1000}]
    print(box.address)
    time.sleep(600)`], { stdio: ['ignore', 'pipe', 'inherit'] });
  return { address: await new Promise((done) => program.stdout.once('data', (text) => done(String(text).trim()))), stop: () => program.kill() };
}

/** What somebody new sees on the settings page: PhoneBox is there, Dekko not yet. Or, `waits`: Dekko is there, and a phone on the cable is not trusted yet. */
async function firstSteps(browser, waits = false) {
  const home = mkdtempSync(tmpdir() + '/dekko-'), folder = home + '/.config/dekko/';
  mkdirSync(folder, { recursive: true });
  const box = await standIn();
  writeFileSync(folder + 'config.json', JSON.stringify({ phonebox: box.address, shortcuts: { grid: [{ name: 'Notes', glyph: 'book', url: 'https://example.com' }], dock: [] } }));
  const program = spawn('python3', ['-u', ROOT + 'dekko', 'settings', '--no-open'], { env: { ...process.env, HOME: home, PATH: `${ROOT}tests/fakes/bin:${process.env.PATH}`, DEKKO_TEST_LOG: home + '/log' } });
  try {
    const link = await new Promise((done) => program.stdout.once('data', (text) => done(String(text).match(/http:\S+/)[0])));
    const context = await browser.newContext({ viewport: { width: 1360, height: 850 }, deviceScaleFactor: 2 }), tab = await context.newPage(), connected = { phone: 0, browser: 0 }, cable = waits ? { allow: false, app: false, trust: [{ serial: 'ZY22', name: 'moto g' }] } : null;
    await tab.route('**/api/state', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), computer: 'Mac', linux: false, connected, cable, ...(waits ? { installed: true } : {}) } }));
    await tab.route('**/api/here', (route) => route.fulfill({ json: { connected, cable } }));
    await tab.goto(link);
    if (waits) {
      await tab.getByRole('button', { name: 'Yes, it is mine' }).waitFor();
      await tab.waitForTimeout(600);
      await tab.locator('section', { has: tab.locator('#connected') }).screenshot({ path: WORK + 'phone-waits.png' });
      webp('phone-waits');
      return;
    }
    await tab.locator('#first li.next', { hasText: 'Dekko in PhoneBox' }).waitFor();
    await tab.waitForTimeout(600);
    await tab.locator('#first').screenshot({ path: WORK + 'first-steps.png' });
    await context.close();
  } finally {
    program.kill();
    box.stop();
    rmSync(home, { recursive: true, force: true });
  }
  webp('first-steps');
}

/** The settings page, with a home folder of its own. The preview on it has the same apps as the other pictures. */
async function settings(browser) {
  const home = mkdtempSync(tmpdir() + '/dekko-'), folder = home + '/.config/dekko/', state = home + '/.local/share/dekko/state/';
  const { browsers, shortcuts } = JSON.parse(readFileSync(ROOT + 'tools/pictures.json', 'utf8'));
  for (const path of [folder, state, home + '/Library/Caches']) mkdirSync(path, { recursive: true });
  const box = await standIn();
  writeFileSync(folder + 'config.json', JSON.stringify({ phonebox: box.address, browsers, shortcuts }));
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
    await tab.click('#add button:has-text("Keys")');
    await tab.getByLabel('Name', { exact: true }).fill('Save');
    await tab.getByLabel('Keys', { exact: true }).fill('cmd+s');
    await tab.locator('.glyphs button[title="save"]').click(); await tab.waitForTimeout(400);
    const alone = await tab.addStyleTag({ content: 'header { visibility: hidden; } #editor { padding: 28px !important; }' });
    await tab.locator('#editor').screenshot({ path: WORK + 'settings-keys.png' });
    await alone.evaluate((style) => style.remove());
    await tab.click('#editor button.danger');
    const music = tab.locator('#parts > *', { has: tab.getByText('Always music') });
    await tab.getByLabel('Always music').fill('Nuvio'); await tab.keyboard.press('Tab'); await tab.waitForTimeout(400);
    const bare = await tab.addStyleTag({ content: 'header { visibility: hidden; }' });      // it stays at the top and would lie over the first lines
    await music.screenshot({ path: WORK + 'settings-music.png' });
    await tab.getByLabel('Agents page').check();
    await tab.getByLabel('Finished sessions leave after').fill('15'); await tab.getByLabel('Finished sessions leave after').blur(); await tab.waitForTimeout(400);
    await tab.locator('#parts > *', { has: tab.getByLabel('Agents page') }).screenshot({ path: WORK + 'settings-agents.png' });
    await bare.evaluate((style) => style.remove());
    await tab.click('#picture');
    await tab.waitForTimeout(1500);
    writeFileSync(WORK + 'picture.png', Buffer.from((await tab.evaluate(() => document.getElementById('panel').toDataURL('image/png'))).split(',')[1], 'base64'));
    await context.close();
  } finally {
    program.kill();
    box.stop();
    rmSync(home, { recursive: true, force: true });
  }
  webp('settings');
  webp('settings-music');
  webp('settings-keys');
  webp('settings-agents');
  webp('picture');
}

// ---- scenes: photos of a real phone whose screen was made flat green, and the stills put in there

const MIXES = {   // picture: [scene, width, height, the photo's width and place, still, what else is on it]
  hero: ['side', 1920, 1080, [1920, 0, 0], 'shortcuts', ''],
  'desk-standby': ['clock', 2000, 1200, [2000, 0, -120], 'standby', ''],
  'desk-music': ['desk', 2000, 1200, [2000, 0, -120], 'music', ''],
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

// ---- the tiles of the README: a line, what it means, and the bare screen under it, moving. Two in a row at a computer, one on a phone.

// a number is the second a loop starts at, so that its first picture already shows what it is about
const TILES = {
  apps: ['Your apps, one tap away', 'Tap opens or hides one. Hold quits it.'],
  lyrics: ['Your song, with the lyrics', 'Tap a line and it plays from there.'],
  agents: ['The agent that waits for you', 'Claude Code, Codex and others. One tap, and its window is in front.'],
  tasks: ['What is left for today', 'Todoist, Apple Reminders, Obsidian or a text file.'],
  volume: ['The volume under your thumb', 'With sound output, Do Not Disturb, recording and lock.'],
  live: ['A light when an app listens', 'Red for the microphone or camera. One tap mutes it everywhere.'],
  standby: ['A clock when you lock', 'With your next meetings, and a button to join.', 1.7],
  commands: ['Buttons for your commands', 'Publish a site, start a server, turn the lights on.', 4],
};

async function tile(browser, name) {
  const [line, meaning, first = 0] = TILES[name], [width, height, side, top] = [820, 536, 30, 156], wide = width - 2 * side, high = Math.round(wide * 720 / 1560 / 2) * 2;
  const face = `@font-face{font-family:W;font-weight:400 900;font-stretch:75% 125%;src:url(${uri(ROOT + 'site/anek-wide.woff2', 'font/woff2')})}`;
  const shell = (inside, more = '') => `<!doctype html><meta charset="utf-8"><style>${font()}${face}body{background:none;font-family:W}</style><div style="position:absolute;inset:0;${more}">${inside}</div>`;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 }), tab = await context.newPage();
  const shoot = async (html, to, clip) => { writeFileSync(`${WORK}tile.html`, html); await tab.goto(pathToFileURL(`${WORK}tile.html`).href); await tab.evaluate(() => document.fonts.ready); await tab.waitForTimeout(150); await tab.screenshot({ path: to, omitBackground: true, clip }); };
  const still = name === 'live' ? `<img style="position:absolute;left:${side}px;top:${top}px;width:${wide}px;height:${high}px;border-radius:26px" src="${uri(OUT + 'live.webp', 'image/webp')}">` : '';
  await shoot(shell(`<b style="position:absolute;left:${side + 6}px;top:34px;font-size:43px;line-height:1;font-weight:680;font-stretch:104%;letter-spacing:-.022em;white-space:nowrap">${line}</b><span style="position:absolute;left:${side + 7}px;top:93px;font-size:24px;line-height:1.2;color:#b4b1aa;white-space:nowrap">${meaning}</span>${still}`, 'background:#1a1a1d;border-radius:40px'), `${WORK}tile-${name}.png`);
  if (still) tool('cwebp', '-quiet', '-metadata', 'none', '-q', 84, `${WORK}tile-${name}.png`, '-o', `${OUT}tile-${name}.webp`);
  else {
    await shoot(shell('', `background:#fff;border-radius:26px;width:${wide}px;height:${high}px`), `${WORK}tile-mask.png`, { x: 0, y: 0, width: wide, height: high });
    const folder = `${WORK}tile-${name}/`, pace = 15;
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder);
    ffmpeg('-i', `${WORK}${name}.mkv`, '-loop', 1, '-framerate', pace, '-i', `${WORK}tile-${name}.png`, '-loop', 1, '-framerate', pace, '-i', `${WORK}tile-mask.png`, '-filter_complex',
      `[0:v]crop=1560:720:180:108,fps=${pace},scale=${wide}:${high}:flags=lanczos,format=rgba[s];[2:v]alphaextract[m];[s][m]alphamerge=shortest=1[r];[1:v][r]overlay=${side}:${top}:shortest=1:format=auto,format=rgba`, `${folder}%04d.png`);
    const pictures = readdirSync(folder).sort().map((file) => folder + file);
    pictures.push(...pictures.splice(0, Math.round(first * pace)));
    tool('img2webp', '-loop', 0, '-kmin', 30, '-kmax', 45, '-d', Math.round(1000 / pace), '-lossy', '-exact', '-q', 74, '-m', 4, ...pictures, '-o', `${OUT}tile-${name}.webp`);
    rmSync(folder, { recursive: true });
  }
  await context.close();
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
if (wants(['first-steps']).length) await firstSteps(browser);
if (wants(['phone-waits']).length) await firstSteps(browser, true);
await each(wants(Object.keys(CARDS)), 2, (name) => card(browser, name));
if (wants(['devices']).length) webp('devices');
if (wants(['turn']).length) await turn(browser);
if (wants(['notes']).length) await notes(browser);
if (wants(['keys']).length) await keys(browser);
if (wants(['wallpapers']).length) await wallpapers(browser);
if (wants(['week-starts']).length) await weekStarts(browser);
if (wants(['kde']).length) await desktop(browser, 'kde', ['firefox', 'konsole', 'kate', 'elisa', 'thunderbird']);
if (wants(['gnome']).length) await desktop(browser, 'gnome', ['files', 'firefox', 'console', 'papers', 'geary']);
await each(wants(Object.keys(MIXES)), 1, (name) => mix(browser, name));
await browser.close();
// a browser of its own per film, and only two at once: more would stutter
const films = wants(Object.keys(SCENES)), stutters = [];
const film = async (name) => {
  for (let take = 1; ; take++) {
    const own = await openBrowser({ flat: true });
    try {
      if (await record(own, name) < 80) return;
    } finally { await own.close(); }
    if (take === 4) return stutters.push(name);
  }
};
await each(films.filter((name) => !SCENES[name].more), 2, film);
for (const name of films.filter((one) => SCENES[one].more)) {
  buildPictures(SCENES[name].more);
  await film(name);
  buildPictures();
}
films.filter((name) => name !== 'desk' && !stutters.includes(name)).forEach((name) => loop(name));
if (wants(['desk']).length) {
  const own = await openBrowser({ flat: true });
  await alive(own);
  await own.close();
  loop('desk', 'alive', 'scale=1280:-2:flags=lanczos', 68);
}
if (wants(['overview']).length) overview();
// "tiles" makes all of them from the films as they are; a film that was made anew brings its tile along
const tiled = Object.keys(TILES).filter((name) => !asked.length || ['tiles', 'tile-' + name, name].some((one) => asked.includes(one)));
if (tiled.length) {
  const own = await openBrowser({ flat: true });
  await each(tiled, 1, (name) => tile(own, name));
  await own.close();
}
if (stutters.length) throw new Error(`Close what keeps this Mac busy and film these again, they stutter: ${stutters.join(', ')}`);
