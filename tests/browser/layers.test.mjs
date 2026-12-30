import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

describe('Mac controls and Standby', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('layers', { stopwatch: { enabled: false }, notifications: { enabled: true }, shortcuts: { more: [{ name: 'Edit', grid: [{ name: 'Save', keys: 'cmd+s', glyph: 'save' }] }] } }); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (options, test) => () => withDeck(browser, { page: 'shortcuts', ...options }, test);

  /** Which of the three is on screen: the frame's own y position says it. */
  const shown = async (deck, name = 'shortcuts') => {
    const page = await deck.frame(name);
    return page.evaluate((name) => {
      const layer = [...document.querySelectorAll('iframe.layer')].find((frame) => getComputedStyle(frame).visibility === 'visible' && Math.abs(frame.getBoundingClientRect().top) < 2);
      return layer ? layer.title : name;
    }, name);
  };
  const open = async (deck, name) => {
    await deck.mac('go', name);
    await until(async () => (await shown(deck)) === name, name);
    await deck.wait(100);
    return deck.frame(name);
  };

  it('swipe down opens Mac controls, swipe up closes them', at({}, async (deck) => {
    await deck.drag([390, 60], [392, 280]);
    await until(async () => (await shown(deck)) === 'controls', 'Mac controls');
    await deck.drag([250, 300], [252, 80]);
    await until(async () => (await shown(deck)) === 'shortcuts', 'Shortcuts');
    assert.deepEqual(await deck.state('runs'), []);
  }));

  it('a finger is not lost with what it stands on: a list is drawn anew in the middle of a swipe', at({}, async (deck) => {
    const page = await deck.frame('shortcuts'), mail = '.app[data-id="mail"]', [x, y] = await deck.middle(page, mail);
    const renew = () => page.evaluate((mail) => { const node = document.querySelector(mail); node.replaceWith(node.cloneNode(true)); }, mail);
    const top = () => page.evaluate(() => document.querySelector('iframe.layer[title="controls"]').getBoundingClientRect().top);
    await deck.drag([x, y], [x, y + 200], { ms: 240, lift: false, half: renew });
    await until(async () => await top() > -200, 'it follows the finger all the way');
    await deck.lift();
    await until(async () => (await shown(deck)) === 'controls', 'and Controls open');
  }));

  it('swiping to the right stays in the demo, though a browser on a touch screen would go back in its history', at({}, async (deck) => {
    const here = deck.tab.url();
    for (let i = 0; i < 3; i++) {
      await deck.drag([150, 250], [520, 253], { ms: 300 });
      await new Promise((done) => setTimeout(done, 600));
      assert.equal(deck.tab.url(), here);
    }
  }));

  it('a ring glides after a large change, and stands still after a small one', at({}, async (deck) => {
    const page = await deck.frame('controls');
    const moves = (ms) => page.evaluate(async (ms) => {
      const end = performance.now() + ms, value = () => document.querySelector('#ring-cpu b').textContent, values = new Set();
      let moving = 0, looks = 0;
      while (performance.now() < end) {
        values.add(value());
        moving += document.getAnimations().length > 0;
        looks++;
        await new Promise((done) => setTimeout(done, 40));
      }
      return { moving: moving / looks, values: values.size };
    }, ms);
    await open(deck, 'controls');
    await page.evaluate(() => { document.getElementById('ring-cpu').dekkoValue = 99; });      // as if it had been busy
    await until(() => page.locator('#ring-cpu.glide').count(), 'the ring glides');
    await deck.wait(1200);
    const { moving, values } = await moves(5000);      // the demo's load is a wave, and stands still for up to 4 s where it turns
    assert.ok(values > 1, 'the load changes');
    assert.ok(moving < .3, 'a ring that always moves keeps the phone drawing: ' + moving);
  }));

  it('swipe up opens Standby, a short slow drag does not', at({}, async (deck) => {
    await deck.drag([390, 200], [390, 150], { ms: 700 });
    await deck.wait(500);
    assert.equal(await shown(deck), 'shortcuts');
    await deck.drag([390, 300], [390, 90]);
    await until(async () => (await shown(deck)) === 'standby', 'Standby');
  }));

  it('follows the finger on its way', at({}, async (deck) => {
    await deck.drag([390, 60], [390, 160], { lift: false });
    const page = await deck.frame('shortcuts');
    await until(async () => { const top = await page.evaluate(() => document.querySelector('#deck').getBoundingClientRect().top); return top > 70 && top < 105; }, 'the page is where the finger is');
  }));

  // a phone that has something else to do hears of a finger late, and of several of its moves at once
  it('a page that is busy tells a slow finger from a quick one all the same', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await page.evaluate(() => { const start = Date.now(); let n = 0; window.realNow = Date.now; Date.now = () => start + n++; });      // as if all of it came in one moment
    await deck.drag([390, 200], [390, 150], { ms: 700 });
    await deck.wait(500);
    assert.equal(await shown(deck), 'shortcuts', 'slow and short: it stays');
    await page.evaluate(() => { Date.now = window.realNow; });
    await open(deck, 'standby');      // on the page itself PhoneBox watches for swipes to the side
    await (await deck.frame('standby')).evaluate(() => { const now = Date.now; let n = 0; Date.now = () => now() + n++ * 400; });      // as if each move had waited for its turn
    await deck.drag([330, 60], [130, 62], { ms: 150 });
    await until(async () => (await deck.shown()) !== 'shortcuts', 'the next page');
  }));

  it('a page that hears of the first moves together is where the finger is', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await deck.drag([390, 60], [390, 160], { ms: 30, steps: 1, lift: false });
    await until(async () => { const top = await page.evaluate(() => document.querySelector('#deck').getBoundingClientRect().top); return top > 70 && top < 105; }, 'there');
    await deck.lift();
  }));

  it('locking the Mac opens Standby, unlocking goes back', at({}, async (deck) => {
    await deck.mac('lock', true);
    await until(async () => (await shown(deck)) === 'standby', 'Standby');
    await deck.mac('lock', false);
    await until(async () => (await shown(deck)) === 'shortcuts', 'Shortcuts');
  }));

  it('Standby comes when nobody is there and goes when somebody is, but not from under a finger', at({}, async (deck) => {
    await deck.mac('leave', true);
    await until(async () => (await shown(deck)) === 'standby', 'Standby');
    await deck.mac('leave', false);
    await until(async () => (await shown(deck)) === 'shortcuts', 'Shortcuts');
    await open(deck, 'standby');      // opened by hand: it stays
    await deck.mac('leave', true);
    await deck.wait(100);
    await deck.mac('leave', false);
    await deck.wait(500);
    assert.equal(await shown(deck), 'standby');
    await deck.mac('go', 'shortcuts');
    await deck.mac('leave', true);      // at once, while the page still tidies up after itself
    await until(async () => (await shown(deck)) === 'standby', 'Standby again');
    await deck.wait(700);
    assert.equal(await shown(deck), 'standby');
    await deck.mac('lock', true);      // the screen locks as well, and unlocking is enough to come back
    await deck.mac('lock', false);
    await until(async () => (await shown(deck)) === 'shortcuts', 'Shortcuts after the lock');
  }));

  it('a hidden layer hears a real false and stops its clocks', at({}, async (deck) => {
    const page = await deck.frame('shortcuts'), standby = await open(deck, 'standby');
    await standby.evaluate(() => { window.heard = []; addEventListener('message', (event) => { if (event.data.dekko === 'visible') window.heard.push(event.data.on); }); });
    await deck.mac('go', 'shortcuts');
    await until(async () => (await shown(deck)) === 'shortcuts', 'Shortcuts');
    await until(async () => (await standby.evaluate(() => window.heard.length)) > 0, 'the message');
    assert.deepEqual(await standby.evaluate(() => window.heard), [false]);
    await standby.evaluate(() => { window.changes = 0; new MutationObserver((list) => { window.changes += list.length; }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); });
    await deck.wait(2300);
    assert.equal(await standby.evaluate(() => window.changes), 0, 'it still draws while nobody can see it');
    assert.ok(page);
  }));

  it('says how warm the processor is, where the computer knows it', at({}, async (deck) => {
    const page = await open(deck, 'controls'), label = page.locator('#ring-cpu span');
    await until(async () => /^CPU (4[6-9]|5\d|6[01])°$/.test(await label.innerText()), 'the temperature under the ring');
    await deck.tab.evaluate(() => { const { mac } = window.demo, tell = mac.onChange; mac.onChange = function (kind) { if (kind === 'state') delete this.data.state.pc.cpuTemp; tell.call(this, kind); }; });
    await until(async () => (await label.innerText()) === 'CPU', 'no temperature where nobody knows it');
  }));

  it('Standby shows the clock, the weather, meetings and the song', at({}, async (deck) => {
    const standby = await open(deck, 'standby');
    assert.match(await standby.locator('#time').innerText(), /^\d{1,2}:\d\d$/);
    assert.match(await standby.locator('#weather-chip').innerText(), /°/);
    assert.equal(await standby.locator('.event h3').first().innerText(), 'Design review');
    assert.equal(await standby.locator('#song-title').innerText(), 'Slow Tide');
    await deck.press(standby, '.join');
    await until(async () => (await deck.state('runs')).includes('dekko-join 21'), 'the meeting opens');
  }));

  it('without a calendar Standby shows the month, and builds it once', at({}, async (deck) => {
    const standby = await open(deck, 'standby');
    const push = (at) => deck.mac('push', 'meetings', { calendars: [], events: [], at });
    await push(1);
    await until(() => standby.locator('#calendars .month').count(), 'the month');
    await standby.evaluate(() => { document.querySelector('#calendars .month').id = 'first-month'; });
    await push(2);
    await deck.wait(500);
    assert.equal(await standby.locator('#first-month').count(), 1, 'it was built again');
    const [card, sheet] = await standby.evaluate(() => ['#calendars', '#calendars .sheet'].map((name) => document.querySelector(name).clientHeight));
    assert.ok(sheet > 100 && sheet === card, `the month is ${sheet} px high in a card of ${card}`);
  }));

  it('a popup with details nobody can read does not stop the next one', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await deck.mac('push', 'notify', { id: 1, kind: 'note', title: 'First', details: { a: 1 }, ms: 400 });
    await until(async () => (await page.locator('#popup .title').allInnerTexts()).includes('First'), 'the first popup');
    await deck.mac('push', 'notify', { id: 2, kind: 'note', title: 'Second', details: [null, ['Where', 'Here']], ms: 400 });
    await until(async () => (await page.locator('#popup .title').allInnerTexts()).includes('Second'), 'the second popup');
  }));

  it('a notification of an app shows what the settings allow, and its text after a tap', at({}, async (deck) => {
    const page = await deck.frame('shortcuts'), popup = page.locator('#popup');
    const words = async () => (await popup.locator('.title, .text').allInnerTexts()).join(' | ');
    const say = (more) => deck.mac('push', 'notify', { id: Math.random(), kind: 'app', app: 'Slack', ms: 500, ...more });
    await say({});
    await until(async () => (await words()) === 'Slack | New notification', 'only the app');
    await say({ title: 'Tom', body: 'It rains', open: true });
    await until(async () => (await words()) === 'Tom | Slack · It rains', 'everything at once');
    await say({ title: '', body: 'Who says that?', open: true });
    await until(async () => (await words()) === 'Slack | Who says that?', 'everything at once of one without a title');
    await say({ app: 'Notes', title: '', body: 'Words behind a tap', open: false });
    await until(async () => (await words()) === 'Notes | New notification', 'one without a title keeps its text for a tap');
    assert.equal(await popup.locator('.body').innerText(), 'Words behind a tap');
    await say({ title: 'Maria', body: 'Lunch <b>at one</b>?', open: false, ms: 9000 });
    await until(async () => (await words()) === 'Maria | Slack', 'app and title');
    assert.equal(await popup.locator('.body').isVisible(), false, 'the text waits for a tap');
    for (const n of [1, 2, 3]) await say({ title: 'Ben', body: `Message ${n}`, open: false, ms: 9000 });
    await say({ app: 'Mail', title: 'Invoice', open: false });
    await deck.wait(700);
    await deck.press(page, '#popup');
    await until(() => popup.locator('.body').isVisible(), 'the text');
    assert.equal(await popup.locator('.body').innerText(), 'Lunch <b>at one</b>?', 'words, never a page');
    await deck.press(page, '#popup');
    await until(async () => (await words()) === 'Ben | Slack · 3 new', 'three messages are one popup');
  }));

  it('a message has a button that opens its app, where the computer knows which one that is', at({}, async (deck) => {
    const page = await deck.frame('shortcuts'), popup = page.locator('#popup');
    const opened = async (more) => {
      await deck.mac('push', 'notify', { id: Math.random(), kind: 'app', title: 'Maria', body: 'Lunch?', ms: 9000, ...more });
      await until(async () => (await popup.locator('.text').allInnerTexts()).join() === more.app, 'its popup');
      await deck.wait(700);
      await deck.press(page, '#popup');
      await until(() => popup.locator('.body').isVisible(), 'its text');
    };
    await opened({ app: 'a script' });
    assert.equal(await popup.locator('.action').count(), 0, 'no button that would do nothing');
    await deck.press(page, '#popup');
    await opened({ app: 'Slack', appId: 4294967295 });
    assert.equal(await popup.locator('.action').innerText(), 'Open Slack');
    await deck.press(page, '#popup .action');
    await until(async () => (await deck.state('runs')).includes('dekko-notice 4294967295'), 'the app opens');
    await until(async () => !(await popup.isVisible()), 'the popup goes');
  }));

  it('a message that waited behind another opens its own app', at({}, async (deck) => {
    const page = await deck.frame('shortcuts'), popup = page.locator('#popup');
    for (const [app, appId] of [['Slack', 11], ['Mail', 22]]) await deck.mac('push', 'notify', { id: appId, kind: 'app', app, title: 'Maria', body: 'Lunch?', appId, ms: 9000 });
    for (const [app, appId] of [['Slack', 11], ['Mail', 22]]) {
      await until(async () => (await popup.locator('.text').allInnerTexts()).join() === app, `the popup of ${app}`);
      await deck.wait(700);
      await deck.press(page, '#popup');
      await until(() => popup.locator('.action').isVisible(), 'its button');
      assert.equal(await popup.locator('.action').innerText(), `Open ${app}`);
      await deck.press(page, '#popup .action');
      await until(async () => (await deck.state('runs')).includes(`dekko-notice ${appId}`), `${app} opens`);
    }
    assert.deepEqual((await deck.state('runs')).filter((run) => run.startsWith('dekko-notice')), ['dekko-notice 11', 'dekko-notice 22'], 'each of them once');
  }));

  it('volume follows the finger from where it is, a tap mutes', at({}, async (deck) => {
    const controls = await open(deck, 'controls');
    const [x, y] = await deck.middle(controls, '#volume');
    await deck.drag([x, y], [x, y - 90], { ms: 500 });
    await until(async () => (await deck.state('mac.volume')) > 60, 'it gets louder');
    const level = await deck.state('mac.volume');
    assert.ok(level < 80, 'it went up by the distance, not to the finger: ' + level);
    assert.equal(await shown(deck), 'controls', 'the slider keeps its own movement');
    await deck.tap(x, y);
    await until(async () => await deck.state('mac.muted'), 'mute');
  }));

  it('a tap right after sliding still mutes, and it stays quiet', at({}, async (deck) => {
    const controls = await open(deck, 'controls');
    const [x, y] = await deck.middle(controls, '#volume');
    await deck.drag([x, y], [x, y - 60], { ms: 200 });
    await deck.tap(x, y);      // PhoneBox still holds the last level back
    await until(async () => (await deck.state('runs')).includes('dekko-mute'), 'the tap arrives');
    await deck.wait(400);
    const runs = await deck.state('runs');
    assert.equal(runs.at(-1), 'dekko-mute', 'nothing comes after it: ' + runs.slice(-3));
    assert.equal(await deck.state('mac.muted'), true);
  }));

  it('picks a sound output', at({}, async (deck) => {
    const controls = await open(deck, 'controls');
    await deck.press(controls, '.output[data-n="2"]');
    await until(async () => (await controls.locator('.output.on').innerText()).includes('headphones'), 'the tick moves');
    await until(async () => (await deck.state('runs')).includes('dekko-output 2'), 'the Mac hears of it');
  }));

  it('sleep asks twice, recording counts, holds do the second thing', at({}, async (deck) => {
    const controls = await open(deck, 'controls');
    await deck.press(controls, '#sleep');
    await deck.wait(200);
    assert.deepEqual(await deck.state('runs'), []);
    assert.match(await controls.locator('#sleep p').innerText(), /again/);
    await deck.press(controls, '#sleep');
    await deck.press(controls, '#record');
    await until(async () => /^0:0\d/.test(await controls.locator('#record p').innerText()), 'the recording time');
    await deck.press(controls, '#record');
    await until(async () => (await controls.locator('#record p').innerText()) === 'Saved', 'Saved');
    await deck.press(controls, '#screenshot', 700);
    await deck.press(controls, '#dnd');
    await until(async () => (await controls.locator('#dnd p').innerText()) === 'On', 'Do Not Disturb');
    assert.deepEqual(await deck.state('runs'), ['dekko-sleep', 'dekko-record', 'dekko-record', 'dekko-screenshots-folder', 'dekko-dnd']);
  }));

  it('a sideways swipe leaves a layer for the next page, and Shortcuts is back in place', at({}, async (deck) => {
    await open(deck, 'standby');
    await deck.drag([330, 60], [130, 62], { ms: 150 });
    await until(async () => (await deck.shown()) === 'more-edit', 'the next page');
    await deck.wait(700);
    await deck.mac('go', 'shortcuts');
    await until(async () => (await deck.shown()) === 'shortcuts' && (await shown(deck)) === 'shortcuts', 'Shortcuts');
  }));

  // ---- the same from every page

  /** A layer's own document, on that page: every page has two. */
  const layerOn = async (deck, page, name) => (await (await deck.frame(page)).locator(`iframe.layer[title="${name}"]`).elementHandle()).contentFrame();
  const START = { tasks: [250, 60], music: [470, 60], agents: [600, 60], 'more-edit': [390, 60] };

  for (const page of Object.keys(START)) it('Controls and Standby lie above and below ' + page + ', and closing one leaves you there', () => withDeck(browser, { page }, async (deck) => {
    const [x, y] = START[page];
    if (page === 'tasks') { await deck.wait(700); await deck.mac('go', 'controls'); }      // a pull refreshes there, but the hotkey opens it
    else await deck.drag([x, y], [x + 2, y + 220]);
    await until(async () => (await shown(deck, page)) === 'controls', 'Controls');
    await until(async () => /\d/.test(await (await layerOn(deck, page, 'controls')).locator('#ring-cpu b').innerText()), 'with what the computer says');
    await deck.wait(100);
    await deck.press(await layerOn(deck, page, 'controls'), '#dnd');
    await until(async () => (await deck.state('runs')).includes('dekko-dnd'), 'its keys work');
    await deck.drag([250, 300], [252, 80]);
    await until(async () => (await shown(deck, page)) === page, page);
    await (await deck.frame(page)).evaluate(() => document.querySelectorAll('.scroll').forEach((list) => { list.scrollTop = 1e4; }));      // a list that goes on scrolls first
    await deck.wait(600);
    await deck.drag([x, 300], [x, 80]);
    await until(async () => (await shown(deck, page)) === 'standby', 'Standby');
    await deck.wait(100);
    await deck.drag([390, 80], [390, 300]);
    await until(async () => (await shown(deck, page)) === page, page);
    await deck.wait(400);
    assert.equal(await deck.shown(), page, 'no page turned');
    assert.equal(await (await deck.frame(page)).evaluate(() => [...document.body.children].some((node) => !node.matches('script, style, .layer, #popup') && node.style.transform)), false, 'all is back in its place');
  }));

  it('a sideways swipe on a layer goes to the neighbour of the page under it', () => withDeck(browser, { page: 'music' }, async (deck) => {
    await deck.drag([470, 300], [470, 80]);
    await until(async () => (await shown(deck, 'music')) === 'standby', 'Standby');
    await deck.wait(100);
    await deck.drag([330, 60], [130, 62], { ms: 150 });
    await until(async () => (await deck.shown()) === 'agents', 'Agents');
    await until(async () => (await shown(deck, 'music')) === 'music', 'Music is back in its place');
  }));

  it('the song on Standby leads back to the Music page it lies under', () => withDeck(browser, { page: 'music' }, async (deck) => {
    await deck.drag([470, 300], [470, 80]);
    await until(async () => (await shown(deck, 'music')) === 'standby', 'Standby');
    await deck.wait(200);
    await deck.press(await layerOn(deck, 'music', 'standby'), '#quote');
    await until(async () => (await shown(deck, 'music')) === 'music', 'Music');
    assert.equal(await deck.shown(), 'music');
  }));

  it('lyrics and the volume keep the finger', () => withDeck(browser, { page: 'music' }, async (deck) => {
    const page = await deck.frame('music');
    await deck.press(page, '#toggle');
    await until(() => page.locator('.line').count(), 'the lyrics');
    await deck.wait(300);
    await deck.drag(await deck.middle(page, '#lyrics'), [(await deck.middle(page, '#lyrics'))[0], 330]);
    const [x, y] = await deck.middle(page, '#volume');
    await deck.drag([x, y], [x, y + 90]);
    await deck.wait(400);
    assert.equal(await shown(deck, 'music'), 'music');
  }));

  it('the computer locks while Controls is open elsewhere: Standby on Shortcuts, and that page is tidy again', () => withDeck(browser, { page: 'music' }, async (deck) => {
    await deck.drag([470, 60], [470, 280]);
    await until(async () => (await shown(deck, 'music')) === 'controls', 'Controls');
    await deck.mac('lock', true);
    await until(async () => (await deck.shown()) === 'shortcuts' && (await shown(deck)) === 'standby', 'Standby');
    await until(async () => (await shown(deck, 'music')) === 'music', 'Music without Controls');
  }));

  // ---- hotkeys

  const page = (deck, name) => until(async () => (await deck.shown()) === name, name);
  /** Long enough on a page for the computer to know. */
  const stay = (deck, value) => until(async () => (await deck.tab.evaluate(() => (window.demo.mac.data.push['dekko-page'] || {}).data)) === value, 'the computer knows: ' + value);
  /** Looks at a page from now on, and gives back what waits until it begins to go. Before that the same key again counts as the first one:
   *  nobody has seen anything happen. Ask before the key is pressed: the browser tells a page nothing new once it is off the screen. */
  const leaves = async (deck, name) => {
    const page = await deck.frame(name);
    await page.evaluate(() => { window.leaves = new Promise((done) => new IntersectionObserver((seen) => { if (seen[seen.length - 1].intersectionRatio < .95) done(); }, { threshold: [.95] }).observe(document.documentElement)); });
    return () => page.evaluate(() => window.leaves);
  };

  it('a key opens Controls over the page one is on, and closes it again', at({ page: 'music' }, async (deck) => {
    await stay(deck, 4);
    await deck.mac('go', 'controls');
    await until(async () => (await shown(deck, 'music')) === 'controls', 'Controls over Music');
    await deck.wait(300);
    await deck.mac('go', 'standby');
    await until(async () => (await shown(deck, 'music')) === 'standby', 'the other one');
    await deck.wait(300);
    await deck.mac('go', 'standby');
    await until(async () => (await shown(deck, 'music')) === 'music', 'closed again');
    assert.equal(await deck.shown(), 'music');
  }));

  it('the key of the page one is on goes back to the one before, and there and back again', at({ page: 'music' }, async (deck) => {
    await stay(deck, 4);
    await deck.mac('go', 'tasks');
    await page(deck, 'tasks');
    await stay(deck, 41);
    await deck.mac('go', 'tasks');
    await page(deck, 'music');
    await stay(deck, 14);
    await deck.mac('go', 'tasks');
    await page(deck, 'tasks');
    await deck.wait(480);
    await deck.mac('go', 'tasks');      // before the computer was told
    await page(deck, 'music');
    await deck.wait(480);
    await deck.mac('go', 'music');
    await page(deck, 'tasks');
  }));

  it('a page that notices late that it is gone does not hide the one that came', at({ page: 'music' }, async (deck) => {
    await stay(deck, 4);
    const says = (value) => deck.tab.evaluate((value) => { window.demo.mac.run('shown', value); return window.demo.mac.data.push['dekko-page'].data; }, value);
    assert.deepEqual([await says(41), await says(40), await says(10), await says(10)], [41, 41, 10, 10], 'as the helpers do it (helper/dekko_helper/main.py)');
  }));

  it('with Controls open the key of the page closes it, and only then goes back', at({ page: 'tasks' }, async (deck) => {
    await stay(deck, 1);
    await deck.mac('go', 'music');
    await page(deck, 'music');
    await stay(deck, 14);
    await deck.mac('go', 'controls');
    await until(async () => (await shown(deck, 'music')) === 'controls', 'Controls');
    await deck.wait(300);
    await deck.mac('go', 'music');
    await until(async () => (await shown(deck, 'music')) === 'music', 'closed');
    await deck.wait(300);
    assert.equal(await deck.shown(), 'music');
    await deck.mac('go', 'music');
    await page(deck, 'tasks');
  }));

  it('where nobody knows the page before, the key goes to Shortcuts, and stays there', at({ page: 'agents' }, async (deck) => {
    await stay(deck, 5);
    await deck.mac('go', 'agents');
    await page(deck, 'shortcuts');
    await deck.tab.evaluate(() => { window.demo.mac.push('page', 2); });
    await deck.wait(480);
    await deck.mac('go', 'shortcuts');
    await deck.wait(600);
    assert.equal(await deck.shown(), 'shortcuts');
  }));

  it('from a page that is not Dekko\'s PhoneBox turns to the right one', at({ page: 'music' }, async (deck) => {
    await stay(deck, 4);
    await deck.mac('push', 'page', 40);      // it was Music, and then one of PhoneBox's own
    await deck.mac('go', 'controls');
    await until(async () => (await deck.shown()) === 'shortcuts' && (await shown(deck)) === 'controls', 'Controls on Shortcuts');
  }));

  it('nobody who never pressed a hotkey tells the computer where the phone is', () => withDeck(browser, { page: 'music', init: [() => { window.addEventListener('DOMContentLoaded', () => { const { mac } = window.demo || {}; if (mac) delete mac.data.push['dekko-go']; }); }] }, async (deck) => {
    await deck.wait(1500);
    assert.equal(await deck.tab.evaluate(() => 'dekko-page' in window.demo.mac.data.push), false);
  }));

  for (const [key, to] of [['previous', 'more-edit'], ['next', 'shortcuts']]) it(`${key} twice in a row goes two pages, though both are on screen while they slide`, at({ page: 'agents' }, async (deck) => {
    await deck.mac('go', key);
    await deck.wait(200);
    await deck.mac('go', key);
    await page(deck, to);
    await deck.wait(700);
    assert.equal(await deck.shown(), to);
  }));

  // the browser tells each page by itself how much of it is on the screen, and a busy one tells the next page late
  const tellsLate = [() => {
    if (window !== top) return;
    const late = `<script>{ const Real = IntersectionObserver; IntersectionObserver = class extends Real { constructor(fn, how) { super((entries) => setTimeout(() => fn(entries), window.late || 0), how); } }; }</` + 'script>';
    const own = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'srcdoc');
    Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', { ...own, set(html) { own.set.call(this, late + html); } });
  }];
  for (const [first, second, to] of [['previous', 'previous', 'more-edit'], ['tasks', 'next', 'shortcuts'], ['previous', 'agents', 'agents'], ['tasks', 'tasks', 'agents'], ['next', 'next', 'shortcuts']]) it(`${first} and then ${second} is not lost while the next page does not know yet that it is seen`, at({ page: 'agents', init: tellsLate }, async (deck) => {
    await stay(deck, 5);
    for (const name of PAGES) if (name !== 'agents') await (await deck.frame(name)).evaluate(() => { window.late = 260; });
    const gone = await leaves(deck, 'agents');
    await deck.mac('go', first);
    await gone();
    await deck.mac('go', second);
    await deck.wait(1100);
    assert.equal(await deck.shown(), to);
  }));

  // PhoneBox asks the computer once a second, so quick presses mostly come to the pages in the same moment.
  const PAGES = ['tasks', 'shortcuts', 'more-edit', 'music', 'agents'];
  const together = (deck, ...keys) => deck.tab.evaluate(async (all) => { for (const key of all) { window.demo.mac.go(key); await new Promise((done) => setTimeout(done, 4)); } }, keys);

  for (const [keys, from, to] of [[['next', 'next'], 'agents', 'shortcuts'], [['next', 'next', 'next'], 'tasks', 'music'], [['previous', 'previous'], 'agents', 'more-edit'], [['next', 'previous'], 'music', 'music'],
    [['next', 'tasks'], 'music', 'tasks'], [['tasks', 'next'], 'music', 'shortcuts'], [['tasks', 'tasks'], 'music', 'tasks']]) it(`${keys.join(' and ')} in the same moment lead from ${from} to ${to}`, at({ page: from }, async (deck) => {
    await stay(deck, PAGES.indexOf(from) + 1);
    await together(deck, ...keys);
    await deck.wait(900);
    assert.equal(await deck.shown(), to);
    await deck.mac('go', 'next');      // and the page that is there hears the next key
    await page(deck, PAGES[(PAGES.indexOf(to) + 1) % PAGES.length]);
  }));

  // a busy phone takes its time until the next page comes in
  const lateTurns = [() => {
    if (window !== top) return;
    window.addEventListener('message', (event) => {
      if (!event.data || event.data.phonebox !== 'goto' || event.data.late) return;
      event.stopImmediatePropagation();
      setTimeout(() => window.dispatchEvent(new MessageEvent('message', { data: Object.assign({ late: true }, event.data), source: event.source })), 500);
    });
  }];
  for (const [first, second, to] of [['previous', 'previous', 'more-edit'], ['next', 'next', 'shortcuts'], ['tasks', 'tasks', 'tasks'], ['music', 'previous', 'more-edit']]) it(`${first} and then ${second} before the page has turned lead to ${to}`, at({ page: 'agents', init: lateTurns }, async (deck) => {
    await stay(deck, 5);
    await deck.mac('go', first);
    await deck.wait(200);
    assert.equal(await deck.shown(), 'agents', 'it has not turned yet');
    await deck.mac('go', second);
    await deck.wait(1700);
    assert.equal(await deck.shown(), to);
  }));

  it('Controls twice in the same moment is Controls once: nobody has seen it yet', at({ page: 'music' }, async (deck) => {
    await stay(deck, 4);
    await together(deck, 'controls', 'controls');
    await deck.wait(700);
    assert.equal(await shown(deck, 'music'), 'controls');
  }));

  it('a key twice in a row goes there and back again', at({ page: 'music' }, async (deck) => {
    await stay(deck, 4);
    const gone = await leaves(deck, 'music');
    await deck.mac('go', 'tasks');
    await gone();
    await deck.mac('go', 'tasks');
    await deck.wait(200);
    await page(deck, 'music');
    await deck.wait(700);
    assert.equal(await deck.shown(), 'music');
    await deck.mac('go', 'agents');
    await page(deck, 'agents');      // Music, which was left and came back, hears keys again
  }));

  it('next and previous turn pages', at({ page: 'shortcuts' }, async (deck) => {
    await deck.mac('go', 'next');
    await page(deck, 'more-edit');
    await deck.wait(600);
    await deck.mac('go', 'previous');
    await page(deck, 'shortcuts');
  }));
});

