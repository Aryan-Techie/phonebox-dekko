// Photographs the pieces of the panel for the front page, into build/front: node tools/front.mjs, then tools/front.py. Needs a Chromium browser.
// They come from the demo of this website, so every name, task and song in them is invented. pieces.json says where a card's round corners are:
// tools/front.py cuts them out, so that the cards lie on the page by themselves.
import { mkdirSync, writeFileSync } from 'node:fs';
import { ROOT, frameOf, moveClock, openBrowser } from '../tests/browser/deck.mjs';
import { serveWebsite } from '../tests/browser/website.mjs';

const OUT = ROOT + 'build/front/', site = await serveWebsite('site-front'), browser = await openBrowser({ flat: true });
mkdirSync(OUT, { recursive: true });
const LYING = [780, 360], STUDIO = [805, 360], UPRIGHT = [390, 700];
const go = (page) => `mac.turn('${page}'); demo.show('${page}');`, song = 'mac.position = 47000; mac.run("lyrics", 1); mac.run("play");';
const theme = (name) => `${go('shortcuts')} mac.push('theme', demo.themes['${name}']);`;
// name: [window, pixels for each of its pixels, what the panel does, page and card that are cut out (nothing: the whole screen), and what is held down before]
const PIECES = {
  apps: [STUDIO, 2.6, go('shortcuts')],      // as wide as the screen in the studio photo
  clock: [STUDIO, 2.6, 'mac.lock(true);'],
  // the openings of the other pages
  'stand-music': [STUDIO, 2.6, go('music') + 'mac.position = 47000; mac.run("play");'],
  'stand-lyrics': [STUDIO, 2.6, go('music') + song],
  'stand-tasks': [STUDIO, 2.6, go('tasks')],
  'stand-agents': [STUDIO, 2.6, go('agents')],
  'stand-live': [STUDIO, 2.6, go('shortcuts') + 'mac.call(true);'],
  'stand-controls': [STUDIO, 2.6, go('shortcuts') + 'mac.turn("controls");'],
  'stand-theme': [STUDIO, 2.6, theme('tokyo-night')],
  'stand-month': [STUDIO, 2.6, 'mac.pauseSince(Date.now() - 360e3); mac.push("meetings", { calendars: [], events: [] }); mac.lock(true);'],      // Standby as it is without calendars, and in the file of /clock/
  music: [LYING, 2.9, go('music') + song],
  'music-hand': [[390, 640], 2.4, go('music') + song],
  sessions: [[390, 606], 3.2, go('agents'), 'agents', '#sessions'],
  limits: [[390, 700], 3, go('agents'), 'agents', '.account'],
  today: [[390, 760], 3, go('tasks'), 'tasks', '#today'],
  'task-menu': [LYING, 3, go('tasks'), 'tasks', '#menu .sheet', '.task[data-n="4"] h2'],
  controls: [LYING, 3.1, "mac.turn('controls'); mac.run('record');", 'shortcuts', '.card'],
  'controls-hand': [[390, 700], 2.4, "mac.turn('controls'); mac.run('record');", 'shortcuts', '.card'],
  live: [LYING, 3, go('shortcuts') + 'mac.call(true);'],
  'live-off': [LYING, 3, go('shortcuts') + 'mac.call(true); mac.run("microphone");'],
  tablet: [[1024, 768], 1.9, go('music')],
  ...Object.fromEntries(['dekko', 'tokyo-night', 'gruvbox', 'rose-pine', 'latte'].flatMap((name) => [[`theme-${name}`, [LYING, 2.6, theme(name)]], [`theme-hand-${name}`, [UPRIGHT, 2.4, theme(name)]]])),
};
const only = process.argv.slice(2), corners = {};
const queue = Object.entries(PIECES).filter(([name]) => !only.length || only.includes(name));
await Promise.all(Array.from({ length: 5 }, async () => {
  while (queue.length) {
    const [name, [[width, height], scale, act, page, card, held]] = queue.shift();
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale }), tab = await context.newPage();
    await moveClock(context, new Date(2026, 11, 25, 10, 9));
    await tab.goto(site.address + '/demo.html?bare');
    await tab.waitForFunction(() => window.demo?.mac);
    await tab.waitForTimeout(900);
    await tab.evaluate(() => { const { mac } = window.demo; if (mac.playing) mac.run('play'); mac.position = 0; mac.running = new Set(['whatsapp', 'claude', 'vs-code', 'todoist']); mac.push('running', [...mac.running]); mac.tick(); });
    await tab.evaluate(`{ const { mac } = demo; ${act} }`);
    await tab.waitForTimeout(act.includes('pauseSince') ? 8000 : 2000);      // the song stays above the page for some seconds
    if (held) {
      const box = await (await frameOf(tab, page)).locator(held).first().boundingBox();
      await tab.mouse.move(box.x + 30, box.y + box.height / 2);
      await tab.mouse.down();
      await tab.waitForTimeout(1200);
      await tab.mouse.up();
      await tab.waitForTimeout(700);
    }
    if (card) {
      const found = [];
      for (const frame of [await frameOf(tab, page), ...(await frameOf(tab, page)).childFrames()]) for (const node of await frame.locator(card).all()) {
        const box = await node.boundingBox();
        if (box?.width && box.x >= 0 && box.y > -2 && box.x < width && box.y < height && await node.isVisible()) found.push({ ...box, scale, round: await node.evaluate((one) => getComputedStyle(one).borderRadius) });
      }
      corners[name] = found;
    }
    await tab.screenshot({ path: `${OUT}${name}.png` });
    await context.close();
  }
}));
if (!only.length) writeFileSync(OUT + 'pieces.json', JSON.stringify(corners, null, 1));
await browser.close(); site.close();
