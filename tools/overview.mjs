// Photographs parts of the panel's screens for the page /overview/, into build/overview: node tools/overview.mjs, then tools/overview.py.
// Needs a Chromium browser.
import { mkdirSync } from 'node:fs';
import { ROOT, moveClock, openBrowser } from '../tests/browser/deck.mjs';
import { serveWebsite } from '../tests/browser/website.mjs';

const OUT = ROOT + 'build/overview/', site = await serveWebsite('site-overview'), browser = await openBrowser({ flat: true });
mkdirSync(OUT, { recursive: true });
const RUNS = ['whatsapp', 'claude', 'vs-code', 'todoist'];
// what the phone shows, and which part of its 780 by 360 pixels is taken: left, top, width, height
const PARTS = {
  apps: [[0, 0, 780, 360], ({ mac, demo }, runs) => { mac.turn('shortcuts'); demo.show('shortcuts'); for (const one of runs) mac.running.add(one); mac.push('running', runs); }],
  'apps-hand': [[0, 0, 470, 257], ({ mac, demo }, runs) => { mac.turn('shortcuts'); demo.show('shortcuts'); for (const one of runs) mac.running.add(one); mac.push('running', runs); }],
  music: [[54, 0, 600, 360], ({ mac, demo }) => { mac.turn('music'); demo.show('music'); mac.run('next'); mac.position = 38000; mac.run('lyrics', 1); mac.run('play'); }],
  tasks: [[11, 11, 374, 338], ({ mac, demo }) => { mac.turn('tasks'); demo.show('tasks'); }],
  live: [[190, 0, 400, 128], ({ mac, demo }) => { mac.turn('shortcuts'); demo.show('shortcuts'); mac.call(true); }],
};
const only = process.argv.slice(2);
await Promise.all(Object.entries(PARTS).filter(([name]) => !only.length || only.includes(name)).map(async ([name, [[x, y, width, height], act]]) => {
  const context = await browser.newContext({ viewport: { width: 780, height: 360 }, deviceScaleFactor: Math.min(3, 1720 / width) }), tab = await context.newPage();
  await moveClock(context, new Date(2026, 11, 25, 10, 9));
  await tab.goto(site.address + '/demo.html?bare');
  await tab.waitForFunction(() => window.demo?.mac);
  await tab.waitForTimeout(900);
  await tab.evaluate(() => { const { mac } = window.demo; if (mac.playing) mac.run('play'); mac.position = 0; mac.running.clear(); mac.push('running', []); mac.tick(); });
  await tab.evaluate(`(${act})({ mac: window.demo.mac, demo: window.demo }, ${JSON.stringify(RUNS)})`);
  await tab.waitForTimeout(1800);
  await tab.screenshot({ path: `${OUT}${name}.png`, clip: { x, y, width, height } });
  await context.close();
}));
await browser.close(); site.close();
