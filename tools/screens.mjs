// Photographs the pages of the panel for the phone in the website's pictures: node tools/screens.mjs, then tools/desk.py. Into build/screens.
// Needs a Chromium browser.
import { mkdirSync } from 'node:fs';
import { ROOT, moveClock, openBrowser } from '../tests/browser/deck.mjs';
import { serveWebsite } from '../tests/browser/website.mjs';

const OUT = ROOT + 'build/screens/', site = await serveWebsite('site-screens'), browser = await openBrowser({ flat: true });
mkdirSync(OUT, { recursive: true });
const SCREENS = {
  keys: ({ mac, demo }) => { mac.turn('shortcuts'); demo.show('shortcuts'); }, music: ({ mac, demo }) => { mac.turn('music'); demo.show('music'); }, tasks: ({ mac, demo }) => { mac.turn('tasks'); demo.show('tasks'); },
  lyrics: ({ mac, demo }) => { mac.turn('music'); demo.show('music'); mac.run('next'); mac.position = 38; mac.run('lyrics', 1); mac.tick(); },
  agents: ({ mac, demo }) => { mac.turn('agents'); demo.show('agents'); },
  controls: ({ mac }) => mac.turn('controls'), standby: ({ mac }) => mac.lock(true),
  live: ({ mac, demo }) => { mac.turn('shortcuts'); demo.show('shortcuts'); mac.call(true); },
  theme: ({ mac, demo }) => { mac.turn('shortcuts'); demo.show('shortcuts'); mac.push('theme', demo.themes['tokyo-night']); },
};
const only = process.argv.slice(2);
await Promise.all(Object.entries(SCREENS).filter(([name]) => !only.length || only.includes(name)).map(async ([name, act]) => {
  const context = await browser.newContext({ viewport: { width: 1560, height: 720 } }), tab = await context.newPage();
  await moveClock(context, new Date(2026, 11, 25, 10, 9));
  await tab.goto(site.address + '/demo.html?bare');
  await tab.waitForFunction(() => window.demo?.mac);
  await tab.waitForTimeout(900);
  await tab.evaluate(() => { const { mac } = window.demo; if (mac.playing) mac.run('play'); mac.position = 0; mac.running.clear(); mac.push('running', []); mac.tick(); });
  await tab.evaluate(`(${act})({ mac: window.demo.mac, demo: window.demo })`);
  await tab.waitForTimeout(1600);
  await tab.screenshot({ path: `${OUT}${name}.png` });
  await context.close();
}));
await browser.close(); site.close();
