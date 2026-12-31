// The pages on screens of every shape, lying and standing: phones, tablets, and Safari with its bars. With
// DEKKO_ENGINE=webkit all of this runs in Safari's engine, which is how an iPhone or iPad shows Dekko.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildDemo, frameOf, moveClock, openBrowser, ROOT, until } from './deck.mjs';

const PAGES = ['shortcuts', 'stopwatch', 'tasks', 'music', 'agents', 'controls', 'standby'];
/** What else a page may show, with a layout of its own. `since` is how many ms ago. */
const NAME = 'Write the wall text for the spring exhibition, in both languages';
const LATER = { stopwatch: [{ state: 'running', since: 2530e3 }, { state: 'running', since: 400e3, length: 25 * 60e3 }, { state: 'running', since: 400e3, length: 600 * 60e3 }, { state: 'over', before: 600 * 60e3, length: 600 * 60e3, asked: 600 }, { state: 'running', since: 2530e3, before: 36000e3 }, { state: 'paused', before: 6130e3 }, { state: 'away', before: 2530e3, name: '' }] };
const SCREENS = {
  'iPhone SE, first': [320, 568], 'iPhone SE': [375, 667], 'iPhone in Safari': [390, 664], 'iPhone from the Home Screen': [390, 844], 'narrow Android': [360, 800],
  'iPad': [820, 1180], 'large iPad': [1024, 1366], 'small tablet': [600, 960],
};

/** The languages beside English. A word may be twice as long there, and the letters higher. */
const LANGUAGES = readdirSync(ROOT + 'pages/words').filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));

let browser, demo = 'shapes';
before(async () => { await buildDemo('shapes'); browser = await openBrowser(); });
after(() => browser.close());

/** Waits until nothing moves that comes to an end. */
const still = (frame) => frame.evaluate(() => Promise.allSettled(document.getAnimations().filter((motion) => motion.effect.getComputedTiming().endTime < 5000).map((motion) => motion.finished)));

/** `edges`: what a notch, a status bar and a home bar take, top, right, bottom and left. */
async function open(page, width, height, edges, init) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, locale: 'en-GB' });
  await moveClock(context, '2026-09-15T10:09:00');
  if (init) await context.addInitScript(init);
  const tab = await context.newPage(), errors = [];
  tab.on('pageerror', (error) => errors.push(String(error)));
  tab.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await tab.goto(pathToFileURL(ROOT + `build/demo-${demo}.html`).href + '?bare&page=' + page);
  const frame = await frameOf(tab, page);
  await until(() => frame.evaluate(() => innerWidth > 0 && document.readyState === 'complete'), 'its size');
  if (edges) {      // through the demo, which also answers a page that asks late: written into the page alone, that answer would put them back to none
    await tab.evaluate((sizes) => window.demo.edges(sizes), edges);
    await until(() => frame.evaluate((top) => document.documentElement.style.getPropertyValue('--top') === top + 'px', edges[0]), 'its edges');
  }
  await tab.waitForTimeout(300);
  await still(frame);
  return { tab, frame, errors, close: () => context.close() };
}

/** What sticks out of the screen, or is cut off by its card. Lists scroll and may be longer. */
const misplaced = ([top, right, bottom, left] = [0, 0, 0, 0]) => {
  const found = [], shown = (node) => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden' && !node.closest('.scroll, #lyrics, #popup, .hang, #menu, .layer, #beside, [hidden]');
  for (const node of document.querySelectorAll('body *')) {
    if (node.parentElement.closest('#ruler') || node.matches('.cover')) continue;      // they move under a finger, and only the line itself has to fit; the shade behind a sheet goes to the edges
    if (!shown(node) || node.closest('#backdrop, #shade, #wall, svg svg') || /^(standby|running|half|desk|deck)$/.test(node.id)) continue;      // Standby and the running time drift a little, so that nothing burns in
    const box = node.getBoundingClientRect(), name = node.tagName.toLowerCase() + (node.id ? '#' + node.id : '.' + (node.getAttribute('class') || '')) + ' ' + node.textContent.trim().slice(0, 20);
    if (!box.width || !box.height) continue;
    if (box.left < left - 1 || box.top < top - 1 || box.right > innerWidth - right + 1 || box.bottom > innerHeight - bottom + 1) found.push('off the screen: ' + name);
    const card = node.closest('.card');
    if (card && card !== node && !node.closest('.sheet, .pages')) {
      const around = card.getBoundingClientRect();
      if (box.bottom > around.bottom + 1 || box.right > around.right + 1) found.push('out of its card: ' + name);
    }
  }
  return found;
};

