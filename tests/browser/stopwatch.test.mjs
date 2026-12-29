// The stopwatch. The computer keeps the time and says since when it runs; the page counts from there. Here demo/mac.js is that computer.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

const MINUTE = 60e3, HOUR = 60 * MINUTE;
const NOON = '2026-09-15T12:09:00';      // a Tuesday

/** The computer says that this is so now. `ago`: ms since the time began to run. */
const tell = (deck, change, ago) => deck.tab.evaluate(([more, ms]) => {
  const { mac } = window.demo;
  Object.assign(mac.watch, { state: ms == null ? mac.watch.state : 'running', since: ms == null ? 0 : Date.now() - ms }, more);
  mac.tellWatch();
}, [change, ago]);
const digits = (page) => page.locator('#digits').innerText();
const reads = (page, pattern, what = 'the time ' + pattern) => until(async () => pattern.test(await digits(page)), what);
const runs = (deck) => deck.state('runs');
const text = (page, selector) => page.locator(selector).innerText();
const calm = (deck) => deck.wait(700);      // the page takes no second tap right after a change
const isOn = (deck, name) => until(async () => (await deck.shown()) === name, name);

describe('The stopwatch', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('stopwatch'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (test, time = NOON) => () => withDeck(browser, { page: 'stopwatch', time }, async (deck) => test(deck, await deck.frame('stopwatch')));

  it('starts with one tap', at(async (deck, page) => {
    assert.equal(await digits(page), '', 'no time before it runs');
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-start 0']);
    await until(async () => (await deck.state('mac.watch.state')) === 'running', 'the computer knows');
    await reads(page, /^0:0[2-9]$/, 'it goes on');
    assert.equal(await page.locator('#start').isVisible(), false);
  }));

  const chips = (page) => page.locator('#line .chip').allInnerTexts();

  it('starts with a task', at(async (deck, page) => {
    await deck.press(page, '#line .chip[data-for="task:2"]');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Reply to Maya about the workshop');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-task 2000']);
    await until(async () => (await deck.state('mac.watch.task')) === 2, 'the computer knows which');
  }));

  it('starts with a name of your own', at(async (deck, page) => {
    await page.locator('#line .chip[data-for="name:2"]').scrollIntoViewIfNeeded();
    await deck.press(page, '#line .chip[data-for="name:2"]');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Study');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-named 2000']);
  }));

  it('has a line of what it can be for: the tasks of today, then the names', at(async (deck, page) => {
    const own = ['Writing', 'Study', 'Client work'], today = ['Send the poster to the printer', 'Reply to Maya about the workshop', 'Water the plants'];
    assert.deepEqual((await chips(page)).slice(0, 3), today);
    assert.deepEqual((await chips(page)).slice(-3), own);
    await deck.mac('push', 'tasks', { today: [{ n: 9, text: '**Write** [the talk](https://example.com)', due: '2026-09-15', priority: 4 }, { n: 10, text: 'Next week', due: '2026-09-22', priority: 4 }, { n: 11, text: 'Study', due: '2026-09-15', priority: 4 }], inbox: [{ n: 12, text: 'Some day', due: null, priority: 4 }, { n: 9, text: 'Write the talk', due: null, priority: 4 }] });
    await until(async () => (await chips(page)).join() === 'Write the talk,Study,Writing,Client work', 'only what is due, and nothing twice');
    await tell(deck, { times: [['Client work', 45], ['Study', 0]] });
    await until(async () => (await chips(page))[0] === 'Client work', 'the one from last time comes first');
    await tell(deck, { inbox: true });
    await until(async () => (await chips(page)).pop() === 'Some day', 'the inbox at the end');
    await tell(deck, { tasks: false, inbox: false });
    await until(async () => (await chips(page)).join() === 'Client work,Writing,Study', 'no tasks');
  }));

  it('what it is for can be said while it runs, corrected, and taken back', at(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'What for?');
    await calm(deck);
    await deck.press(page, '#for .chip[data-for="task:2"]');
    await until(async () => (await text(page, '#what')) === 'Reply to Maya about the workshop', 'the name');
    assert.equal(await page.locator('#for').isVisible(), false, 'and it is quiet again');
    await until(async () => (await deck.state('mac.watch.name')) === 'Reply to Maya about the workshop', 'the computer knows');
    await deck.press(page, '#what');
    await until(() => page.locator('#for').isVisible(), 'a tap on it asks again');
    assert.equal(await page.locator('#for .chip.on').innerText(), 'Reply to Maya about the workshop');
    await deck.press(page, '#for .chip[data-for="none:0"]');
    await until(async () => (await text(page, '#what')) === 'What for?', 'for nothing');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-start 0', 'dekko-stopwatch-for-task 2', 'dekko-stopwatch-for-task 0']);
    await reads(page, /^0:0\d$/, 'all the while it ran');
  }));

  it('asks once after the end, and what is said then counts', at(async (deck, page) => {
    await tell(deck, { days: [0, 0, 0, 0, 0, 0, 60] }, 42 * MINUTE + 10e3);
    await reads(page, /^42:1\d$/);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'what was kept');
    assert.match(await text(page, '#kept'), /42m kept\s+What was it for\?/);
    assert.equal(await page.locator('#line').isVisible(), false, 'only one line: a tap on the other one would start');
    await calm(deck);
    await deck.press(page, '#kept .chip[data-for="task:2"]');
    await until(async () => /42m kept\s+Reply to Maya about the workshop/.test(await text(page, '#kept')), 'said');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-finish', 'dekko-stopwatch-for-task 2']);
    assert.equal(await page.locator('#line').isVisible(), true);
    await calm(deck);
    await deck.press(page, '#undo');
    await reads(page, /^42:1\d$/);
    assert.equal(await text(page, '#what'), 'Reply to Maya about the workshop', 'taking the end back keeps it');
  }));

  it('a hold on a name means another time', at(async (deck, page) => {
    await deck.press(page, '#line .chip[data-for="task:2"]', 650);
    await until(() => page.locator('#ask.show').count(), 'the lengths');
    assert.equal(await text(page, '#ask h2'), 'Reply to Maya about the workshop');
    assert.deepEqual(await page.locator('#ask .choice').allInnerTexts(), ['15', '25', '45', '60', '90', '']);
    assert.deepEqual(await runs(deck), []);
    await deck.press(page, '#ask .choice[data-minutes="60"]');
    await reads(page, /^(59:5\d|1:00:00)$/);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-task 2060']);
    assert.equal(await text(page, '#what'), 'Reply to Maya about the workshop');
  }));

  it('two quick taps start and do not pause', at(async (deck, page) => {
    const middle = await deck.middle(page, '#start');
    await deck.tap(...middle);
    await deck.wait(150);
    await deck.tap(...middle);
    await deck.wait(1500);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-start 0']);
    await deck.tap(...middle);
    await until(async () => (await runs(deck)).length === 2, 'a later one is a tap on the time');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-start 0', 'dekko-stopwatch-pause']);
  }));

  it('counts from what the computer said', at(async (deck, page) => {
    await tell(deck, { name: 'Write the talk' }, 42 * MINUTE + 10e3);
    await reads(page, /^42:1\d$/);
    assert.equal(await text(page, '#what'), 'Write the talk');
    await tell(deck, { before: HOUR }, 42 * MINUTE + 10e3);
    await reads(page, /^1:42:1\d$/);
    await tell(deck, { before: 10 * HOUR }, 42 * MINUTE + 10e3);
    await reads(page, /^10:42:1\d$/);
    assert.deepEqual(await runs(deck), []);
  }));

  it('goes on evenly when the answer comes a moment later', at(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    const seen = [];
    for (let i = 0; i < 30; i++) {
      if (i === 8) await tell(deck, {}, 0);      // it began two seconds after the tap, says the computer
      seen.push(Number((await digits(page)).split(':')[1]));
      await deck.wait(100);
    }
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'never back');
  }));

  it('today counts on while it runs, and only from midnight', at(async (deck, page) => {
    await tell(deck, { days: [0, 0, 0, 0, 0, 60, 113] }, 42 * MINUTE);
    await until(async () => (await text(page, '#today')) === 'Today 2h 35m', 'with what runs');
  }));

  it('over midnight each day gets its part', at(async (deck, page) => {
    await tell(deck, { days: [0, 0, 0, 0, 0, 60, 0] }, 20 * MINUTE);
    await until(async () => (await text(page, '#today')) === 'Today 9m', 'the minutes since midnight');
    await tell(deck, { day: '2026-09-14', days: [0, 0, 0, 0, 0, 60, 100] }, 20 * MINUTE);      // the computer has not said yet that it is another day
    await deck.wait(300);
    assert.equal(await text(page, '#today'), 'Today 9m');
    await tell(deck, { state: 'idle', since: 0 });
    await until(async () => (await text(page, '#total')) === '0m', 'nothing on the new day');
    assert.equal(await text(page, '#sum'), '2h 40m');
  }, '2026-09-15T00:09:00'));

  it('stands still while it is paused, and goes on', at(async (deck, page) => {
    await tell(deck, { name: 'Write the talk' }, 42 * MINUTE + 10e3);
    await reads(page, /^42:1\d$/);
    await calm(deck);
    await deck.press(page, '#hold');
    await until(async () => (await text(page, '#hold')) === 'Go on', 'the other word');
    const stopped = await digits(page);
    await deck.wait(1600);
    assert.equal(await digits(page), stopped);
    assert.match(await text(page, '#what'), /Write the talk\s+Paused/);
    await deck.press(page, '#digits');
    await until(async () => (await digits(page)) !== stopped, 'it runs again');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-pause', 'dekko-stopwatch-resume']);
    assert.equal(await text(page, '#hold'), 'Pause');
  }));

  it('says why it stands when the computer is locked', at(async (deck, page) => {
    await tell(deck, { state: 'away', name: '', since: 0, before: 5 * MINUTE });
    await reads(page, /^5:00$/);
    assert.equal(await text(page, '#what'), 'Paused, the computer is locked');
    assert.equal(await text(page, '#hold'), 'Go on');
  }));

  it('finish, then undo', at(async (deck, page) => {
    await tell(deck, { name: 'Write the talk', days: [0, 0, 0, 0, 0, 0, 60] }, 42 * MINUTE + 10e3);
    await reads(page, /^42:1\d$/);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'what was kept');
    assert.match(await text(page, '#kept'), /42m[\s\S]*Write the talk[\s\S]*Undo/);
    assert.equal(await text(page, '#total'), '1h 42m');
    await calm(deck);
    assert.equal(await deck.state('mac.watch.state'), 'idle');
    await deck.press(page, '#undo');
    await reads(page, /^42:1\d$/, 'as if nobody had finished it');
    assert.equal(await text(page, '#what'), 'Write the talk');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-finish', 'dekko-stopwatch-undo']);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'the second end');
    await until(async () => !(await page.locator('#kept').isVisible()), 'Start is back by itself', 10000);
    assert.equal(await page.locator('#start').isVisible(), true);
  }));

  it('a tap beside Undo gives Start back and starts nothing', at(async (deck, page) => {
    await tell(deck, {}, 5 * MINUTE);
    await reads(page, /^5:0\d$/);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'what was kept');
    await calm(deck);
    await deck.press(page, '#kept .words');
    await until(() => page.locator('#start').isVisible(), 'Start');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-finish']);
  }));

  it('under a minute says that it is not kept', at(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0[1-9]$/);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'the end');
    assert.match(await text(page, '#kept'), /Under a minute[\s\S]*Not kept[\s\S]*Undo/);
    await calm(deck);
    await deck.press(page, '#undo');
    await reads(page, /^0:\d\d$/, 'and can be taken back too');
  }));

  it('does not promise a minute it will not keep', at(async (deck, page) => {
    await tell(deck, {}, 45e3);
    await reads(page, /^0:4\d$/);
    await deck.tab.evaluate(() => { window.demo.mac.run = () => {}; });      // what the page says before the computer does
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'the end');
    assert.match(await text(page, '#kept'), /Under a minute[\s\S]*Not kept/);
  }));

  it('says so when the computer does not answer', at(async (deck, page) => {
    await deck.tab.evaluate(() => { window.demo.mac.run = () => {}; });
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    await deck.wait(4000);
    assert.match(await digits(page), /^0:0[3-6]$/, 'it may take a moment');
    await until(() => page.locator('#popup.show').count(), 'it says so', 4000);
    assert.match(await text(page, '#popup .words'), /No answer/);
    await until(async () => (await digits(page)) === '' && await page.locator('#start').isVisible(), 'and shows what is so');
  }));

  it('an answer to something else changes nothing', at(async (deck, page) => {
    await deck.tab.evaluate(() => { const { mac } = window.demo; mac.run = () => mac.tellWatch(); });      // it says once more what was so before
    await deck.press(page, '#start');
    await reads(page, /^0:0[2-9]$/, 'still what the finger wanted');
  }));

  it('shows the last seven days', at(async (deck, page) => {
    assert.match(await text(page, '#week'), /^Today\s+2h 35m\s[\s\S]*\sLast 7 days\s+14h 10m$/);
    assert.deepEqual(await page.locator('#bars .day').allInnerTexts(), ['W', 'T', 'F', 'S', 'S', 'M', 'T']);
    const heights = await page.locator('#bars u').evaluateAll((bars) => bars.map((bar) => Math.round(bar.getBoundingClientRect().height)));
    assert.ok(heights[5] === Math.max(...heights) && heights[6] > heights[2] && heights[3] > 0, String(heights));
  }));

  it('five minutes on the first day are a short bar', at(async (deck, page) => {
    const heights = () => page.locator('#bars u').evaluateAll((bars) => bars.map((bar) => bar.getBoundingClientRect().height / bar.parentNode.parentNode.clientHeight));
    await tell(deck, { days: [0, 0, 0, 0, 0, 0, 5], names: [['', 5]], parts: [[], [], [], [], [], [], [[0, 5]]], goal: 0 });
    await until(async () => (await text(page, '#total')) === '5m', 'the new sum');
    const last = (await heights())[6];
    assert.ok(last > .03 && last < .15, String(last));
  }));

  it('says nothing about the week until the computer did', at(async (deck) => {
    await deck.tab.evaluate(() => {      // the page starts again, on a computer that has said nothing yet
      delete window.demo.mac.data.push['dekko-stopwatch'];
      const frame = document.querySelector('iframe[title="stopwatch"]');
      frame.srcdoc = frame.srcdoc;
    });
    const page = async () => deck.frame('stopwatch');
    await until(async () => (await (await page()).locator('#total').innerText({ timeout: 1000 }).catch(() => '')) === '–', 'no number');
    await deck.press(await page(), '#start');
    await reads(await page(), /^0:0\d$/);
  }));

  // PhoneBox turns to its first page after 90 seconds without a touch. Here it does after 7.
  const untouched = (test) => () => withDeck(browser, { page: 'stopwatch', time: NOON, idle: 7 }, async (deck) => test(deck, await deck.frame('stopwatch')));
  const goesHome = (deck, what) => until(async () => (await deck.shown()) === 'shortcuts', what, 10000);

  it('stays on the phone as long as a session is open', untouched(async (deck, page) => {
    await deck.press(page, '#start');
    await deck.wait(8500);
    assert.equal(await deck.shown(), 'stopwatch', 'while it runs');
    assert.equal(await page.locator('#popup.show').count(), 0, 'and the computer did answer');
    await deck.press(page, '#hold');
    await deck.wait(8500);
    assert.equal(await deck.shown(), 'stopwatch', 'while it stands');
    await deck.press(page, '#finish');
    await goesHome(deck, 'and after that it is a page like the others');
  }));

  it('holds no other page, and not what lies over it', untouched(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    await deck.drag([390, 60], [394, 290], { ms: 220 });
    await until(() => page.evaluate(() => [...document.querySelectorAll('iframe.layer')].some((layer) => layer.title === 'controls' && Math.abs(layer.getBoundingClientRect().top) < 1)), 'Controls');
    await goesHome(deck, 'from Controls');
    await deck.mac('go', 'tasks');
    await isOn(deck, 'tasks');
    await goesHome(deck, 'from Tasks');
  }));

  it('moves a little, to spare the screen', async () => {
    const places = [];
    for (const time of ['2026-09-15T12:02:30', '2026-09-15T12:04:30']) await withDeck(browser, { page: 'stopwatch', time }, async (deck) => {
      const page = await deck.frame('stopwatch');
      await tell(deck, {}, 5 * MINUTE);
      await reads(page, /^5:0\d$/);
      places.push(await page.evaluate(() => { const box = document.getElementById('digits').getBoundingClientRect(); return [box.left, box.top].map(Math.round).join(); }));
    });
    assert.notEqual(places[0], places[1]);
  });
});

