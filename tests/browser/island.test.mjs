import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

const MINUTE = 60e3, tile = [{ name: 'Save', keys: 'cmd+s', glyph: 'save' }];
const runs = (deck) => deck.state('runs');
const has = (page, part) => page.evaluate((name) => { const node = document.getElementById('island'); return !!node && node.classList.contains('show') && node.classList.contains('has-' + name); }, part);
const box = (page, selector) => page.evaluate((name) => { const { left, right, top, bottom } = document.querySelector(name).getBoundingClientRect(); return { left, right, top, bottom }; }, selector);
const look = (page) => page.evaluate(() => { const song = document.getElementById('song'); return song.classList.contains('plays') ? 'plays' : 'stands'; });
/** How often the bars changed in one second. All five in one go: each time makes the phone draw. */
const moving = (page, ms = 1000) => page.evaluate((time) => new Promise((done) => {
  let times = 0;
  new MutationObserver(() => { times++; }).observe(document.querySelector('.bars'), { subtree: true, attributes: true, attributeFilter: ['style'] });
  setTimeout(() => done(Math.round(times / time * 1000)), time);
}), ms);
const shows = (page, part = 'song') => until(() => has(page, part), part + ' in the island');
const gone = (page, part = 'song', ms) => until(async () => !(await has(page, part)), 'no ' + part + ' in the island', ms);