/** Nothing sticks out, whatever the page shows. */
async function fits(deck, page, edges) {
  assert.deepEqual(await deck.frame.evaluate(misplaced, edges), [], page);
  for (const watch of LATER[page] || []) {
    await deck.tab.evaluate((now) => { const { mac } = window.demo; Object.assign(mac.watch, now, { since: now.since && Date.now() - now.since }); mac.tellWatch(); }, { name: NAME, since: 0, before: 0, length: 0, ...watch });
    await until(() => deck.frame.locator(watch.state === 'over' ? '#over h1' : '#digits').isVisible(), 'the time');
    await still(deck.frame);
    assert.deepEqual(await deck.frame.evaluate(misplaced, edges), [], `${page}, ${watch.state} for ${watch.before || watch.since} ms of ${watch.length || 0}`);
  }
  if (page === 'stopwatch') await furtherFits(deck, edges);
  if (page === 'shortcuts') await callFits(deck, edges);
}

/** The microphone on the whole screen, with more names than fit. */
async function callFits({ tab, frame }, edges) {
  await tab.evaluate((names) => window.demo.mac.push('live', { microphone: names, camera: true, muted: true, canMute: true }), [NAME, 'OBS Studio']);
  await frame.locator('#live.show').waitFor();
  await still(frame);
  await frame.evaluate(() => document.getElementById('live').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true })));
  await until(() => frame.locator('#call.show h1').isVisible(), 'the microphone');
  await frame.evaluate(() => document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true })));
  await still(frame);
  const [top, right, bottom, left] = edges || [0, 0, 0, 0];
  const out = await frame.evaluate(([t, r, b, l]) => [...document.querySelectorAll('#call > div *')].filter((node) => { const box = node.getBoundingClientRect(); return box.width && (box.left < l + 1 || box.top < t + 1 || box.right > innerWidth - r - 1 || box.bottom > innerHeight - b - 1); }).map((node) => node.className || node.tagName), [top, right, bottom, left]);
  assert.deepEqual(out, [], 'the microphone on the whole screen');
  await tab.evaluate(() => window.demo.mac.call(false));
  await until(async () => !(await frame.locator('#call.show').count()), 'it goes with the call');
  await still(frame);
}

