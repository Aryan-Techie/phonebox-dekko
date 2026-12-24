// The website: the demo in its phone, the eyes, and the buttons that make things happen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ROOT, openBrowser } from './deck.mjs';

const FOLDER = ROOT + 'build/site-test/', TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

describe('The website', () => {
  let browser, server, address;
  before(async () => {
    execFileSync('python3', [ROOT + 'tools/site.py', FOLDER]);
    server = createServer((request, answer) => {
      const name = new URL(request.url, 'http://x').pathname.slice(1) || 'index.html';
      try { answer.writeHead(200, { 'content-type': TYPES[extname(name)] || 'text/plain' }).end(readFileSync(FOLDER + name)); } catch { answer.writeHead(404).end(); }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    address = `http://127.0.0.1:${server.address().port}/`;
    browser = await openBrowser();
  });
  after(async () => { await browser?.close(); server?.close(); });

  it('shows the demo, follows the pointer, and asks nobody else for anything', async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } }), wrong = [];
    await tab.addInitScript(() => { delete window.Touch; delete window.TouchEvent; });      // as in Safari and Firefox on a computer
    tab.on('pageerror', (error) => wrong.push(String(error)));
    tab.on('response', (response) => { if (!response.url().startsWith(address) && !response.url().startsWith('data:') || response.status() >= 400) wrong.push(response.url()); });
    await tab.goto(address);
    const demo = (path) => tab.evaluate((name) => name.split('.').reduce((value, key) => value[key], document.getElementById('demo').contentWindow.demo), path);
    const press = (name) => tab.getByRole('button', { name }).click();
    await tab.getByRole('button', { name: 'Lock the computer' }).waitFor();
    assert.equal(await tab.getByText('Fill this screen').isVisible(), false, 'only on a phone');

    const pupil = () => tab.evaluate(() => Number(document.querySelector('#eyes i').style.getPropertyValue('--x')));
    await tab.mouse.move(1200, 500);
    assert.ok(await pupil() > 0);
    await tab.mouse.move(20, 500);
    assert.ok(await pupil() < 0);

    await press('Play some music');
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow.demo.page === 'music');
    await press('Lock the computer');
    assert.equal(await demo('mac.locked'), true);
    assert.equal(await tab.locator('#eyes.asleep').count(), 1);
    await press('Open the controls');
    assert.equal(await demo('mac.locked'), false, 'a page to look at wakes it');
    assert.equal(await tab.locator('#eyes.asleep').count(), 0);

    await tab.evaluate(() => document.getElementById('demo').contentWindow.demo.mac.run('lock'));      // the phone's own button
    assert.equal(await tab.locator('#eyes.asleep').count(), 1);
    await press('Unlock the computer');
    assert.equal(await demo('mac.locked'), false);

    await press('Play some music');
    await tab.locator('#phone').scrollIntoViewIfNeeded();
    await tab.waitForTimeout(700);
    const box = await tab.locator('#demo').boundingBox(), y = box.y + box.height * .9;
    await tab.mouse.move(box.x + box.width * .4, y);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * .7, y, { steps: 5 });
    await tab.mouse.up();
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow.demo.page === 'shortcuts', null, { timeout: 5000 });      // a mouse swipes too

    const colour = () => tab.evaluate(() => document.documentElement.style.getPropertyValue('--sky'));
    await press('Gruvbox');
    assert.equal(await colour(), (await demo('themes')).gruvbox.accent);
    assert.deepEqual(wrong, []);
  });

  it('fits a phone', async () => {
    const tab = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    await tab.goto(address);
    assert.ok(await tab.getByText('Fill this screen').isVisible());
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
  });
});