describe('The stopwatch without tasks', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('stopwatch-names', { tasks: { enabled: false } }); browser = await openBrowser(); });
  after(() => browser.close());

  it('has the names', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    assert.deepEqual(await page.locator('#line .chip').allInnerTexts(), ['Writing', 'Study', 'Client work']);
    await deck.press(page, '#line .chip[data-for="name:3"]');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Client work');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-named 3000']);
  }));

  it('and nothing about tasks in the settings', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    await deck.press(page, '#begin .dots');
    await until(() => page.locator('#set.show').count(), 'the settings');
    assert.deepEqual((await page.locator('#set .set:not([hidden]) b:first-child').allInnerTexts()), ['Daily goal', 'Sound when time is up']);
  }));
});

describe('The stopwatch without tasks and names', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('stopwatch-only', { tasks: { enabled: false }, stopwatch: { names: [] } }); browser = await openBrowser(); });
  after(() => browser.close());

  it('has only Start, and asks nothing', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    assert.equal(await page.locator('#line').isVisible(), false);
    const [start, week] = await page.evaluate(() => ['start', 'week'].map((id) => document.getElementById(id).getBoundingClientRect().bottom));
    assert.ok(Math.abs(start - week) < 1, 'down to the edge of the card beside it');
    await deck.press(page, '#start');
    await reads(page, /^0:0[1-9]$/);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-start 0']);
    assert.equal(await text(page, '#what'), 'Running');
    await tell(deck, {}, 5 * MINUTE);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#undo').isVisible(), 'the end can be taken back here too');
    assert.doesNotMatch(await text(page, '#kept'), /What was it for/);
    await calm(deck);
    await deck.press(page, '#undo');
    await reads(page, /^5:\d\d$/);
  }));

  it('has the tiles down to the same edge', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    await deck.press(page, '#kinds [data-kind="timer"]');
    await until(() => page.locator('#tiles').isVisible(), 'the tiles');
    const [tiles, week] = await page.evaluate(() => ['tiles', 'week'].map((id) => document.getElementById(id).getBoundingClientRect().bottom));
    assert.ok(Math.abs(tiles - week) < 1);
  }));
});

