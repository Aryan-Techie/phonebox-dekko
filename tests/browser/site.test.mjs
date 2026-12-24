// The website: the demo in its phone, the eyes, and the page as the computer that the phone controls.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ROOT, openBrowser } from './deck.mjs';

const FOLDER = ROOT + 'build/site-test/', TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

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
    await tab.getByRole('button', { name: 'Lock this page' }).waitFor();
    assert.equal(await tab.getByText('Fill this screen').isVisible(), false, 'only on a phone');

    const pupil = () => tab.evaluate(() => Number(document.querySelector('#eyes i').style.getPropertyValue('--x')));
    await tab.mouse.move(1200, 500);
    assert.ok(await pupil() > 0);
    await tab.mouse.move(20, 500);
    assert.ok(await pupil() < 0);

    await press('Play a song');
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow.demo.page === 'music');
    await press('Lock this page');
    assert.equal(await demo('mac.locked'), true);
    assert.equal(await tab.locator('#eyes.asleep').count(), 1);
    await tab.locator('#night').click({ position: { x: 20, y: 20 } });
    assert.equal(await demo('mac.locked'), false, 'a tap on the page unlocks it');
    assert.equal(await tab.locator('#eyes.asleep').count(), 0);

    await tab.evaluate(() => document.getElementById('demo').contentWindow.demo.mac.run('lock'));      // the phone's own button
    assert.equal(await tab.locator('#eyes.asleep').count(), 1);
    await tab.waitForTimeout(700);      // the phone slides to Standby
    await tab.keyboard.press('Enter');
    assert.equal(await demo('mac.locked'), false, 'and so does a key');

    await tab.evaluate(() => document.getElementById('demo').contentWindow.demo.mac.go('music'));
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

  /** The page with a look at what its phone does, and errors that end the test. */
  async function visit() {
    const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } }), wrong = [];
    tab.on('pageerror', (error) => wrong.push(String(error)));
    await tab.goto(address);
    await tab.getByRole('button', { name: 'Lock this page' }).waitFor();
    return {
      tab, wrong,
      run: (id, value) => tab.evaluate(([what, how]) => document.getElementById('demo').contentWindow.demo.mac.run(what, how), [id, value]),
      running: () => tab.evaluate(() => document.getElementById('demo').contentWindow.demo.mac.data.push['dekko-running'].data),
      heard: (wanted) => tab.waitForFunction((want) => { const now = sound.state; return Object.entries(want).every(([name, value]) => (typeof value === 'number' && name === 'volume' ? Math.abs(now.volume - value) < .02 : now[name] === value)); }, wanted, { timeout: 8000 }),
    };
  }

  it('plays what the phone plays, as loud as the phone says', async () => {
    const { tab, run, heard, wrong } = await visit();
    assert.equal(await tab.evaluate(() => sound.state.heard), false, 'quiet until somebody asks');
    await tab.getByRole('button', { name: 'Play a song' }).click();
    await heard({ heard: true, song: 0, volume: .42 ** 1.7 });
    await tab.locator('#rings i').first().waitFor({ state: 'attached' });      // the page moves with it
    const colour = () => tab.evaluate(() => document.documentElement.style.getPropertyValue('--sky')), first = await colour();
    await run('next');
    await heard({ heard: true, song: 1 });
    assert.notEqual(await colour(), first, 'every song has its colour');
    await run('volume', 80);
    await heard({ volume: .8 ** 1.7 });
    await run('mute');
    await heard({ volume: 0 });
    await run('seek', 100000);
    await tab.waitForTimeout(300);
    const { count, part } = await tab.evaluate(() => sound.beat());
    assert.ok(Math.abs((count + part) * 60 / 112 - (100.3 % (96 * 60 / 112))) < 1.5, 'plays from where the phone says');
    await run('play');
    await heard({ heard: false });
    await tab.getByRole('button', { name: 'Play a song' }).click();
    await heard({ heard: true });
    await tab.getByRole('button', { name: 'Pause the song' }).click();
    await heard({ heard: false });
    await run('play');
    await heard({ heard: true });
    await run('sleep');
    await heard({ heard: false });
    assert.deepEqual(wrong, []);
    await tab.close();
  });

  it('opens on the page what the phone opens, puts it back, and quits it', async () => {
    const { tab, run, running, wrong } = await visit(), prints = tab.locator('.print');
    assert.deepEqual(await running(), []);
    await run('open-photos');
    await prints.nth(5).waitFor();
    assert.equal(await tab.locator('.print .eye').count(), 12);
    await tab.waitForTimeout(900);
    await run('task-done', 3);
    await tab.locator('.print.done', { hasText: 'Water the plants' }).waitFor();
    await run('open-photos');
    await tab.waitForFunction(() => [...document.querySelectorAll('.print')].every((print) => print.hidden));
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow.demo.mac.data.push['dekko-running'].data.includes('photos'), null, { timeout: 3000 });      // back in the phone, still running

    const names = ['messages', 'mail', 'notes', 'terminal', 'editor', 'calendar', 'photos', 'files', 'team-chat', 'music', 'charts', 'settings', 'browser', 'sketches'];
    for (const name of names) { await run('open-' + name); assert.equal(await tab.evaluate((app) => desk.isShown(app), name), true, name); }
    await tab.waitForTimeout(900);
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
    for (const name of names) await run('close-' + name);
    await tab.waitForFunction(() => !document.querySelector('.thing, .paper, .bars'));

    await run('open-mail');
    await tab.waitForTimeout(900);
    await tab.locator('.letter').hover();
    await tab.getByRole('button', { name: 'Quit Mail' }).click();
    await tab.waitForFunction(() => !document.querySelector('.letter'));
    await tab.waitForTimeout(400);
    assert.deepEqual(await running(), [], 'its dot on the phone is gone too');
    assert.deepEqual(wrong, []);
    await tab.close();
  });

  it('does what the controls say', async () => {
    const { tab, run, wrong } = await visit(), sky = () => tab.evaluate(() => document.documentElement.style.getPropertyValue('--sky'));
    await run('dnd');
    assert.equal(await tab.locator('body.dusk').count(), 1);
    const dusk = await sky();
    await run('dnd');
    assert.notEqual(await sky(), dusk);
    await run('screenshot');
    assert.match(await tab.getByRole('link', { name: 'Save this picture' }).getAttribute('href'), /^blob:/);
    await run('record');
    await tab.locator('.rec').waitFor();
    for (let i = 0; i < 20; i++) await tab.mouse.move(100 + i * 20, 200 + i * 5);
    await run('record');
    await tab.locator('.ghost').waitFor({ state: 'attached' });
    assert.equal(await tab.locator('.rec').count(), 0);
    await run('open-publish');
    await tab.locator('.rocket').waitFor();
    await run('close-publish');
    await tab.locator('.rocket').waitFor({ state: 'detached' });
    await run('screens-off');
    await tab.locator('#night').click({ position: { x: 20, y: 20 } });
    await run('screen-saver');
    await tab.locator('#saver').click();
    assert.equal(await tab.locator('#saver').count(), 0);
    await tab.getByRole('button', { name: 'Announce a meeting' }).click();
    await run('join', 21);
    await tab.getByRole('button', { name: 'Leave' }).waitFor();
    assert.deepEqual(wrong, []);
    await tab.close();
  });

  it('fits a phone', async () => {
    const tab = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    await tab.goto(address);
    assert.ok(await tab.getByText('Fill this screen').isVisible());
    await tab.getByRole('button', { name: 'Open Photos' }).click();
    await tab.locator('.print').nth(5).waitFor();
    await tab.waitForTimeout(700);
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
  });
});
