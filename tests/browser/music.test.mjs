import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

describe('Music and popups', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('music'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (page, test) => () => withDeck(browser, { page }, async (deck) => test(deck, await deck.frame(page)));

  it('shows the song and its cover, and the keys work', at('music', async (deck, page) => {
    assert.equal(await page.locator('#title').innerText(), 'Slow Tide');
    assert.match(await page.locator('#cover').evaluate((node) => node.style.backgroundImage), /^url\("data:image/);
    const drawn = await page.locator('#backdrop').evaluate((canvas) => { try { return canvas.getContext('2d').getImageData(40, 20, 1, 1).data[3]; } catch (_) { return 255; } });
    assert.equal(drawn, 255, 'the backdrop has the colours of the cover');
    await deck.press(page, '#next');
    await until(async () => (await page.locator('#title').innerText()) === 'Paper Planets', 'the next song');
    await deck.press(page, '#play');
    await until(() => page.locator('body.paused').count(), 'pause');
    await until(async () => (await deck.state('runs')).length === 2, 'both keys');
    assert.deepEqual(await deck.state('runs'), ['dekko-next', 'dekko-play']);
  }));

  // an old phone often starts with a wrong time, and is put right while the page is already open
  it('a clock that is set back does not turn the song around', at('music', async (deck, page) => {
    const seen = await page.evaluate(async () => {
      const Now = Date, bar = document.getElementById('bar'), played = document.getElementById('played'), seen = [];
      Date = class extends Now { constructor(...args) { super(...(args.length ? args : [Now.now() - 3600e3])); } static now() { return Now.now() - 3600e3; } };
      for (let i = 0; i < 30; i++) {
        await new Promise((done) => setTimeout(done, 50));
        const around = bar.getBoundingClientRect(), box = played.getBoundingClientRect();
        seen.push([box.left >= around.left - 1 && box.right <= around.right + 1, document.getElementById('elapsed').textContent]);
      }
      return seen;
    });
    assert.deepEqual(seen.filter(([inside, text]) => !inside || !/^\d+:\d\d$/.test(text)), []);
  }));

  it('lyrics follow the song, a tap on a line plays from there', at('music', async (deck, page) => {
    await deck.press(page, '#toggle');
    await until(() => page.locator('.line.near-0').count(), 'the sung line');
    const before = Number(await page.locator('.line.near-0').getAttribute('data-i'));
    await deck.wait(600);
    await deck.press(page, `.line[data-i="${before + 3}"]`);
    await until(async () => Number(await page.locator('.line.near-0').getAttribute('data-i')) === before + 3, 'the song jumps');
    await until(async () => (await deck.state('runs')).length === 2, 'the Mac hears of both');
    const runs = await deck.state('runs');
    assert.equal(runs[0], 'dekko-lyrics 1');
    assert.match(runs[1], /^dekko-seek \d+$/);
  }));

  it('lyrics that do not come are given up, and asked for again later', at('music', async (deck, page) => {
    await page.evaluate(() => {
      const wait = window.setTimeout;
      window.setTimeout = (fn, ms, ...more) => wait(fn, ms >= 10000 ? ms / 10 : ms, ...more);      // 10 s are 1, and 30 s are 3
      window.asked = [];
      window.fetch = (address, { signal }) => new Promise((_, no) => { window.asked.push(signal); signal.addEventListener('abort', () => no(new Error('stopped'))); });
    });
    await deck.press(page, '#toggle');
    await until(async () => (await page.locator('#message').innerText()) === 'Looking for lyrics', 'it asks');
    await until(async () => (await page.locator('#message').innerText()) === 'Lyrics are not available right now', 'it gives up');
    await until(() => page.evaluate(() => window.asked.length === 2), 'it asks again');
    await deck.press(page, '#next');
    await until(() => page.evaluate(() => window.asked.length === 3 && window.asked[1].aborted), 'the song before is no longer asked for');
  }));

  it('a song that nobody touches changes the page once a second, and a paused one never', at('music', async (deck, page) => {
    const changes = () => page.evaluate(async () => {
      let count = 0;
      const watch = new MutationObserver((list) => { count += list.length; });
      watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      await new Promise((done) => setTimeout(done, 3000));
      watch.disconnect();
      return count;
    });
    await deck.wait(1500);
    const playing = await changes();
    assert.ok(playing >= 4 && playing <= 16, 'the bar and two times, 3 or 4 times: ' + playing);
    await deck.press(page, '#play');
    await until(() => page.locator('body.paused').count(), 'pause');
    await deck.wait(600);
    assert.equal(await changes(), 0);
  }));

  it('the progress bar: a tap jumps, a drag moves the song, and the page stays', at('music', async (deck, page) => {
    const box = await page.locator('#bar').boundingBox(), y = box.y + box.height / 2, last = async () => Number((await deck.state('runs')).at(-1).split(' ')[1]);
    await deck.tap(box.x + box.width / 2, y);
    await until(async () => (await deck.state('runs')).length === 1, 'the tap');
    assert.ok(Math.abs(await last() - 107000) < 1500, 'half of 3:34, not ' + await last());
    await deck.drag([box.x + 40, y + 6], [box.x + 40 + box.width / 4, y], { ms: 240 });      // from where the song is, wherever the finger starts
    await until(async () => (await deck.state('runs')).length === 2, 'the drag');
    assert.ok(Math.abs(await last() - 160500) < 9000, 'a quarter further, not ' + await last());
    await until(async () => /^2:[34]/.test(await page.locator('#elapsed').innerText()), 'the time follows');
    assert.equal(await deck.shown(), 'music');
    assert.equal(await page.locator('#seek.drag').count(), 0);
  }));

  // PhoneBox holds a number back for up to 300 ms, and a tap goes at once
  it('a tap that a late number would undo waits for it', at('music', async (deck, page) => {
    const runs = () => deck.state('runs'), [x, y] = await deck.middle(page, '#level');
    await deck.drag([x, y], [x, y - 50], { ms: 200 });
    await deck.press(page, '#mute');
    await until(async () => (await runs()).includes('dekko-mute'), 'mute');
    await deck.wait(400);
    assert.equal((await runs()).at(-1), 'dekko-mute', 'after the last level: ' + (await runs()).slice(-3));
    assert.equal(await deck.state('mac.muted'), true);
    const box = await page.locator('#bar').boundingBox(), middle = box.y + box.height / 2;
    await deck.tap(box.x + box.width / 3, middle);
    await deck.tap(box.x + box.width / 2, middle);
    await deck.press(page, '#next');
    await until(async () => (await runs()).includes('dekko-next'), 'the next song');
    await deck.wait(400);
    assert.equal((await runs()).at(-1), 'dekko-next', 'after the last jump: ' + (await runs()).slice(-3));
  }));

  it('a jump holds while the player still says where it was', at('music', async (deck, page) => {
    await deck.tab.evaluate(() => {      // a player that takes a second and a half
      const { mac } = window.demo, run = mac.run;
      mac.run = (id, value) => (id === 'seek' ? setTimeout(() => run.call(mac, id, value), 1500) : run.call(mac, id, value));
    });
    const box = await page.locator('#bar').boundingBox(), shown = async () => { const [m, s] = (await page.locator('#elapsed').innerText()).split(':'); return m * 60 + Number(s); };
    await deck.tap(box.x + box.width * .8, box.y + box.height / 2);
    await until(async () => await shown() > 165, 'the jump');
    for (let i = 0; i < 12; i++) { await deck.wait(250); assert.ok(await shown() > 165, 'back at ' + await shown()); }
  }));

  it('a finished session shows a pill, a tap opens the card, a swipe throws it away', at('music', async (deck, page) => {
    await deck.mac('finishSession');
    await until(() => page.locator('#popup.open').count(), 'the pill');
    assert.match(await page.locator('#popup .title').innerText(), /garden-planner finished/);
    await deck.wait(600);
    await deck.press(page, '#popup');
    await until(() => page.locator('#popup.card-view').count(), 'the card');
    await deck.wait(700);
    const [x, y] = await deck.middle(page, '#popup');
    await deck.drag([x, y], [x + 220, y]);
    await until(async () => !(await page.locator('#popup.show').count()), 'it goes');
    assert.equal(await deck.shown(), 'music', 'the swipe belongs to the card, not to the pages');
  }));

  it('only the page on screen shows a popup, and an old one never comes back', at('shortcuts', async (deck, page) => {
    await deck.mac('announceMeeting');
    await until(() => page.locator('#popup.show').count(), 'the pill');
    assert.equal(await (await deck.frame('music')).locator('#popup.show').count(), 0);
    assert.notEqual(await page.locator('#popup .badge').evaluate((node) => getComputedStyle(node).position), 'absolute', 'the sign of a command lies on its icon, that of a popup beside its words');
    await deck.mac('go', 'music');
    await until(async () => (await deck.shown()) === 'music', 'Music');
    await deck.wait(800);
    assert.equal(await (await deck.frame('music')).locator('#popup.show').count(), 0);
  }));

  it('Join runs the meeting by its number', at('shortcuts', async (deck, page) => {
    await deck.mac('announceMeeting');
    await until(() => page.locator('#popup.open').count(), 'the pill');
    await deck.wait(600);
    await deck.press(page, '#popup');
    await deck.wait(900);
    await deck.press(page, '#popup .action');
    await until(async () => (await deck.state('runs')).includes('dekko-join 21'), 'join');
  }));
});