describe('The song at the upper edge', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('island', { shortcuts: { more: [{ name: 'One', grid: tile }] } }); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (name, test, more) => () => withDeck(browser, { page: name, ...more }, async (deck) => test(deck, await deck.frame(name)));

  for (const name of ['shortcuts', 'tasks', 'agents', 'stopwatch', 'more-one']) it('is on ' + name + ': a tap pauses, another plays on, and the page stays', at(name, async (deck, page) => {
    await shows(page);
    assert.equal(await look(page), 'plays');
    assert.match(await page.locator('#song .art').evaluate((node) => node.style.backgroundImage), /^url\("data:image/);
    const often = await moving(page);
    assert.ok(often >= 5 && often <= 9, 'the bars move: ' + often);
    await deck.wait(500);
    await deck.press(page, '#song');
    await until(async () => (await look(page)) === 'stands', 'it stands');
    await until(async () => !(await deck.state('mac.playing')), 'the music stops');
    assert.equal(await moving(page, 500), 0);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.bars i')].every((bar) => bar.getBoundingClientRect().height < 4)), 'the bars lie flat');
    await deck.wait(1500);
    assert.equal(await has(page, 'song'), true, 'it stays, to go on with');
    await deck.press(page, '#song');
    await until(async () => (await deck.state('mac.playing')) && (await look(page)) === 'plays', 'it goes on');
    assert.deepEqual(await runs(deck), ['dekko-play-here', 'dekko-play-here']);
    assert.equal(await deck.shown(), name);
  }));

  it('a hold opens Music, where there is no second one', at('tasks', async (deck, page) => {
    await shows(page);
    await deck.wait(500);
    await deck.press(page, '#song', 700);
    await until(async () => (await deck.shown()) === 'music', 'Music');
    assert.deepEqual(await runs(deck), []);
    assert.equal(await (await deck.frame('music')).evaluate(() => !!document.getElementById('song')), false);
  }));

  it('shows a tap at once, before the computer has said anything', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.wait(500);
    await deck.tab.evaluate(() => { window.demo.mac.run = () => {}; });      // it never answers
    await deck.press(page, '#song');
    await until(async () => (await look(page)) === 'stands', 'at once', 900);
    await until(async () => (await look(page)) === 'plays', 'and what is true after a moment', 5000);
  }));

  it('a finger that begins there may turn the page or pull Controls down', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.wait(500);
    const [x, y] = await deck.middle(page, '#song');
    await deck.drag([x, y], [x + 4, y + 190], { ms: 220 });
    await until(() => page.evaluate(() => [...document.querySelectorAll('iframe.layer')].some((layer) => layer.title === 'controls' && Math.abs(layer.getBoundingClientRect().top) < 1)), 'Controls');
    assert.equal(await has(page, 'song'), true, 'above Controls too');
    await deck.drag([x, 300], [x, 100], { ms: 220 });
    await deck.wait(600);
    await deck.drag([x, y], [x - 220, y + 4], { ms: 160 });
    await until(async () => (await deck.shown()) !== 'shortcuts', 'the next page');
    assert.deepEqual(await runs(deck), []);
  }));

  it('says the name of a new song for a moment, with its cover', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.wait(1200);
    assert.equal(await page.locator('#island.open-song').count(), 0, 'the one that was there already is not new');
    const before = await page.locator('#song .art').evaluate((node) => node.style.backgroundImage);
    await deck.mac('change', 1);
    await until(() => page.locator('#island.open-song').count(), 'it opens');
    assert.equal((await page.locator('#song .words').innerText()).replace(/\s+/g, ' '), 'Paper Planets Nova Lindqvane');
    assert.notEqual(await page.locator('#song .art').evaluate((node) => node.style.backgroundImage), before);
    await until(async () => !(await page.locator('#island.open-song').count()), 'it is small again', 7000);
    assert.equal(await has(page, 'song'), true);
  }));

  it('does not speak on a page nobody sees, nor during a call', at('shortcuts', async (deck, page) => {
    const hidden = await deck.frame('agents');
    await deck.mac('call', true);
    await until(() => page.locator('#island.open-live').count(), 'the light speaks');
    await until(async () => !(await page.locator('#island.open-live').count()), 'and is quiet', 8000);
    await deck.mac('change', 1);
    for (let i = 0; i < 25; i++) {
      assert.equal(await page.locator('#island.open-song').count() + await hidden.locator('#island.open-song').count(), 0);
      await deck.wait(100);
    }
  }));

  it('moves nothing on a page nobody sees', at('shortcuts', async (deck, page) => {
    const hidden = await deck.frame('agents');
    await shows(page);
    await shows(hidden);
    assert.ok(await moving(page) > 4, 'it moves here');
    assert.equal(await moving(hidden), 0);
    await deck.mac('go', 'agents');
    await until(async () => (await moving(hidden)) > 4 && (await moving(page)) === 0, 'and then there', 9000);
  }));

  it('moves less once nobody has touched the phone for a while', at('shortcuts', async (deck, page) => {
    await shows(page);
    await page.evaluate(() => { const now = performance.now.bind(performance); performance.now = () => now() + 40000; });
    await deck.wait(500);
    const often = await moving(page, 2000);
    assert.ok(often >= 1 && often <= 3, 'calm: ' + often);
    await deck.tap(20, 340);
    await deck.wait(500);
    assert.ok(await moving(page) > 4, 'somebody is there');
  }));

  it('stays five minutes after a pause, on a page that was not there before as well', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.mac('pauseSince', Date.now() - 4.5 * MINUTE);
    await deck.wait(6500);
    assert.equal(await has(page, 'song'), true);
    await deck.tab.evaluate(() => { const frame = document.querySelector('iframe[title="shortcuts"]'); frame.srcdoc = frame.srcdoc; });
    await deck.wait(900);
    const again = await deck.frame('shortcuts');
    await shows(again);
    assert.equal(await look(again), 'stands');
    await deck.mac('pauseSince', Date.now() - 5.2 * MINUTE);
    await gone(again, 'song', 9000);
  }));

  it('is not there for a video', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.mac('push', 'music', false);      // it plays, and is no music
    await gone(page, 'song', 9000);
    await deck.wait(1500);
    assert.equal(await has(page, 'song'), false);
  }));

  it('does without a cover, and with one whose colours nobody may read', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.mac('push', 'cover', 'none');
    await until(() => page.locator('#song .art .glyph').count(), 'a note in its place');
    const picture = Buffer.from(await deck.tab.evaluate(() => { const spot = document.createElement('canvas'); spot.width = spot.height = 8; const pen = spot.getContext('2d'); pen.fillStyle = '#e02020'; pen.fillRect(0, 0, 8, 8); return spot.toDataURL('image/png').split(',')[1]; }), 'base64');
    await deck.context.route('https://covers.example.com/*', (route) => route.fulfill({ contentType: 'image/png', body: picture }));
    await deck.mac('push', 'cover', 'https://covers.example.com/1.png');
    await until(async () => (await page.locator('#song .art').evaluate((node) => node.style.backgroundImage)).includes('covers.example.com'), 'the cover');
    assert.equal(await page.locator('#song .art .glyph').count(), 0);
    assert.equal(await page.locator('.bars i').first().evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(255, 255, 255)');
    deck.requests.length = 0;      // these were meant
  }));

  it('a long name does not make it wider than the phone', at('shortcuts', async (deck, page) => {
    await shows(page);
    await deck.wait(1200);
    await deck.tab.evaluate(() => { const { mac } = window.demo; mac.rename('A Name That Goes On And On Until Nobody Remembers How It Began, With A Second Half (Extended Version)', 'Somebody & Somebody Else, featuring A Third One'); });
    await until(() => page.locator('#island.open-song').count(), 'it opens');
    await deck.wait(500);
    const { left, right } = await box(page, '#island');
    assert.ok(left >= 40 && right <= 740, JSON.stringify([left, right]));
  }));

  for (const [name, heading] of [['tasks', '#today header, #inbox header'], ['agents', '#sessions header, #limits header'], ['stopwatch', '#which, #start']]) for (const [width, height] of [[780, 360], [360, 780]]) {
    it(`covers no heading of ${name} at ${width} x ${height}, and gives the room back`, at(name, async (deck, page) => {
      const tops = () => page.evaluate((what) => [...document.querySelectorAll(what)].map((node) => Math.round(node.getBoundingClientRect().top)), heading);
      await deck.mac('push', 'stopwatch', { state: 'idle', name: '', since: 0, before: 0, day: '', days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null });
      await deck.mac('call', true);
      await shows(page);
      await shows(page, 'live');
      await until(async () => !(await page.locator('#island.open-live').count()), 'the light is short', 8000);
      const over = await page.evaluate((what) => {
        const island = document.getElementById('island').getBoundingClientRect(), found = [];
        for (const node of document.querySelectorAll(what)) {
          const range = document.createRange(), words = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          while (words.nextNode()) {
            range.selectNodeContents(words.currentNode);
            const { left, right, top, bottom, width } = range.getBoundingClientRect(), space = (bottom - top) * .16;      // a line is higher than its letters
            if (width && left < island.right && right > island.left && top + space < island.bottom) found.push(words.currentNode.data);
          }
        }
        return found;
      }, heading);
      assert.deepEqual(over, []);
      const with_ = await tops();
      await deck.mac('push', 'music', false);
      await gone(page, 'song', 9000);
      const without = await tops();
      assert.ok(without.length && without[0] < with_[0] && without.every((top, i) => top <= with_[i]), JSON.stringify([with_, without]));      // upright, only the first card is up there
    }, { width, height }));
  }
});