describe('More and fewer lengths than five', { concurrency: 2 }, () => {
  let browser;
  before(async () => { browser = await openBrowser(); });
  after(() => browser.close());
  for (const lengths of [[25], [15, 50], [5, 15, 25, 45], [5, 10, 15, 25, 45, 600]]) it(lengths.length + ' of them fill the space', async () => {
    await buildDemo('lengths-' + lengths.length, { stopwatch: { lengths } });
    await withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
      const page = await deck.frame('stopwatch');
      await deck.mac('changeWatch', 'length', lengths[0]);
      await until(() => page.locator('#tiles').isVisible(), 'the tiles');
      const [all, ...tiles] = await page.evaluate(() => [document.getElementById('tiles'), ...document.querySelectorAll('.tile')].map((node) => { const { left, top, right, bottom, width, height } = node.getBoundingClientRect(); return { left, top, right, bottom, width, height }; }));
      assert.equal(tiles.length, lengths.length + 1);
      assert.ok(tiles.every((tile) => tile.width > 70 && tile.height > 60 && tile.right <= all.right + 1 && tile.bottom <= all.bottom + 1), JSON.stringify(tiles));
      const last = tiles[tiles.length - 1];
      assert.ok(Math.abs(last.right - all.right) < 1 && Math.abs(last.bottom - all.bottom) < 1, 'no hole at the end');
    });
  });
});