describe('The light for a microphone or camera', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('light', { music: { island: false } }); browser = await openBrowser(); });
  after(() => browser.close());
  const words = (page) => page.evaluate(() => { const light = document.getElementById('live'); return light.classList.contains('show') ? (light.classList.contains('muted') ? 'grey: ' : 'red: ') + light.innerText.replace(/\s+/g, ' ').trim() : ''; });

  for (const page of ['shortcuts', 'tasks', 'music']) it('hangs on ' + page + ' during a call, and a tap mutes', () => withDeck(browser, { page }, async (deck) => {
    const frame = await deck.frame(page);
    assert.equal(await words(frame), '');
    await deck.mac('call', true);
    await until(async () => (await words(frame)) === 'red: Microphone and camera are live Meet · Tap to mute', 'the light');
    await deck.wait(500);
    await deck.press(frame, '#live');
    await until(async () => (await words(frame)) === 'grey: Microphone is muted Meet · Tap to speak', 'mute');
    assert.deepEqual(await deck.state('runs'), ['dekko-microphone']);
    assert.equal(await deck.state('mac.live.muted'), true);
    await deck.press(frame, '#live');
    await until(async () => !(await deck.state('mac.live.muted')), 'the sound is back');
    await deck.mac('call', false);
    await until(async () => (await words(frame)) === '', 'the light is off');
  }));

  it('gets short after a moment, and a camera alone cannot be muted', () => withDeck(browser, {}, async (deck) => {
    const frame = await deck.frame('shortcuts');
    await deck.mac('push', 'live', { microphone: [], camera: true, muted: false, canMute: false });
    await until(async () => (await words(frame)) === 'red: Camera is on', 'the light');
    await until(async () => (await words(frame)) === 'red: On', 'the short light', 8000);
    await deck.press(frame, '#live');
    await until(async () => (await words(frame)) === 'red: Camera is on', 'the words again');
    assert.deepEqual(await deck.state('runs'), []);
    await deck.mac('push', 'live', 'nonsense');
    await until(async () => (await words(frame)) === '', 'nothing');
  }));
});

