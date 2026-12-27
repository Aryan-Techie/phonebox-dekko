import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

describe('Mac controls and Standby', { concurrency: 3 }, () => {
  let browser;
  before(async () => { buildDemo('layers'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (options, test) => () => withDeck(browser, { page: 'shortcuts', ...options }, test);

  /** Which of the three is on screen: the frame's own y position says it. */
  const shown = async (deck) => {
    const page = await deck.frame('shortcuts');
    return page.evaluate(() => {
      const layer = [...document.querySelectorAll('iframe.layer')].find((frame) => getComputedStyle(frame).visibility === 'visible' && Math.abs(frame.getBoundingClientRect().top) < 2);
      return layer ? layer.title : 'shortcuts';
    });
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
    await deck.wait(80);
    const page = await deck.frame('shortcuts');
    const top = await page.evaluate(() => document.querySelector('#deck').getBoundingClientRect().top);
    assert.ok(top > 70 && top < 105, 'the page is at ' + top);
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
    await until(async () => (await deck.shown()) === 'music', 'Music');
    await deck.wait(700);
    await deck.mac('go', 'shortcuts');
    await until(async () => (await deck.shown()) === 'shortcuts' && (await shown(deck)) === 'shortcuts', 'Shortcuts');
  }));

  it('hotkeys: a second press closes a layer, next and previous turn pages', at({ page: 'music' }, async (deck) => {
    await deck.mac('go', 'controls');
    await until(async () => (await deck.shown()) === 'shortcuts' && (await shown(deck)) === 'controls', 'Mac controls from Music');
    await deck.wait(300);
    await deck.mac('go', 'controls');
    await until(async () => (await shown(deck)) === 'shortcuts', 'closed again');
    await deck.wait(300);
    await deck.mac('go', 'next');
    await until(async () => (await deck.shown()) === 'music', 'next');
    await deck.wait(600);
    await deck.mac('go', 'previous');
    await until(async () => (await deck.shown()) === 'shortcuts', 'previous');
  }));
});

describe('The light for a microphone or camera', { concurrency: 3 }, () => {
  let browser;
  before(async () => { buildDemo('light'); browser = await openBrowser(); });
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
  before(async () => { buildDemo('themes'); browser = await openBrowser(); });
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
});