describe('The timer', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('timer'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (test, options = {}) => () => withDeck(browser, { page: 'stopwatch', time: NOON, ...options }, async (deck) => test(deck, await deck.frame('stopwatch')));
  const kind = async (deck, page) => { await deck.press(page, '#kinds [data-kind="timer"]'); await until(() => page.locator('#tiles').isVisible(), 'the tiles'); await calm(deck); };
  const start = async (deck, page) => { await kind(deck, page); await deck.press(page, '.tile[data-minutes="25"]'); await reads(page, /^24:5\d$/); };
  const green = (page) => page.locator('.tile.last').innerText();
  /** So long after its start, as the computer says it. */
  const later = (deck, ms, more) => deck.tab.evaluate(([gone, change]) => { const { mac } = window.demo; Object.assign(mac.watch, { since: Date.now() - gone }, change); mac.tellWatch(); }, [ms, more]);

  it('is one tap away from the stopwatch, and the computer remembers the choice', at(async (deck, page) => {
    assert.equal(await page.locator('#tiles').isVisible(), false);
    await kind(deck, page);
    assert.deepEqual((await page.locator('.tile').allInnerTexts()).map((words) => words.replace(/\s+/g, ' ').trim()), ['15 min', '25 min', '45 min', '60 min', '90 min', 'Custom']);
    assert.match(await green(page), /^25/);
    assert.equal(await page.locator('#start').isVisible(), false);
    await deck.press(page, '#kinds [data-kind="stopwatch"]');
    await until(() => page.locator('#start').isVisible(), 'and back');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-length 25', 'dekko-stopwatch-length 0']);
    await until(async () => (await deck.state('mac.watch.choice')) === 0, 'the computer knows that');
    await deck.mac('changeWatch', 'length', 60);
    await until(async () => (await page.locator('#tiles').isVisible()) && /^60/.test(await green(page)), 'what the computer says counts');
  }));

  it('one tap on a tile starts it, and it is the green one from then on', at(async (deck, page) => {
    await kind(deck, page);
    await deck.press(page, '.tile[data-minutes="45"]');
    await reads(page, /^44:5\d$/);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-length 25', 'dekko-stopwatch-timer 45']);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'the end');
    await calm(deck);
    await deck.press(page, '#kept b');
    await until(async () => (await page.locator('#tiles').isVisible()) && /^45/.test(await green(page)), 'green');
  }));

  it('any other time: a ruler to drag, and it stays as the last tile', at(async (deck, page) => {
    await kind(deck, page);
    await deck.press(page, '#custom');
    await until(() => page.locator('#pick').isVisible(), 'the ruler');
    assert.equal(await page.locator('#tiles').isVisible(), false);
    await until(async () => (await text(page, '#many')) === '25', 'it begins at the last one');
    const [x, y] = await deck.middle(page, '#ruler');
    await deck.drag([x, y], [x - 60, y], { ms: 700, hold: 60 });
    await until(async () => { const now = await text(page, '#many'); await deck.wait(150); return Number(now) > 28 && now === await text(page, '#many'); }, 'more');
    assert.equal(await deck.shown(), 'stopwatch', 'and no other page');
    const many = Number(await text(page, '#many'));
    await deck.press(page, '#go');
    await until(async () => (await runs(deck)).pop() === 'dekko-stopwatch-timer ' + many, 'it starts');
    await reads(page, new RegExp('^' + (many - 1) + ':5\\d$'));
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'the end');
    await calm(deck);
    await deck.press(page, '#kept b');
    await until(async () => (await page.locator('#custom').innerText().catch(() => '')).startsWith(String(many)), 'on the last tile');
    await calm(deck);
    await deck.press(page, '#custom', 650);
    await until(async () => (await page.locator('#pick').isVisible()) && (await text(page, '#many')) === String(many), 'a hold changes it');
    await deck.press(page, '#cancel');
    await until(() => page.locator('#tiles').isVisible(), 'and Cancel leaves it');
    await deck.press(page, '#custom');
    await until(async () => (await runs(deck)).filter((id) => id === 'dekko-stopwatch-timer ' + many).length === 2, 'a tap starts it');
  }));

  it('a hold on any tile opens the ruler there', at(async (deck, page) => {
    await kind(deck, page);
    await deck.press(page, '.tile[data-minutes="90"]', 650);
    await until(async () => (await page.locator('#pick').isVisible()) && (await text(page, '#many')) === '90', 'the ruler');
    await deck.press(page, '#kinds [data-kind="stopwatch"]');
    await until(async () => (await page.locator('#start').isVisible()) && !(await page.locator('#pick').isVisible()), 'and it goes with the timer');
  }));

  it('each name has the time it had last, others the green one', at(async (deck, page) => {
    await tell(deck, { choice: 25, timed: 25, times: [['Writing', 45], ['Study', 0]] });
    await until(async () => (await page.locator('#line .chip').first().innerText()).replace(/\s+/g, ' ') === 'Writing 45', 'its own');
    assert.match(await page.locator('#line .chip[data-for="name:2"]').innerText(), /^Study\s*25$/);
    await calm(deck);
    await deck.press(page, '#line .chip[data-for="name:1"]');
    await reads(page, /^44:5\d$/);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-named 1045'], 'the phone sends what it shows');
  }));

  it('counts down, says when it ends, and a line fills', at(async (deck, page) => {
    await start(deck, page);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-length 25', 'dekko-stopwatch-timer 25']);
    await until(async () => (await deck.state('mac.watch.state')) === 'running', 'the computer knows');
    await later(deck, 10 * MINUTE + 500);
    await reads(page, /^14:59$/);
    assert.match(await text(page, '#ends'), /^ends 12:2[34]\sPM$/i);
    const part = await page.locator('#way i').evaluate((node) => node.getBoundingClientRect().width / node.parentNode.getBoundingClientRect().width);
    assert.ok(Math.abs(part - .4) < .01, 'the line: ' + part);
    await calm(deck);
    await deck.press(page, '#more');
    await reads(page, /^19:5\d$/, 'five minutes more');
    await deck.press(page, '#more');
    await reads(page, /^24:5\d$/, 'and again, without a wait');
    await until(async () => (await runs(deck)).filter((id) => id === 'dekko-stopwatch-more').length === 2, 'both taps');
  }));

  it('at zero the page is green and asks what comes now', at(async (deck, page) => {
    await start(deck, page);
    await until(async () => (await deck.state('mac.watch.state')) === 'running', 'the computer knows');
    await later(deck, 25 * MINUTE - 1500);
    await until(() => page.locator('#watch.over').count(), 'zero');
    assert.equal(await text(page, '#over h1'), '25 minutes');
    assert.equal(await text(page, '#over h1 + p'), 'kept. What was it for?');
    await calm(deck);
    await deck.press(page, '#over .chip[data-for="name:1"]');
    await until(async () => /^kept\. Today is 3h now\.$/.test(await text(page, '#over h1 + p')), 'said');
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-for-name 1');
    assert.equal(await text(page, '#over > p'), 'Writing');
    assert.deepEqual((await page.locator('#over .button').filter({ visible: true }).allInnerTexts()).map((words) => words.trim()), ['Go on', 'Break 5 min', '25 again', 'Done']);
    await calm(deck);
    await deck.press(page, '#again');
    await reads(page, /^24:5\d$/);
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-again');
  }));

  it('going on counts up from there', at(async (deck, page) => {
    await start(deck, page);
    await later(deck, 25 * MINUTE + 100);
    await until(() => page.locator('#watch.over').count(), 'zero');
    await calm(deck);
    await deck.press(page, '#onward');
    await reads(page, /^25:0\d$/);
    assert.equal(await page.locator('#way').isVisible(), false, 'a stopwatch has no end');
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-resume');
  }));

  it('a break counts down and is ended by any start', at(async (deck, page) => {
    await start(deck, page);
    await later(deck, 25 * MINUTE + 100);
    await until(() => page.locator('#watch.over').count(), 'zero');
    await calm(deck);
    await deck.press(page, '#break');
    await until(async () => /^4:5\d$/.test(await text(page, '#rest b')), 'the break');
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-break');
    await calm(deck);
    await deck.press(page, '.tile[data-minutes="25"]');
    await reads(page, /^24:5\d$/);
    assert.equal(await page.locator('#rest').isVisible(), false);
  }));

  it('a task can be ticked off at zero, with six seconds to take it back', at(async (deck, page) => {
    const over = async () => { await later(deck, 25 * MINUTE + 100, { name: 'Reply to Maya about the workshop', task: 2 }); await until(() => page.locator('#watch.over').count(), 'zero'); await calm(deck); };
    await start(deck, page);
    await over();
    assert.equal(await text(page, '#tick'), 'Tick the task off');
    await deck.press(page, '#tick');
    await until(async () => (await text(page, '#tick')) === 'Undo', 'it waits');
    await deck.press(page, '#tick');
    await until(async () => (await text(page, '#tick')) === 'Tick the task off', 'taken back');
    await deck.wait(6500);
    assert.ok(!(await runs(deck)).some((id) => id.startsWith('dekko-task-')), 'nothing was sent');
    await deck.press(page, '#tick');
    await until(async () => (await runs(deck)).includes('dekko-task-done 2'), 'after six seconds it is', 8000);
    await until(async () => (await text(page, '#tick')) === 'Ticked off', 'and it says so');
    assert.equal(await page.locator('#watch.over').count(), 1, 'the four answers are still there');
  }));

  it('a tick is not lost when the timer is answered in between, or the page is left', at(async (deck, page) => {
    await start(deck, page);
    await later(deck, 25 * MINUTE + 100, { name: 'Reply to Maya about the workshop', task: 2 });
    await until(() => page.locator('#watch.over').count(), 'zero');
    await calm(deck);
    await deck.press(page, '#tick');
    await deck.wait(200);
    await deck.press(page, '#done');
    await until(() => page.locator('#kept').isVisible(), 'done');
    await deck.mac('go', 'tasks');
    await until(async () => (await runs(deck)).includes('dekko-task-done 2'), 'sent at once', 2500);
  }));

  it('there is nothing to tick for a name, nor for a task that is gone', at(async (deck, page) => {
    await start(deck, page);
    await later(deck, 25 * MINUTE + 100, { name: 'Writing', task: 0 });
    await until(() => page.locator('#watch.over').count(), 'zero');
    assert.equal(await page.locator('#tick').isVisible(), false);
    await later(deck, 25 * MINUTE + 100, { name: 'Long gone', task: 777 });
    await until(async () => (await text(page, '#over > p')) === 'Long gone', 'another');
    assert.equal(await page.locator('#tick').isVisible(), false);
  }));

  it('draws each day in the colours of what it went to, and the goal', at(async (deck, page) => {
    const parts = await page.locator('#bars .day').evaluateAll((days) => days.map((day) => [...day.querySelectorAll('u i')].map((part) => getComputedStyle(part).backgroundColor)));
    assert.deepEqual(parts.map((day) => day.length), [3, 2, 2, 0, 1, 3, 4]);
    assert.equal(parts[0][0], parts[1][0], 'the same name has the same colour');
    assert.equal(new Set(parts[6]).size, 4);
    assert.equal(await text(page, '#ring b'), '65%');
    const line = await page.locator('#bars .goal').evaluate((node) => node.getBoundingClientRect().top), bars = await page.locator('#bars .day u').evaluateAll((all) => all.map((bar) => bar.getBoundingClientRect().top));
    assert.deepEqual(bars.map((top) => top < line), [false, false, false, false, false, true, false], 'only Monday was more than four hours');
    await tell(deck, { goal: 0 });
    await until(async () => !(await page.locator('#ring').isVisible()) && !(await page.locator('#bars .goal').isVisible()), 'without a goal there is none');
  }));
});