describe('Themes', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('themes', { music: { island: false } }); browser = await openBrowser(); });
  after(() => browser.close());
  const look = (page) => page.evaluate(() => ['--bg', '--text', '--blue'].map((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()));

  it('all pages change at once, also the ones out of sight, and change back', () => withDeck(browser, { page: 'shortcuts' }, async (deck) => {
    const push = (value) => deck.tab.evaluate((theme) => window.demo.mac.push('theme', theme), value);
    const shortcuts = await deck.frame('shortcuts'), own = await look(shortcuts);
    await push({ background: '#eff1f5', foreground: '#4c4f69', accent: '#1e66f5' });
    await until(async () => (await look(shortcuts))[0] === 'rgb(239, 241, 245)', 'the light theme');
    assert.deepEqual(await look(shortcuts), ['rgb(239, 241, 245)', 'rgb(76, 79, 105)', '#1e66f5']);
    await until(async () => (await look(await deck.frame('standby')))[0] === 'rgb(239, 241, 245)', 'Standby, before anybody sees it');
    await push({ background: 'url(//example.com)', foreground: '#ffffff' });      // not a colour: nothing of it is used
    await until(async () => (await look(shortcuts))[0] === own[0], 'Dekko\'s own colours');
    assert.deepEqual(await look(shortcuts), own);
  }));

  // ---- the desktop's wallpaper

  /** A picture of these colours side by side. */
  const picture = (page, ...colours) => page.evaluate((all) => {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
    [canvas.width, canvas.height] = [640, 360];
    all.forEach((colour, i) => { pen.fillStyle = colour; pen.fillRect(i * 640 / all.length, 0, 640 / all.length, 360); });
    return canvas.toDataURL('image/jpeg', .9);
  }, colours);
  const push = (deck, key, value) => deck.tab.evaluate(([name, data]) => window.demo.mac.push(name, data), [key, value]);
  const strength = (page) => page.evaluate(() => { const shown = document.querySelector('#wall i.on'); return shown ? Number(getComputedStyle(shown).opacity) : 0; });
  const settled = async (page) => { let last = -1; await until(async () => { const now = await strength(page), same = now === last && now > 0; last = now; return same; }, 'the wallpaper'); };

  /** What a screenshot shows between the words: the contrast of the page's ink, and of the paler one, with every dot of it. */
  async function contrasts(deck, page, where) {
    await page.addStyleTag({ content: '#desk, #standby, #tasks { color: transparent !important; } #desk *, #standby *, #tasks * { visibility: hidden !important; } .card, #dock { visibility: visible !important; }' });
    const box = await page.locator(where).first().boundingBox(), shot = (await deck.tab.screenshot({ clip: { x: box.x + 30, y: box.y + 12, width: box.width - 60, height: box.height - 24 } })).toString('base64');
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
      [canvas.width, canvas.height] = [image.width, image.height];
      pen.drawImage(image, 0, 0);
      const dots = pen.getImageData(0, 0, image.width, image.height).data;
      const glare = (c) => c.reduce((sum, v, i) => { v /= 255; return sum + (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i]; }, 0);
      const probe = document.body.appendChild(document.createElement('b'));
      const ink = (name) => { probe.style.color = `var(${name})`; const [r, g, b, a = 1] = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number); return { rgb: [r, g, b], a }; };
      const least = ({ rgb, a }) => {
        let low = 99;
        for (let i = 0; i < dots.length; i += 4 * 97) {
          const under = [dots[i], dots[i + 1], dots[i + 2]], [x, y] = [glare(under), glare(rgb.map((v, k) => v * a + under[k] * (1 - a)))].sort((p, q) => p - q);
          low = Math.min(low, (y + .05) / (x + .05));
        }
        return low;
      };
      return [least(ink('--text')), least(ink('--text-2'))];
    }, shot);
  }

  for (const [name, theme] of [['dark', { background: '#1a1b26', foreground: '#c0caf5' }], ['light', { background: '#eff1f5', foreground: '#4c4f69' }], ['Dekko\'s own', false]]) {
    it(`a wallpaper leaves every word easy to read: ${name}`, () => withDeck(browser, { page: 'shortcuts' }, async (deck) => {
      const page = await deck.frame('shortcuts');
      await push(deck, 'theme', theme);
      await deck.tab.waitForTimeout(200);
      const own = { page: (await contrasts(deck, page, '#deck'))[0], card: (await contrasts(deck, page, '#dock'))[1] }, enough = (contrast) => Math.min(4.5, contrast * .9) - .1;
      for (const colours of [['#ffffff'], ['#000000'], ['#ffffff', '#000000', '#ff2020', '#20ff20', '#2020ff']]) {
        await push(deck, 'wallpaper', await picture(page, ...colours));
        await deck.tab.waitForTimeout(150);
        await settled(page);
        assert.ok(await strength(page) >= .14, 'it can be seen');
        const [text] = await contrasts(deck, page, '#deck'), [, pale] = await contrasts(deck, page, '#dock');
        assert.ok(text >= enough(own.page), `${colours}: ${text.toFixed(2)} on the page, ${own.page.toFixed(2)} without`);
        assert.ok(pale >= enough(own.card), `${colours}: ${pale.toFixed(2)} on a card, ${own.card.toFixed(2)} without`);
      }
    }));
  }

  it('a wallpaper is behind every page but Music, comes in while a page is out of sight, and goes again', () => withDeck(browser, { page: 'shortcuts' }, async (deck) => {
    const shortcuts = await deck.frame('shortcuts'), count = (page) => page.evaluate(() => document.querySelectorAll('#wall i').length);
    assert.equal(await count(shortcuts), 0);
    await push(deck, 'wallpaper', await picture(shortcuts, '#204060'));
    await settled(shortcuts);
    for (const name of ['tasks', 'standby']) await until(async () => await count(await deck.frame(name)) === 1, name);
    assert.equal(await (await deck.frame('music')).evaluate(() => document.querySelectorAll('#wall').length), 0);
    await push(deck, 'wallpaper', await picture(shortcuts, '#602040'));
    await until(async () => await count(shortcuts) === 1 && await shortcuts.evaluate(() => document.querySelector('#wall i').classList.contains('on')), 'only the new one stays');
    for (const wrong of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,AAAA', 7, false]) {
      await push(deck, 'wallpaper', await picture(shortcuts, '#204060'));
      await until(() => shortcuts.evaluate(() => document.documentElement.classList.contains('walled')), 'a wallpaper');
      await push(deck, 'wallpaper', wrong);
      await until(async () => await strength(shortcuts) === 0 && !await shortcuts.evaluate(() => document.documentElement.classList.contains('walled')), `none for ${wrong}`);
    }
  }));
});