describe('Under the island', { concurrency: 4 }, () => {
  let browser;
  before(async () => { await buildDemo('island-under'); browser = await openBrowser(); });
  after(() => browser.close());

  /** What of a layer's words and pictures the island covers, and where its first card begins. */
  const look = async (page, layer) => {
    const over = await box(page, '#island');
    return layer.evaluate(({ left, right, bottom }) => {
      const covered = [], words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
      const check = (what, node, box, space = 0) => {
        if (box.width > 1 && box.left < right && box.right > left && box.bottom > 0 && box.top + space < bottom && node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) covered.push(what);
      };
      while (words.nextNode()) {
        range.selectNodeContents(words.currentNode);
        const box = range.getBoundingClientRect();
        if (words.currentNode.data.trim()) check(words.currentNode.data.trim(), words.currentNode.parentElement, box, box.height * .16);      // a line is higher than its letters
      }
      for (const node of document.querySelectorAll('svg, .round')) check(node.tagName + ' ' + node.parentElement.innerText, node, node.getBoundingClientRect());
      return { covered, top: document.querySelector('.card').getBoundingClientRect().top };
    }, over);
  };

  // Standby moves by a few pixels every other minute (drift() in base.js). This is the next time it is as high up as it goes
  const TURN = 120e3, highest = () => (Math.ceil((Date.now() / TURN - 4) / 12) * 12 + 4) * TURN;

  // a tablet has Music beside Shortcuts, and then no song in the island: there it is Tasks
  for (const name of ['standby', 'controls']) for (const [from, width, height] of [['shortcuts', 780, 360], ['shortcuts', 640, 360], ['shortcuts', 360, 780], ['tasks', 1024, 768]]) {
    it(`nothing of ${name} is hidden at ${width} x ${height}, and it gets the room back`, () => { const time = highest(); return withDeck(browser, { page: from, width, height, time }, async (deck) => {
      const page = await deck.frame(from);
      await deck.mac('push', 'stopwatch', { state: 'idle', name: '', since: 0, before: 0, day: '', days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null });
      await deck.mac('push', 'music', false);
      await gone(page, 'song', 9000);
      await deck.mac('go', name);
      const layer = await (await page.locator(`iframe.layer[title="${name}"]`).elementHandle()).contentFrame();      // this page's own: Shortcuts has both from the start, out of sight
      await until(() => page.evaluate((title) => { const frame = document.querySelector(`iframe.layer[title="${title}"]`); return frame.style.visibility === 'visible' && Math.abs(frame.getBoundingClientRect().top) < 1; }, name), name);
      const { top } = await look(page, layer);

      await deck.mac('push', 'music', true);
      await deck.mac('push', 'stopwatch', { state: 'running', name: '', since: time - 42 * MINUTE - 5e3, before: 0, day: '2026-01-01', days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null });
      await deck.mac('call', true);
      for (const part of ['song', 'ticker', 'live']) await shows(page, part);
      await until(async () => !(await page.locator('#island.open-live').count()), 'the light is short', 8000);
      await deck.wait(600);
      assert.deepEqual((await look(page, layer)).covered, []);

      await deck.mac('call', false);
      await deck.mac('push', 'music', false);
      await deck.mac('push', 'stopwatch', { state: 'idle', name: '', since: 0, before: 0, day: '', days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null });
      await until(() => page.evaluate(() => !document.getElementById('island').classList.contains('show')), 'the island is gone', 9000);
      await until(async () => Math.abs((await look(page, layer)).top - top) < 1, 'the room is given back');
    }); });
  }
});