describe('Where the time went', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('weeks'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (test, options = {}) => () => withDeck(browser, { page: 'stopwatch', time: NOON, ...options }, async (deck) => test(deck, await deck.frame('stopwatch')));
  const seven = async (deck, page) => { await deck.press(page, '#week'); await until(() => page.locator('#seven').isVisible(), 'your week'); await deck.wait(350); };
  const twelve = async (deck, page) => { await seven(deck, page); await deck.press(page, '#views [data-view="2"]'); await until(() => page.locator('#twelve').isVisible(), 'twelve weeks'); await deck.wait(350); };
  const words = async (page, selector) => (await page.locator(selector).allInnerTexts()).map((one) => one.replace(/\s+/g, ' ').trim());
  const colour = (page, selector) => page.locator(selector).evaluateAll((all) => all.map((node) => getComputedStyle(node).backgroundColor));

  it('a tap on the card opens your week, with more or less than the one before, and where it went', at(async (deck, page) => {
    await seven(deck, page);
    assert.equal(await text(page, '#large h1'), '14h 10m');
    assert.equal(await text(page, '#change'), '+2h 20m');
    assert.equal(await page.locator('#one').isVisible(), false, 'no day is chosen');
    assert.deepEqual(await words(page, '#names .name'), ['Client work 5h 10m', 'Write the wall text 4h 25m', 'Writing 2h 20m', 'Without a name 1h 30m', 'Study 45m']);
    const dots = await colour(page, '#names .name i'), bars = await colour(page, '#large .day:nth-child(6) u i');
    assert.deepEqual([dots[0], dots[1], dots[3]], bars, 'a name has the colour it has in the bars');
    assert.equal(await page.locator('#before').isVisible(), false);
    assert.deepEqual(await runs(deck), []);
    await tell(deck, { names: [['Client work', 310], ['Writing', 140]] });
    await until(async () => (await words(page, '#names .name')).pop() === 'Everything else 6h 40m', 'all of it, also what got no line of its own');
    await tell(deck, { last: 900 });
    await until(async () => (await text(page, '#change')) === '−50m', 'less than before');
    await tell(deck, { last: 0 });
    await until(async () => !(await page.locator('#change').isVisible()), 'nothing to compare it with');
  }));

  it('a tap on a bar shows that day from morning to night, and another one the week again', at(async (deck, page) => {
    await seven(deck, page);
    await deck.press(page, '#large .day:nth-child(6)');
    await until(() => page.locator('#one').isVisible(), 'the day');
    assert.deepEqual(await words(page, '#one p > *'), ['Monday', '4h 20m']);
    assert.deepEqual(await words(page, '#names .name'), ['Client work 2h', 'Write the wall text 1h 40m', 'Without a name 40m']);
    assert.deepEqual(await words(page, '#hours span'), ['7 AM', '11 AM', '3 PM', '7 PM', '11 PM']);
    const line = await page.locator('#line').evaluate((node) => { const all = node.getBoundingClientRect(); return [...node.children].map((part) => { const box = part.getBoundingClientRect(); return [box.left - all.left, box.width].map((px) => Math.round(px / all.width * 960)); }); });
    for (const [i, [from, long]] of [[100, 120], [240, 40], [370, 60], [510, 40]].entries()) assert.ok(Math.abs(line[i][0] - from) < 6 && Math.abs(line[i][1] - long) < 6, 'minutes after seven: ' + JSON.stringify(line));
    const [first, second, third] = await colour(page, '#line i');
    assert.ok(first !== second && second === third);
    assert.deepEqual(await page.locator('#large .day').evaluateAll((days) => days.map((day) => day.classList.contains('on'))), [false, false, false, false, false, true, false]);
    await deck.press(page, '#large .day:nth-child(7)');
    await until(async () => (await words(page, '#one p > *')).join() === 'Today,2h 35m', 'today');
    await deck.press(page, '#large .day:nth-child(4)');
    await until(async () => (await words(page, '#one p > *')).join() === 'Saturday,0m', 'a day with nothing');
    assert.equal(await text(page, '#names'), 'Nothing on this day');
    await deck.press(page, '#large .day:nth-child(4)');
    await until(async () => !(await page.locator('#one').isVisible()), 'the week again');
    assert.equal(await page.locator('#names .name').count(), 5);
  }));

  it('the line gets longer for a night', at(async (deck, page) => {
    const night = (from, to) => tell(deck, { days: [0, 0, 0, 0, 0, 0, to - from], names: [['', to - from]], parts: [[], [], [], [], [], [], [[0, to - from]]], sessions: [[], [], [], [], [], [], [[from, to, 0]]] });
    const inside = () => page.evaluate(() => { const [all, part] = [document.getElementById('line'), document.querySelector('#line i')].map((node) => node.getBoundingClientRect()); return part.left >= all.left - 1 && part.right <= all.right + 1; });
    await seven(deck, page);
    await deck.press(page, '#large .day:nth-child(7)');
    for (const [from, to, hours] of [[23 * 60 + 10, 24 * 60, ['4 AM', '9 AM', '2 PM', '7 PM', '12 AM']], [5 * 60, 6 * 60, ['3 AM', '8 AM', '1 PM', '6 PM', '11 PM']], [10, 90, ['12 AM', '6 AM', '12 PM', '6 PM', '12 AM']]]) {
      await night(from, to);
      await until(async () => (await words(page, '#hours span')).join() === hours.join(), 'from ' + hours[0]);
      assert.ok(await inside());
    }
  }));

  it('a switch at the top goes on to twelve weeks and three facts, and an arrow leads back', at(async (deck, page) => {
    await twelve(deck, page);
    assert.equal(await page.locator('#grid i').count(), 79, 'eleven weeks, Monday and Tuesday');
    const places = await page.locator('#grid i').evaluateAll((cells) => [cells[0], cells[6], cells[7], cells[78]].map((cell) => { const { left, top } = cell.getBoundingClientRect(), all = cell.parentNode.getBoundingClientRect(); return [Math.floor((left - all.left + 2) / all.width * 12), Math.floor((top - all.top + 2) / all.height * 7)]; }));
    assert.deepEqual(places, [[0, 0], [0, 6], [1, 0], [11, 1]], 'a column for each week, from Monday');
    assert.deepEqual(await words(page, '#months span'), ['July', 'August', 'September']);
    assert.deepEqual(await words(page, '#facts .card'), ['9 days longest run at your 4 hours', '2h 10m longest without a break', '9 AM to 12 PM when you get most done']);
    const weeks = await deck.state('mac.watch.weeks');
    assert.equal(await text(page, '#all'), Math.round(weeks.slice(-79).reduce((sum, day) => sum + day) / 60) + 'h');
    const shades = await page.locator('#grid i').evaluateAll((cells) => cells.map((cell) => Number(cell.dataset.level)));
    assert.deepEqual(shades.map((level) => level === 0), weeks.slice(-79).map((day) => day === 0), 'grey is a day with nothing');
    assert.deepEqual(shades.map((level) => level === 5), weeks.slice(-79).map((day) => day >= 240), 'and the strongest one with the goal');
    assert.deepEqual(await words(page, '#views .on'), ['12 weeks']);
    await deck.press(page, '#facts .card');
    await deck.wait(400);
    assert.equal(await page.locator('#twelve').isVisible(), true, 'a card is no button');
    await deck.press(page, '#back');
    await until(() => page.locator('#before').isVisible(), 'the page as it was');
    assert.deepEqual(await runs(deck), []);
  }));

  it('one can see that there is more, and that it can be opened', at(async (deck, page) => {
    assert.equal(await page.locator('#foot svg').isVisible(), true, 'an arrow behind the seven days');
    await seven(deck, page);
    assert.deepEqual(await words(page, '#views div'), ['Week', '12 weeks', 'Year']);
    assert.deepEqual(await words(page, '#views .on'), ['Week']);
  }));

  it('the year: 53 weeks, their hours and what they say', at(async (deck, page) => {
    await seven(deck, page);
    await deck.press(page, '#views [data-view="3"]');
    await until(() => page.locator('#year').isVisible(), 'the year');
    const year = await deck.state('mac.watch.year');
    assert.equal(year.length, 371);
    assert.equal(await page.locator('#year .cells i').count(), 366, 'fifty-two weeks, Monday and Tuesday');
    assert.equal(await text(page, '#year h1'), Math.round(year.slice(-366).reduce((sum, day) => sum + day) / 60) + 'h');
    const months = await words(page, '#year .months span');
    assert.deepEqual([months[0], months[months.length - 1], months.length], ['Oct', 'Sep', 12]);
    assert.equal(await page.locator('#year .fact').count(), 3);
    await deck.wait(300);
    assert.ok(await page.evaluate(() => { const card = document.querySelector('#year .card').getBoundingClientRect(); return [...document.querySelectorAll('#year *')].every((node) => { const box = node.getBoundingClientRect(); return box.right <= card.right + 1 && box.bottom <= card.bottom + 1; }); }), 'all of it is in the card');
  }));

  it('a finger to the side goes through them, and turns the page only at their end', at(async (deck, page) => {
    const swipe = async (way) => { await deck.drag([390 - way * 90, 180], [390 + way * 90, 184], { ms: 120 }); await deck.wait(600); };
    await seven(deck, page);
    await swipe(-1);
    assert.equal(await page.locator('#twelve').isVisible(), true, 'further');
    await swipe(-1);
    assert.equal(await page.locator('#year').isVisible(), true, 'and further');
    await swipe(1);
    await swipe(1);
    assert.equal(await page.locator('#seven').isVisible(), true, 'back');
    await swipe(1);
    assert.equal(await page.locator('#before').isVisible(), true, 'and out');
    assert.equal(await deck.shown(), 'stopwatch');
    await twelve(deck, page);
    await swipe(-1);
    await swipe(-1);
    await isOn(deck, 'tasks');
    await deck.mac('go', 'stopwatch');
    await until(() => page.locator('#before').isVisible(), 'whoever comes back sees Start');
  }));

  it('says nothing about habits before there are two weeks to say it from', at(async (deck, page) => {
    await tell(deck, { facts: null, weeks: Array.from({ length: 84 }, (_, i) => (i > 78 ? 60 : 0)) });
    await twelve(deck, page);
    assert.deepEqual(await words(page, '#facts .card'), ['5 of 14 days then there are three facts about you here']);
    await tell(deck, { goal: 0, facts: { streak: 1, longest: 30, hours: [22, 24] } });
    await until(async () => (await words(page, '#facts .card')).join('|') === '1 day longest run, one after the other|30m longest without a break|10 PM to 12 AM when you get most done', 'without a goal every day counts');
    await tell(deck, { goal: 90, facts: { streak: 0, longest: 30, hours: [13, 16] } });
    await until(async () => (await words(page, '#facts .card')).join('|') === '30m longest without a break|1 to 4 PM when you get most done', 'no run is no fact');
    await tell(deck, { goal: 90, facts: { streak: 2, longest: 30, hours: [13, 16] } });
    await until(async () => (await words(page, '#facts .card'))[0] === '2 days longest run at your 1h 30m', 'a goal with a half');
  }));

  it('makes room when something starts, and is gone after it', at(async (deck, page) => {
    await seven(deck, page);
    await tell(deck, { name: 'Write the talk' }, 5 * MINUTE);      // with a key on the computer
    await reads(page, /^5:0\d$/);
    await until(async () => !(await page.locator('#seven').isVisible()), 'only the time');
    await tell(deck, { state: 'idle', since: 0 });
    await until(() => page.locator('#before').isVisible(), 'Start');
    assert.equal(await page.locator('#seven').isVisible(), false);
  }));

  it('gets along with a computer that knows only the seven days', at(async (deck, page) => {
    await tell(deck, { parts: undefined, sessions: undefined, weeks: undefined, year: undefined, last: undefined, facts: undefined, goal: undefined, times: undefined, custom: undefined });
    await seven(deck, page);
    assert.equal(await page.locator('#change').isVisible(), false);
    assert.equal(await page.locator('#views').isVisible(), false, 'nothing to choose between');
    await deck.press(page, '#back');
    await until(() => page.locator('#before').isVisible(), 'back');
  }));

  it('the settings behind the three dots, also from here', at(async (deck, page) => {
    const goal = () => text(page, '#goal'), is = (name) => page.locator('#set [data-set="' + name + '"]').evaluate((node) => node.classList.contains('on'));
    await seven(deck, page);
    await deck.press(page, '#stats .dots');
    await until(() => page.locator('#set.show').count(), 'the settings');
    assert.deepEqual(await page.locator('#set .set b:first-child').allInnerTexts(), ['Daily goal', 'Sound when time is up', 'Tasks of today', 'Tasks of the inbox, too']);
    assert.deepEqual([await goal(), await is('sound'), await is('tasks'), await is('inbox')], ['4 hours', true, true, false]);
    for (let i = 0; i < 3; i++) { await deck.press(page, '#less'); await deck.wait(120); }
    assert.equal(await goal(), '1 hour', 'as quickly as one taps');
    await until(async () => (await deck.state('mac.watch.goal')) === 60, 'the computer has the last one');
    await deck.wait(1800);
    assert.equal(await goal(), '1 hour', 'and nothing jumps back');
    await deck.press(page, '#less');
    await until(async () => (await goal()) === 'None', 'none');
    await deck.press(page, '#less');
    await deck.wait(300);
    assert.equal(await goal(), 'None');
    for (const name of ['sound', 'inbox']) await deck.press(page, '#set [data-set="' + name + '"]');
    await until(async () => (await deck.state('mac.watch.sound')) === false && (await deck.state('mac.watch.inbox')) === true, 'both switches');
    assert.deepEqual([await is('sound'), await is('inbox')], [false, true]);
    await deck.tap(20, 340);
    await until(async () => !(await page.locator('#set.show').count()), 'a tap beside it closes it');
    assert.equal(await page.locator('#seven').isVisible(), true);
    const sent = await runs(deck);
    assert.deepEqual([...new Set(sent.map((one) => one.split(' ')[0]))], ['dekko-stopwatch-goal', 'dekko-stopwatch-sound', 'dekko-stopwatch-inbox']);
  }));
});

