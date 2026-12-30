// The microphone on the whole screen, for a call. A hold on the light in the island opens it, a tap anywhere mutes, a finger up or down puts it away.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

const RED = 'rgb(215, 0, 21)', BLACK = 'rgb(0, 0, 0)';
const runs = (deck) => deck.state('runs');

describe('The microphone on the whole screen', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('call'); browser = await openBrowser(); });
  after(() => browser.close());
  const look = (page) => page.evaluate(() => { const node = document.getElementById('call'), box = node.getBoundingClientRect(); return { open: node.classList.contains('show') && getComputedStyle(node).visibility === 'visible', full: Math.abs(box.top) < 1 && Math.abs(box.left) < 1 && box.width === innerWidth && box.height === innerHeight, colour: getComputedStyle(node).backgroundColor, words: node.innerText.replace(/\s+/g, ' ').trim() }; });
  const isOpen = (page, what = 'it opens') => until(async () => { const { open, full } = await look(page); return open && full; }, what);
  const isGone = (page, what = 'it is gone') => until(async () => !(await look(page)).open, what);
  const at = (name, test, more) => () => withDeck(browser, { page: name, time: '2026-09-15T10:09:00', ...more }, async (deck) => {
    const page = await deck.frame(name);
    await deck.mac('call', true);
    await until(() => page.locator('#live.show').count(), 'the light');
    await deck.wait(600);
    await test(deck, page);
  });
  const open = async (deck, page) => { await deck.press(page, '#live', 700); await isOpen(page); };

  for (const name of ['shortcuts', 'tasks', 'music', 'agents', 'stopwatch']) it('a hold on the light opens it on ' + name + ', and a tap anywhere mutes', at(name, async (deck, page) => {
    await open(deck, page);
    assert.deepEqual(await runs(deck), [], 'the hold itself mutes nothing');
    const live = await look(page);
    assert.equal(live.colour, RED);
    assert.match(live.words, /^Meet 10:09 AM Live Microphone is live Tap anywhere to mute$/);
    await deck.tap(60, 300);
    await until(async () => (await look(page)).colour === BLACK, 'black');
    assert.match((await look(page)).words, /^Meet 10:09 AM Muted Microphone is muted Tap anywhere to speak$/);
    assert.deepEqual(await runs(deck), ['dekko-microphone']);
    await until(() => deck.state('mac.live.muted'), 'the computer has done it');
    await deck.wait(400);
    await deck.tap(700, 60);
    await until(async () => (await look(page)).colour === RED, 'red again');
    assert.equal(await deck.shown(), name);
  }));

  for (const [way, by] of [['up', -150], ['down', 150]]) it('a finger ' + way + ' puts it away, and opens nothing else', at('shortcuts', async (deck, page) => {
    await open(deck, page);
    await deck.drag([390, 180], [393, 180 + by], { ms: 180 });
    await isGone(page);
    await deck.wait(500);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('iframe.layer')].some((layer) => getComputedStyle(layer).visibility === 'visible' && Math.abs(layer.getBoundingClientRect().top) < 5)), false);
    assert.deepEqual(await runs(deck), [], 'and mutes nothing');
    assert.equal(await page.locator('#live.show').count(), 1, 'the light is still there');
    await deck.press(page, '#live', 700);
    await isOpen(page, 'and opens it again');
  }));

  it('follows the finger, and comes back if it was not far', at('shortcuts', async (deck, page) => {
    await open(deck, page);
    await deck.drag([390, 100], [390, 160], { ms: 500, lift: false });
    let top;      // the finger lies still now: a busy computer may have to draw the last bit first
    await until(async () => Math.abs((top = await page.evaluate(() => document.getElementById('call').getBoundingClientRect().top)) - 60) < 14, 'under the finger', 1500).catch(() => assert.fail('under the finger: ' + top));
    await deck.wait(250);
    await deck.lift();
    await isOpen(page, 'back in place');
    assert.deepEqual(await runs(deck), []);
  }));

  it('goes with the call, and with the page', at('shortcuts', async (deck, page) => {
    await open(deck, page);
    await deck.mac('call', false);
    await isGone(page, 'the call is over');
    await deck.mac('call', true);
    await deck.wait(700);
    assert.equal((await look(page)).open, false, 'the next call begins with the small light');
    await open(deck, page);
    await deck.mac('go', 'tasks');
    await until(async () => (await deck.shown()) === 'tasks', 'another page');
    await deck.wait(600);
    await deck.mac('go', 'shortcuts');
    await until(async () => (await deck.shown()) === 'shortcuts', 'and back');
    await deck.wait(300);
    assert.equal((await look(page)).open, false);
  }));

  it('a quick finger to the side turns the page, as anywhere', at('tasks', async (deck, page) => {
    await open(deck, page);
    await deck.drag([550, 180], [250, 184], { ms: 160 });
    await until(async () => (await deck.shown()) === 'shortcuts', 'the next page');
    assert.deepEqual(await runs(deck), []);
  }));

  it('stays for as long as the call, though nobody touches the phone', at('music', async (deck, page) => {
    await open(deck, page);
    await deck.wait(8500);
    assert.equal(await deck.shown(), 'music');
    assert.equal((await look(page)).open, true);
    await deck.drag([390, 180], [393, 330], { ms: 180 });
    await isGone(page);
    await until(async () => (await deck.shown()) === 'shortcuts', 'and after it PhoneBox goes to its first page as always', 12000);
  }, { idle: 7 }));

  it('never says muted for longer than a moment if the computer does not say so', at('shortcuts', async (deck, page) => {
    await deck.tab.evaluate(() => { window.demo.mac.run = () => {}; });      // it did not work, or somebody took it back at once: then nothing has changed, and nothing is sent
    const light = () => page.evaluate(() => document.getElementById('live').classList.contains('muted'));
    await deck.press(page, '#live');
    await until(light, 'the light shows the tap at once', 900);
    await until(async () => !(await light()), 'and is red again', 4500);
    await open(deck, page);
    await deck.tap(200, 200);
    await until(async () => (await look(page)).colour === BLACK, 'so does the whole screen', 900);
    await until(async () => (await look(page)).colour === RED, 'red again', 4500);
    await deck.mac('push', 'live', { microphone: ['Meet'], camera: false, muted: true, canMute: true });
    await until(async () => (await look(page)).colour === BLACK, 'what the computer says counts');
    await deck.wait(3800);
    assert.equal((await look(page)).colour, BLACK, 'and stays');
  }));

  it('a camera alone has no microphone to show', at('shortcuts', async (deck, page) => {
    await deck.mac('push', 'live', { microphone: [], camera: true, muted: false, canMute: false });
    await deck.wait(400);
    await deck.press(page, '#live', 700);
    await deck.wait(400);
    assert.equal((await look(page)).open, false);
  }));

  it('where the computer cannot mute, it shows and does nothing', at('shortcuts', async (deck, page) => {
    await deck.mac('push', 'live', { microphone: ['Meet', 'OBS'], camera: false, muted: false, canMute: false });
    await deck.wait(400);
    await open(deck, page);
    assert.match((await look(page)).words, /^Meet, OBS 10:09 AM Live Microphone is live$/);
    await deck.tap(390, 200);
    await deck.wait(400);
    assert.deepEqual(await runs(deck), []);
  }));
});