describe('Three things in one island', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('island-three'); browser = await openBrowser(); });
  after(() => browser.close());

  it('the song, the time and the light hang together, each with its own tap', () => withDeck(browser, {}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await deck.mac('push', 'stopwatch', { state: 'running', name: '', since: Date.now() - 42 * MINUTE - 5e3, before: 0, day: '2026-01-01', days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null });
    await deck.mac('call', true);
    for (const part of ['song', 'ticker', 'live']) await shows(page, part);
    await until(async () => !(await page.locator('#island.open-live').count()), 'the light is short', 8000);
    await deck.wait(400);
    const [all, song, time, light] = await Promise.all(['#island', '#song', '#ticker', '#live'].map((name) => box(page, name)));
    assert.ok(all.top === 0 && Math.abs((all.left + all.right) / 2 - 390) < 1, 'in the middle of the upper edge');
    const after = (one, next) => one <= next + .5;      // they grow by themselves, and a slow computer is a hair behind with one of them
    assert.ok(after(all.left, song.left) && after(song.right, time.left) && after(time.right, light.left) && after(light.right, all.right), JSON.stringify([all, song, time, light]));
    assert.ok(all.right - all.left < 190, 'small: ' + (all.right - all.left));
    assert.equal(await page.locator('#live').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(215, 0, 21)', 'red, whatever is beside it');
    await deck.press(page, '#live');
    await until(async () => (await runs(deck)).length === 1, 'the light');
    await until(async () => !(await page.locator('#island.open-live').count()), 'it is short again', 8000);
    await deck.wait(400);
    await deck.press(page, '#song');
    await until(async () => (await runs(deck)).length === 2, 'the song');
    assert.deepEqual(await runs(deck), ['dekko-microphone', 'dekko-play-here']);
    await deck.press(page, '#ticker');
    await until(async () => (await deck.shown()) === 'stopwatch', 'the time');
  }));

  it('is not there when nothing is', () => withDeck(browser, { page: 'music' }, async (deck) => {
    const page = await deck.frame('music');
    await deck.wait(1500);
    assert.equal(await page.evaluate(() => document.getElementById('island').classList.contains('show')), false);
    await deck.mac('call', true);
    await shows(page, 'live');
  }));

  it('is not there twice on a tablet that has Music in its other half', () => withDeck(browser, { width: 1180, height: 820 }, async (deck) => {
    const page = await deck.frame('shortcuts');
    await until(() => page.evaluate(() => { const frame = document.querySelector('iframe[title="music beside"]'); return !!frame && frame.style.visibility !== 'hidden'; }), 'Music beside it');
    await deck.wait(1500);
    assert.equal(await has(page, 'song'), false);
    const next = await deck.frame('agents');
    await shows(next);
  }));
});

describe('Without the song in the island', () => {
  let browser;
  before(async () => { await buildDemo('island-off', { music: { island: false } }); browser = await openBrowser(); });
  after(() => browser.close());

  it('the time and the light stay', () => withDeck(browser, {}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await deck.wait(1500);
    assert.equal(await page.evaluate(() => !!document.getElementById('song')), false);
    await deck.mac('call', true);
    await shows(page, 'live');
  }));
});

describe('Music that the island set going', () => {
  let browser;
  before(async () => { await buildDemo('island-idle'); browser = await openBrowser(); });
  after(() => browser.close());

  it('keeps its page open, as PhoneBox does for other music', () => withDeck(browser, { page: 'music', idle: 7 }, async (deck) => {
    await deck.mac('push', 'open-music', false);
    await deck.wait(9000);
    assert.equal(await deck.shown(), 'music');
    await deck.mac('push', 'open-music', true);      // now a rule of PhoneBox's holds the page. The demo has none
    await until(async () => (await deck.shown()) === 'shortcuts', 'the first page', 15000);
  }));
});