/** The timer before it runs, your week with a long day in it, and the twelve weeks. */
async function furtherFits({ tab, frame }, edges) {
  const names = Array.from({ length: 8 }, (_, i) => [NAME + ' ' + i, 700 - i]), parts = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((name) => [name, 120]);
  await tab.evaluate((now) => { const { mac } = window.demo; Object.assign(mac.watch, now); mac.tellWatch(); }, { state: 'idle', since: 0, before: 0, choice: 600, days: [0, 5, 1080, 600, 1440, 60, 1080], names, parts: [[], [[0, 5]], parts, [[0, 600]], [[1, 1440]], [[2, 60]], parts], goal: 630, last: 9999, custom: 599, times: [[NAME, 600]], task: 0,
    facts: { streak: 84, longest: 1439, hours: [21, 24] }, yearFacts: { streak: 365, longest: 1439, hours: [21, 24] }, year: Array.from({ length: 371 }, (_, i) => i * 4) });
  const looks = [['the timer', '#tiles', null], ['the ruler', '#pick', '#custom', 650], ['another time', '#ask.show', '#line .chip', 650], ['back', '#tiles', '#ask'], ['all names', '#all.show', '#line .chip.all'], ['where to type', '#wait.show', '#all .new'], ['back again', '#tiles', '#wait .button'], ['your week', '#seven', '#week'], ['a day', '#one', '#large .day:nth-child(3)'], ['twelve weeks', '#twelve', '#views [data-view="2"]'], ['the year', '#year', '#views [data-view="3"]'], ['the settings', '#set.show', '#stats .dots']];
  for (const [what, there, press, hold] of looks) {
    await tab.waitForTimeout(650);      // it takes no second tap right after a change
    if (hold) {
      const node = frame.locator(press).first();
      await node.dispatchEvent('pointerdown', { isPrimary: true });
      await tab.waitForTimeout(hold);
      await node.dispatchEvent('pointerup', { isPrimary: true });
    } else if (press) await frame.locator(press).tap(/^#(ask|all)$/.test(press) ? { position: { x: 5, y: 5 } } : {});
    if (what === 'the ruler') await tab.waitForTimeout(200);
    await until(() => frame.locator(there).isVisible(), what);
    await still(frame);
    assert.deepEqual(await frame.evaluate(misplaced, edges), [], what);
    if (what === 'the year') {
      const [least, rem] = await frame.evaluate(() => {
        const boxes = [...document.querySelectorAll('#year .fact')].map((node) => node.getBoundingClientRect());
        return [Math.min(...boxes.slice(1).map((box, i) => box.left - boxes[i].right)), parseFloat(getComputedStyle(document.documentElement).fontSize)];
      });
      assert.ok(least > .15 * rem, `the three facts run into each other: ${least} px between them`);
    }
    if (what === 'the ruler') { await tab.waitForTimeout(500); await frame.locator('#cancel').tap(); }
  }
}

for (const [name, [short, long]] of Object.entries(SCREENS)) {
  for (const [way, width, height] of [['standing', short, long], ['lying', long, short]]) {
    test(`${name}, ${way}: every page fits`, async () => {
      for (const page of PAGES) {
        const deck = await open(page, width, height);
        await fits(deck, page);
        assert.deepEqual(deck.errors, [], page);
        await deck.close();
      }
    });
  }
}

for (const language of LANGUAGES) for (const [way, width, height] of [['standing', 360, 780], ['lying', 667, 375]]) {
  test(`narrow phone in ${language}, ${way}: every page fits`, async () => {
    demo = 'shapes-' + language;
    try {
      await buildDemo(demo, { locale: language });
      for (const page of PAGES) {
        const deck = await open(page, width, height);
        await fits(deck, page);
        assert.deepEqual(deck.errors, [], page);
        await deck.close();
      }
    } finally { demo = 'shapes'; }
  });
}

for (const [name, width, height, edges] of [['standing', 390, 844, [47, 0, 34, 0]], ['with an island, standing', 402, 874, [62, 0, 34, 0]], ['lying', 844, 390, [0, 47, 21, 47]], ['with a home button, standing', 375, 667, [20, 0, 0, 0]], ['or iPad, lying', 1180, 820, [24, 0, 20, 0]], ['or iPad, standing', 820, 1180, [24, 0, 20, 0]]]) {
  test(`an iPhone ${name}: nothing under its notch and its bars`, async () => {
    for (const page of PAGES) {
      const deck = await open(page, width, height, edges);
      await fits(deck, page, edges);
      await deck.close();
    }
  });
}

test('a standing phone has its icons in three columns, and none under the dock', async () => {
  const deck = await open('shortcuts', 390, 844);
  const [columns, lowest, dock, icon] = await deck.frame.evaluate(() => {
    const boxes = [...document.querySelectorAll('#grid .app')].map((node) => node.getBoundingClientRect());
    return [new Set(boxes.map((box) => Math.round(box.left))).size, Math.max(...boxes.map((box) => box.bottom)), document.getElementById('dock').getBoundingClientRect().top, document.querySelector('#grid .icon').offsetWidth];
  });
  assert.equal(columns, 3);
  assert.ok(lowest < dock, `${lowest} is under ${dock}`);
  assert.ok(icon > 70, `icons of ${icon} px are too small for a thumb`);
  await deck.close();
});

test('turning the phone moves the volume and the backdrop with it', async () => {
  const deck = await open('music', 844, 390), { frame, tab } = deck;
  const level = () => frame.locator('#percent').textContent();
  const drag = async (dx, dy) => {
    const box = await frame.locator('#track').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    for (let i = 1; i <= 8; i++) await tab.mouse.move(x + dx * i / 8, y + dy * i / 8);
    await tab.mouse.up();
  };
  const canvas = () => frame.evaluate(() => { const node = document.getElementById('backdrop'); return [node.width, node.height, node.getContext('2d').getImageData(node.width / 2, 4, 1, 1).data[3]]; });
  assert.deepEqual(await canvas(), [96, 54, 255]);
  const first = parseInt(await level(), 10);
  await drag(0, -60);
  const up = parseInt(await level(), 10);
  assert.ok(up > first, `up made ${first} into ${up}`);
  await tab.setViewportSize({ width: 390, height: 844 });
  await until(async () => (await canvas())[0] === 54, 'the standing backdrop');
  assert.deepEqual(await canvas(), [54, 96, 255]);
  await drag(-80, 0);
  const left = parseInt(await level(), 10);
  assert.ok(left < up, `left made ${up} into ${left}`);
  assert.deepEqual(deck.errors, []);
  await deck.close();
});

/** Controls or Standby of that page: each has its own. */
const layerOf = async (frame, name) => (await frame.locator(`iframe.layer[title="${name}"]`).elementHandle()).contentFrame();

/** A finger that moves on a page. It is made in the page, because Safari's engine cannot be told to swipe from outside. */
const swipe = (frame, from, to, { slow = 16, hold = 0 } = {}) => frame.evaluate(async ([[x, start], [, end], slow, hold]) => {
  const target = document.elementFromPoint(x, start);
  const send = (type, y) => {
    const touch = { identifier: 1, target, clientX: x, clientY: y, screenX: x, screenY: y }, down = type === 'touchend' ? [] : [touch];
    const event = new Event(type, { bubbles: true, cancelable: true });
    for (const [name, value] of Object.entries({ touches: down, targetTouches: down, changedTouches: [touch] })) Object.defineProperty(event, name, { value });
    target.dispatchEvent(event);
  };
  send('touchstart', start);
  for (let i = 1; i <= 8; i++) { await new Promise((done) => setTimeout(done, slow)); send('touchmove', start + (end - start) * i / 8); }
  await new Promise((done) => setTimeout(done, hold));
  send('touchend', end);
}, [from, to, slow, hold]);

for (const page of ['shortcuts', 'music', 'agents']) test('the layers above and below ' + page + ' fill a standing phone, and leave again', async () => {
  const deck = await open(page, 390, 844), { frame, tab } = deck;
  const layers = () => frame.evaluate(() => Object.fromEntries([...document.querySelectorAll('iframe')].map((node) => { const box = node.getBoundingClientRect(); return [node.title, [Math.round(box.top) || 0, box.width, box.height]]; })));
  await swipe(frame, [200, 60], [200, 520]);
  // on a slow computer it once said 0 and was still 7 px away a moment later, so it has to say so twice
  const there = async (name) => { const at = async () => (await layers())[name]?.[0] === 0; if (!await at()) return false; await tab.waitForTimeout(120); return at(); };
  await until(() => there('controls'), 'Controls comes down');
  assert.deepEqual((await layers()).controls, [0, 390, 844]);
  await swipe(await layerOf(frame, 'controls'), [200, 700], [200, 200]);
  await until(async () => (await layers()).controls?.[0] !== 0, 'and leaves');
  await swipe(frame, [200, 700], [200, 200]);
  await until(() => there('standby'), 'Standby comes up');
  assert.deepEqual(deck.errors, []);
  await deck.close();
});

// ---- a tablet shows two pages at once

/** The page in the other half: its name, its frame, and where it is. */
async function besideOf({ frame }) {
  const found = await frame.evaluate(() => [...document.querySelectorAll('#beside iframe')].filter((node) => getComputedStyle(node).visibility === 'visible')
    .map((node) => { const { left, top, width, height } = node.getBoundingClientRect(); return { name: node.title.replace(' beside', ''), box: [left, top, width, height].map(Math.round) }; }));
  if (found.length !== 1) return null;      // none, or one on its way
  for (const one of frame.childFrames()) if ((await (await one.frameElement()).getAttribute('title')) === found[0].name + ' beside') return { ...found[0], frame: one };
  return null;
}
const isBeside = (deck, name) => until(async () => (await besideOf(deck))?.name === name, name + ' beside');
/** A quick finger to the side, made in the page like the one above. */
const flick = (frame, dx) => frame.evaluate((way) => {
  const target = document.elementFromPoint(innerWidth / 2, 20), x = innerWidth / 2;
  for (const [type, at] of [['touchstart', x], ['touchmove', x + way / 2], ['touchend', x + way]]) {
    const touch = { identifier: 1, target, clientX: at, clientY: 20, screenX: at, screenY: 20 }, down = type === 'touchend' ? [] : [touch];
    const event = new Event(type, { bubbles: true, cancelable: true });
    for (const [name, value] of Object.entries({ touches: down, targetTouches: down, changedTouches: [touch] })) Object.defineProperty(event, name, { value });
    target.dispatchEvent(event);
  }
}, dx);

for (const [name, width, height, half] of [['lying', 1024, 768, [512, 0, 512, 768]], ['standing', 768, 1024, [0, 512, 768, 512]], ['lying, wide', 1280, 800, [640, 0, 640, 800]], ['small, lying in Safari', 1132, 634, [566, 0, 566, 634]]]) {
  test(`a tablet, ${name}: both halves fit, whatever is in the second`, async () => {
    const icons = await open('shortcuts', width, height);
    for (const side of ['music', 'agents', 'standby', 'tasks']) {
      await isBeside(icons, side);
      const other = await besideOf(icons);
      assert.deepEqual(other.box, half, side);
      await until(() => other.frame.evaluate(() => innerWidth > 0 && document.readyState === 'complete'), 'its size');
      await still(other.frame);
      assert.deepEqual(await other.frame.evaluate(misplaced), [], side);
      await flick(other.frame, -120);
      await icons.tab.waitForTimeout(450);
    }
    await icons.tab.evaluate(() => { const canvas = document.createElement('canvas'); canvas.getContext('2d').fillRect(0, 0, 300, 150); window.demo.mac.push('wallpaper', canvas.toDataURL('image/png')); });
    for (const side of ['music', 'agents']) {      // one wallpaper goes through both halves
      await isBeside(icons, side);
      const other = await besideOf(icons), shown = () => other.frame.evaluate(() => [document.documentElement.classList.contains('walled') ? getComputedStyle(document.getElementById('wall')).display : 'none', getComputedStyle(document.body).backgroundColor]);
      if (side === 'agents') await until(async () => (await shown()).join() === 'none,rgba(0, 0, 0, 0)', 'a half that lets it through');
      if (side === 'music') await flick(other.frame, -120);
    }
    await icons.tab.evaluate(() => window.demo.mac.push('wallpaper', false));
    await isBeside(icons, 'agents');
    for (const next of ['standby', 'tasks', 'music']) { await flick((await besideOf(icons)).frame, -120); await isBeside(icons, next); await icons.tab.waitForTimeout(450); }
    await isBeside(icons, 'music');      // once round
    const covered = await icons.frame.evaluate(([left, top]) => [...document.querySelectorAll('#deck .icon, #dock')].filter((node) => { const box = node.getBoundingClientRect(); return left ? box.right > left : box.bottom > top; }).length, half);
    assert.equal(covered, 0, 'icons under the other half');
    assert.deepEqual(icons.errors, []);
    await icons.close();

    const music = await open('music', width, height);
    await isBeside(music, 'tasks');
    assert.deepEqual((await besideOf(music)).box, half);
    for (const lyrics of [false, true]) {
      if (lyrics) await music.frame.locator('#toggle').tap();
      await music.tab.waitForTimeout(400);
      const over = await music.frame.evaluate(([left, top]) => [...document.querySelectorAll('#half *')].filter((node) => {
        const box = node.getBoundingClientRect();
        return box.width && !node.closest('#lyrics') && (left ? box.right > left + 1 : box.bottom > top + 1);
      }).map((node) => node.id || node.className), half);
      assert.deepEqual(over, [], lyrics ? 'with lyrics' : 'without');
    }
    assert.deepEqual(music.errors, []);
    await music.close();
  });
}

test('the other half: music while it plays, tasks a minute after, and what a finger put there stays', async () => {
  const deck = await open('shortcuts', 1024, 768, null, () => { const wait = window.setTimeout; window.setTimeout = (act, ms, ...more) => wait(act, ms === 60e3 ? 1500 : ms, ...more); }), { tab } = deck;
  const press = () => tab.evaluate(() => window.demo.mac.run('play'));
  await isBeside(deck, 'music');
  await press();
  await tab.waitForTimeout(700);
  assert.equal((await besideOf(deck)).name, 'music', 'a short pause changes nothing');
  await press();
  await tab.waitForTimeout(1800);
  assert.equal((await besideOf(deck)).name, 'music', 'it went on');
  await press();
  await isBeside(deck, 'tasks');
  await press();
  await isBeside(deck, 'music');
  await flick((await besideOf(deck)).frame, 120);
  await isBeside(deck, 'tasks');
  await tab.waitForTimeout(2500);
  assert.equal((await besideOf(deck)).name, 'tasks', 'a finger chose tasks while the music goes on');
  assert.deepEqual(deck.errors, []);
  await deck.close();
});

test('the other half works: a task is done there, and a list keeps the finger that moves on it', async () => {
  const deck = await open('shortcuts', 1024, 768), { frame, tab } = deck;
  await isBeside(deck, 'music');
  await flick((await besideOf(deck)).frame, 120);
  await isBeside(deck, 'tasks');
  const tasks = (await besideOf(deck)).frame;
  await tasks.locator('.task').first().waitFor();
  const box = await tasks.locator('.list').first().boundingBox();
  assert.ok(box.x > 512);
  await swipe(tasks, [250, 200], [250, 700]);
  await tab.waitForTimeout(500);
  assert.equal(await frame.evaluate(() => document.getElementById('desk').style.transform), '', 'Controls stays away');
  assert.ok((await tab.evaluate(() => window.demo.runs)).includes('dekko-task-sync'), 'pulling the list refreshes');
  await swipe(frame, [200, 60], [200, 600]);
  await until(() => frame.evaluate(() => document.getElementById('desk').style.visibility === 'hidden'), 'Controls over both halves');
  assert.deepEqual(deck.errors, []);
  await deck.close();
});

/** A real finger, at px of the whole screen. Safari's engine takes none from a test, so there it is a mouse. */
async function finger(tab, from, to, ms = 400, hold = 0) {
  if (process.env.DEKKO_ENGINE === 'webkit') {
    await tab.mouse.move(...from);
    await tab.mouse.down();
    await tab.waitForTimeout(hold);
    await tab.mouse.move(...to, { steps: 10 });
    return tab.mouse.up();
  }
  const cdp = await tab.context().newCDPSession(tab), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x: from[0], y: from[1] }]);
  await tab.waitForTimeout(hold);
  for (let i = 1; i <= 10; i++) {
    await tab.waitForTimeout(ms / 10);
    await send('touchMove', [{ x: from[0] + (to[0] - from[0]) * i / 10, y: from[1] + (to[1] - from[1]) * i / 10 }]);
  }
  await send('touchEnd', []);
}

