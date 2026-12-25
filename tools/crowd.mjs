// Makes docs/media/crowd.webp, the pictures on the glass of the website's phones, from the demo itself: node tools/crowd.mjs
// crowd-small.webp is the same in half the size, for small screens.
//
// Their order is that of PAGES in site/shapes.js. Tasks and the clock are drawn by the website (site/pictures.js). Needs a Chromium browser.
import { readFileSync, writeFileSync } from 'node:fs';
import { ROOT, buildDemo, openBrowser, openDeck } from '../tests/browser/deck.mjs';

const WIDE = 768, HIGH = 354, COLUMNS = 4;
const THEMES = ['dekko', 'tokyo-night', 'catppuccin', 'gruvbox', 'nord', 'rose-pine', 'everforest', 'kanagawa', 'latte'];
const ICONS = { messages: '#0f5e25', mail: '#0b3f8f', notes: '#8a6400', terminal: '#1d2126', editor: '#3f1d78', calendar: '#8d1c17', photos: '#7c1f4a', files: '#0f5487', sketches: '#8d4300', publish: '#075f55', browser: '#0f3f9c', 'team-chat': '#4a2280', music: '#8b1438', charts: '#0c5a2b', settings: '#55585f' };

buildDemo('crowd');
const browser = await openBrowser({ flat: true });

/** One page of the phone, after `act` was done to it. */
async function page(name, act = () => {}, value) {
  const { tab, context } = await openDeck(browser, { page: name, scale: 2, time: new Date(2026, 11, 25, 10, 9) });
  await tab.waitForTimeout(1500);
  await tab.evaluate(act, value);
  await tab.waitForTimeout(1900);
  const picture = await tab.screenshot();
  await context.close();
  return { src: 'data:image/png;base64,' + picture.toString('base64') };
}
const icon = ([name, colour]) => ({ src: 'data:image/webp;base64,' + readFileSync(`${ROOT}demo/icons/${name}.webp`, 'base64'), colour });

const pictures = [...await Promise.all([
  page('shortcuts'), page('music'), page('music', () => demo.mac.run('next')), page('music', () => { demo.mac.run('next'); demo.mac.run('next'); }),
  page('standby'), page('tasks'), page('controls'), page('music', () => demo.mac.run('lyrics', 1)),
  ...THEMES.map((theme, i) => page(['shortcuts', 'standby', 'tasks'][i % 3], (id) => demo.mac.push('theme', id === 'dekko' ? false : demo.themes[id]), theme)),
]), ...Object.entries(ICONS).map(icon)];

const desk = await browser.newPage(), sheets = await desk.evaluate(async ([all, wide, high, columns]) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide * columns, height: high * Math.ceil(all.length / columns) }), pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  for (const [i, { src, colour }] of all.entries()) {
    const image = new Image(), x = i % columns * wide, y = Math.floor(i / columns) * high;
    image.src = src;
    await image.decode();
    if (!colour) { pen.drawImage(image, x, y, wide, high); continue; }
    const light = pen.createRadialGradient(x + wide / 2, y, 0, x + wide / 2, y, wide * .62), [r, g, b] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
    light.addColorStop(0, colour);
    light.addColorStop(1, `rgb(${[r, g, b].map((part) => Math.round(part * .45)).join()})`);
    pen.fillStyle = light;
    pen.fillRect(x, y, wide, high);
    const round = new Path2D(), left = x + (wide - 236) / 2, top = y + (high - 236) / 2;
    round.roundRect(left, top, 236, 236, 54);
    pen.save();
    Object.assign(pen, { shadowColor: '#00000059', shadowBlur: 30, shadowOffsetY: 18, fillStyle: colour });
    pen.fill(round);
    pen.restore();
    pen.save();
    pen.clip(round);
    pen.drawImage(image, left, top, 236, 236);
    pen.restore();
  }
  const small = Object.assign(document.createElement('canvas'), { width: canvas.width / 2, height: canvas.height / 2 }), ink = small.getContext('2d');
  ink.imageSmoothingQuality = 'high';
  ink.drawImage(canvas, 0, 0, small.width, small.height);
  return { crowd: canvas.toDataURL('image/webp', .8), 'crowd-small': small.toDataURL('image/webp', .8) };
}, [pictures, WIDE, HIGH, COLUMNS]);
await browser.close();
for (const [name, sheet] of Object.entries(sheets)) {
  const file = Buffer.from(sheet.split(',')[1], 'base64');
  writeFileSync(`${ROOT}docs/media/${name}.webp`, file);
  console.log(`${name}: ${pictures.length} pictures, ${Math.round(file.length / 1024)} KB`);
}