describe('The time of the stopwatch on the other pages', { concurrency: 3 }, () => {
  let browser;
  const tile = [{ name: 'Save', keys: 'cmd+s', glyph: 'save' }];
  before(async () => { await buildDemo('ticker', { music: { island: false }, shortcuts: { more: ['One', 'Two', 'Three', 'Four'].map((name) => ({ name, grid: tile })) } }); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (name, test) => () => withDeck(browser, { page: name, time: NOON }, async (deck) => test(deck, await deck.frame(name)));
  const ticker = (page) => page.evaluate(() => { const node = document.getElementById('ticker'); return !node ? 'none' : node.classList.contains('show') ? node.innerText : ''; });
  const says = (page, words, what = words) => until(async () => (await ticker(page)) === words, what || 'nothing');
  const trail = (deck, value) => until(async () => (await deck.tab.evaluate(() => (window.demo.mac.data.push['dekko-page'] || {}).data)) === value, 'the computer knows: ' + value);

  for (const name of ['shortcuts', 'tasks', 'music', 'agents', 'more-one']) it('is on ' + name + ', and a tap opens the stopwatch', at(name, async (deck, page) => {
    assert.equal(await ticker(page), '');
    await tell(deck, { name: 'Write the talk' }, 42 * MINUTE + 50e3);
    await says(page, '42m', 'the minutes, as its own page has them');
    await deck.wait(500);
    await deck.press(page, '#ticker');
    await isOn(deck, 'stopwatch');
    assert.equal(await ticker(await deck.frame('stopwatch')), 'none', 'there it would be one too many');
    assert.deepEqual(await runs(deck), []);
  }));

  for (const name of ['controls', 'standby']) it('is on ' + name + ' too', at('music', async (deck, page) => {
    await trail(deck, 8);
    await tell(deck, {}, 42 * MINUTE);
    await deck.mac('go', name);
    await until(() => page.evaluate((title) => [...document.querySelectorAll('iframe.layer')].some((layer) => layer.title === title && Math.abs(layer.getBoundingClientRect().top) < 1), name), name);
    await deck.wait(400);
    await deck.press(page, '#ticker');
    await isOn(deck, 'stopwatch');
    await until(() => page.evaluate(() => !document.querySelector('.layer[style*="visible"]')), 'and the page under it is tidy again');
  }));

  it('the page it leads to is ready, and does not show Start once more on the way in', at('shortcuts', async (deck, page) => {
    const watch = await deck.frame('stopwatch');
    await tell(deck, {}, 42 * MINUTE);
    await says(page, '42m');
    await deck.wait(500);
    await watch.evaluate(() => {
      window.most = -1;
      requestAnimationFrame(function look() { window.most = Math.max(window.most, Number(getComputedStyle(document.getElementById('before')).opacity)); requestAnimationFrame(look); });
    });
    await deck.press(page, '#ticker');
    await isOn(deck, 'stopwatch');
    await deck.wait(700);
    assert.equal(await watch.evaluate(() => window.most), 0);
    await deck.press(watch, '#finish');
    await until(() => watch.evaluate(() => window.most === 1), 'and with a tap it comes softly');
  }));

  it('does not hold up a finger that swipes down from it', at('shortcuts', async (deck, page) => {
    await tell(deck, {}, 42 * MINUTE);
    await says(page, '42m');
    await deck.wait(500);
    const [x, y] = await deck.middle(page, '#ticker');
    await deck.drag([x, y], [x + 4, y + 190], { ms: 220 });
    await until(() => page.evaluate(() => [...document.querySelectorAll('iframe.layer')].some((layer) => layer.title === 'controls' && Math.abs(layer.getBoundingClientRect().top) < 1)), 'Controls');
    assert.equal(await deck.shown(), 'shortcuts');
  }));

  it('is grey while it stands, and gone when it is over', at('shortcuts', async (deck, page) => {
    const look = () => page.evaluate(() => { const node = document.getElementById('ticker'), drawing = node.querySelector('svg'); return [node.classList.contains('stands'), getComputedStyle(drawing).color === getComputedStyle(node).color]; });
    await tell(deck, {}, 42 * MINUTE);
    await says(page, '42m');
    assert.deepEqual(await look(), [false, false], 'a green clock');
    for (const state of ['paused', 'away']) {
      await tell(deck, { state, since: 0, before: 75 * MINUTE });
      await says(page, '1h 15m');
      assert.deepEqual(await look(), [true, true], state);
    }
    await tell(deck, { state: 'idle', since: 0, before: 0 });
    await says(page, '');
  }));

  it('changes once a minute, and on the page one sees', at('shortcuts', async (deck, page) => {
    const hidden = await deck.frame('agents');
    await tell(deck, {}, 42 * MINUTE + 5e3);
    await says(page, '42m');
    await deck.wait(600);
    assert.equal(await page.evaluate(() => new Promise((done) => {
      let changes = 0;
      new MutationObserver((list) => { changes += list.length; }).observe(document.getElementById('ticker'), { childList: true, subtree: true, characterData: true, attributes: true });
      setTimeout(() => done(changes), 2500);
    })), 0);
    await tell(deck, {}, 42 * MINUTE + 57e3);
    await says(hidden, '42m');
    await says(page, '43m', 'the next minute');
    await deck.wait(500);
    assert.equal(await ticker(hidden), '42m', 'no clock runs where nobody looks');
    await deck.mac('go', 'agents');
    await says(hidden, '43m', 'until somebody does');
  }));

  /** A timer of 25 minutes that has run for so long. */
  const timer = (deck, ago, more) => tell(deck, { length: 25 * MINUTE, asked: 25, before: 0, rest: null, ...more }, ago);
  const island = (page) => page.evaluate(() => { const node = document.getElementById('island'); return { open: node.classList.contains('open-ticker'), colour: getComputedStyle(node).backgroundColor, width: node.getBoundingClientRect().width }; });
  const GREEN = 'rgb(48, 209, 88)', BLACK = 'rgb(0, 0, 0)';
  const turns = (page, colour) => until(async () => (await island(page)).colour === colour, 'the colour ' + colour);

  it('a timer says what is left, and a slice of a circle how much that is', at('shortcuts', async (deck, page) => {
    const slice = () => page.locator('#ticker .slice').evaluate((node) => Number(getComputedStyle(node).getPropertyValue('--left')));
    await timer(deck, 5 * MINUTE + 1e3);
    await says(page, '20m', 'the minute it is in counts');
    assert.equal(await slice(), .8);
    await timer(deck, 5 * MINUTE - 2e3);
    await says(page, '21m');
    await says(page, '20m', 'the next minute, by itself');
    assert.equal((await island(page)).colour, BLACK);
    await tell(deck, { state: 'paused', since: 0, before: 10 * MINUTE });
    await says(page, '15m', 'what is left while it stands');
    assert.equal(await page.evaluate(() => document.getElementById('ticker').classList.contains('stands')), true);
    await tell(deck, { length: 90 * MINUTE, before: 0 }, 10e3);
    await says(page, '1h 30m');
  }));

  it('at zero it opens in green on the page one sees, and stays green until somebody answers', at('shortcuts', async (deck, page) => {
    await timer(deck, 25 * MINUTE - 1500, { name: 'Write the talk' });
    await says(page, '1m');
    await until(async () => (await island(page)).open, 'it opens by itself');
    assert.match(await ticker(page), /^Time is up\s+Write the talk · 25 minutes$/);
    await turns(page, GREEN);
    const next = await deck.frame('music');
    await deck.mac('go', 'music');
    await until(async () => (await island(next)).open, 'on the next page too');
    await timer(deck, 25 * MINUTE + 28500, { name: 'Write the talk' });
    await until(async () => (await island(next)).open, 'for half a minute');
    await until(async () => !(await island(next)).open, 'then it is small');
    assert.equal(await ticker(next), '25m');
    await turns(next, GREEN);
    await deck.wait(500);
    await deck.press(next, '#ticker');
    await isOn(deck, 'stopwatch');
    const watch = await deck.frame('stopwatch');
    assert.equal(await watch.locator('#over').isVisible(), true, 'with the four answers');
    await calm(deck);
    await deck.press(watch, '#onward');
    await calm(deck);
    await deck.mac('go', 'shortcuts');
    await isOn(deck, 'shortcuts');
    await turns(page, BLACK);
    assert.equal(await ticker(page), '25m', 'it counts up now');
  }));

  it('says nothing large about a timer that ended long ago', at('shortcuts', async (deck, page) => {
    await tell(deck, { state: 'over', since: 0, before: 25 * MINUTE, length: 25 * MINUTE, asked: 25 });
    await says(page, '25m');
    assert.equal((await island(page)).open, false);
    await turns(page, GREEN);
  }));

  it('one that is finished early does not ring', at('shortcuts', async (deck, page) => {
    await timer(deck, 25 * MINUTE - 1500);
    await says(page, '1m');
    await tell(deck, { state: 'idle', since: 0, before: 0, length: 0 });
    await says(page, '');
    await deck.wait(2500);
    assert.equal(await ticker(page), '');
  }));

  it('a break counts down there too, and says when it is over', at('shortcuts', async (deck, page) => {
    const rest = (ms) => deck.tab.evaluate((left) => { const { mac } = window.demo; Object.assign(mac.watch, { state: 'idle', since: 0, before: 0, length: 0, rest: Date.now() + left }); mac.tellWatch(); }, ms);
    await rest(4 * MINUTE - 5e3);
    await says(page, 'Break 4m');
    await rest(1200);
    await until(async () => (await island(page)).open, 'it opens');
    assert.equal(await ticker(page), 'Break is over');
    await turns(page, GREEN);
    await until(async () => (await deck.state('mac.watch.rest')) === null, 'the computer says so too');
    await deck.wait(500);
    assert.equal(await ticker(page), 'Break is over', 'and that changes nothing');
    await deck.press(page, '#ticker');
    await isOn(deck, 'stopwatch');
    await deck.wait(600);      // until the page has turned
    await rest(-28e3);
    await deck.mac('go', 'shortcuts');
    await isOn(deck, 'shortcuts');
    assert.equal(await ticker(page), 'Break is over', 'still, on the page that comes in');
    await says(page, '', 'nothing stays of a break');
  }));

  it('the red light is there while the timer says that it is over', at('shortcuts', async (deck, page) => {
    await deck.mac('call', true);
    await until(() => page.locator('#live.open').count(), 'the light speaks');
    await until(async () => !(await page.locator('#live.open').count()), 'and is short again', 8000);
    await timer(deck, 25 * MINUTE + 100);
    await until(async () => (await island(page)).open, 'time is up');
    await deck.wait(500);
    const [time, light] = await page.evaluate(() => ['ticker', 'live'].map((name) => { const { left, right, width } = document.getElementById(name).getBoundingClientRect(); return { left, right, width }; }));
    assert.ok(light.width > 10 && light.left >= time.right, JSON.stringify([time, light]));
    assert.equal(await page.locator('#live').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(215, 0, 21)');
    await deck.press(page, '#live');
    await until(async () => (await runs(deck)).length === 1, 'and has its own tap');
    await until(() => page.locator('#island.open-live').count(), 'what a finger asked for goes first');
  }));

  it('hangs beside the red light, and makes room while that one speaks', at('shortcuts', async (deck, page) => {
    const box = (id) => page.evaluate((name) => { const { left, right, top, bottom } = document.getElementById(name).getBoundingClientRect(); return { left, right, top, bottom }; }, id);
    await tell(deck, {}, 42 * MINUTE);
    await says(page, '42m');
    await deck.wait(500);
    const alone = await box('ticker');
    assert.ok(Math.abs((alone.left + alone.right) / 2 - 390) < 1, 'in the middle');
    await deck.mac('call', true);
    await until(() => page.locator('#live.open').count(), 'the light speaks');
    await until(() => page.evaluate(() => !document.getElementById('ticker').getClientRects().length), 'the time makes room');
    await until(async () => !(await page.locator('#live.open').count()), 'the light is short again', 8000);
    await deck.wait(500);
    const time = await box('ticker'), light = await box('live'), both = await box('island');
    assert.ok(time.right < light.left && light.left - time.right < 12 && both.left < time.left && light.right < both.right, JSON.stringify([both, time, light]));
    assert.ok(Math.abs((both.left + both.right) / 2 - 390) < 1 && both.top === 0 && light.bottom < both.bottom, 'in one shape, in the middle');
    await deck.tap(light.left + 3, 6);
    await until(async () => (await runs(deck)).length === 1, 'the light has its own taps, up to its edge');
    assert.deepEqual(await runs(deck), ['dekko-microphone']);
    assert.equal(await deck.shown(), 'shortcuts');
    await deck.mac('call', false);
    await until(async () => Math.abs((await box('ticker')).left - alone.left) < 1, 'in the middle again');
  }));

  it('with nine pages a key still goes back to the right one', at('music', async (deck) => {
    await trail(deck, 8);
    await deck.mac('go', 'agents');
    await isOn(deck, 'agents');
    await trail(deck, 89);
    await deck.mac('go', 'agents');
    await isOn(deck, 'music');
    await trail(deck, 98);
    await deck.mac('go', 'stopwatch');
    await isOn(deck, 'stopwatch');
    await trail(deck, 81);
    await deck.mac('go', 'stopwatch');
    await isOn(deck, 'music');
    await deck.still();
    await deck.mac('go', 'next');
    await isOn(deck, 'agents');
    await deck.still();
    await deck.mac('go', 'next');
    await isOn(deck, 'stopwatch');
  }));
});