test('the bar between the lists works in the other half, and turns nothing', async () => {
  for (const [width, height, way] of [[1024, 768, [0, -140]], [768, 1024, [-140, 0]]]) {
    const deck = await open('shortcuts', width, height), { frame, tab } = deck;
    await isBeside(deck, 'music');
    await flick((await besideOf(deck)).frame, 120);
    await isBeside(deck, 'tasks');
    await tab.waitForTimeout(500);
    const tasks = (await besideOf(deck)).frame;
    await tasks.locator('.task').first().waitFor();
    const box = await tasks.locator('#split').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    for (const ms of [400, 90]) {      // slowly, and as quick as a finger that turns pages
      const before = (await tab.evaluate(() => window.demo.runs)).length, now = await tasks.locator('#split').boundingBox();
      const [left, top] = ms === 90 ? [now.x + now.width / 2, now.y + now.height / 2] : [x, y], back = ms === 90 ? -1.6 : 1;
      await finger(tab, [left, top], [left + way[0] * back, top + way[1] * back], ms, 340);
      await until(async () => (await tab.evaluate(() => window.demo.runs)).length > before, 'the size is kept');
      assert.match((await tab.evaluate(() => window.demo.runs)).pop(), /^dekko-task-split \d\d$/);
      await tab.waitForTimeout(500);
      await isBeside(deck, 'tasks');
      assert.equal(await tab.evaluate(() => window.demo.page), 'shortcuts');
      assert.equal(await frame.evaluate(() => document.getElementById('desk').style.transform), '', 'Controls stays away');
    }
    assert.deepEqual(deck.errors, []);
    await deck.close();
  }
});

test('a phone has one page', async () => {
  const phone = await open('music', 844, 390);
  assert.equal(await besideOf(phone), null);
  assert.equal(await phone.frame.evaluate(() => document.querySelectorAll('#beside iframe').length), 0, 'nothing is built that nobody sees');
  await phone.close();
});
