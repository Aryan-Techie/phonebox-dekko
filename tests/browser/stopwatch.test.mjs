// The stopwatch. The computer keeps the time and says since when it runs; the page counts from there. Here demo/mac.js is that computer.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';
import { MINUTE, HOUR, NOON, tell, digits, reads, runs, text, pick, calm, isOn, allNames } from './watch.mjs';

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

  it('starts with a task', at(async (deck, page) => {
    await pick(deck, page, '#line .chip[data-for="task:2"]');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Reply to Maya about the workshop');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-task 2000']);
    await until(async () => (await deck.state('mac.watch.task')) === 2, 'the computer knows which');
  }));

  it('starts with a name of your own', at(async (deck, page) => {
    await pick(deck, page, '#line .chip[data-for="name:2"]');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Study');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-named 2000']);
  }));

  it('has a line of what it can be for: the tasks of today, then the names', at(async (deck, page) => {
    const own = ['Writing', 'Study', 'Client work'], today = ['Send the poster to the printer', 'Reply to Maya about the workshop', 'Water the plants'];
    const first = () => page.locator('#line .chip').first().innerText(), all = await allNames(deck, page);
    assert.deepEqual([all.slice(0, 3), all.slice(-3)], [today, own]);
    await deck.mac('push', 'tasks', { today: [{ n: 9, text: '**Write** [the talk](https://example.com)', due: '2026-09-15', priority: 4 }, { n: 10, text: 'Next week', due: '2026-09-22', priority: 4 }, { n: 11, text: 'Study', due: '2026-09-15', priority: 4 }], inbox: [{ n: 12, text: 'Some day', due: null, priority: 4 }, { n: 9, text: 'Write the talk', due: null, priority: 4 }] });
    await until(async () => (await first()) === 'Write the talk', 'only what is due');
    assert.deepEqual(await allNames(deck, page), ['Write the talk', 'Study', 'Writing', 'Client work'], 'and nothing twice');
    await tell(deck, { times: [['Client work', 45], ['Study', 0]] });
    await until(async () => (await first()) === 'Client work', 'the one from last time comes first');
    await tell(deck, { inbox: true });
    await deck.wait(300);
    assert.equal((await allNames(deck, page)).pop(), 'Some day', 'the inbox at the end');
    await tell(deck, { tasks: false, inbox: false });
    await until(async () => (await page.locator('#line .chip:not(.new)').allInnerTexts()).join() === 'Client work,Writing,Study', 'no tasks, and no dots for three');
  }));

  /** What stands in the lines: names that are whole, at most three, and dots only where there is more. */
  const whole = (page, area) => page.evaluate((name) => {
    const textWidth = (node) => { const all = document.createRange(); all.selectNodeContents(node); return all.getBoundingClientRect().width; };      // half a px too few is enough for three dots
    const line = document.querySelector(name), box = line.getBoundingClientRect(), chips = [...line.querySelectorAll('.chip')].map((chip) => { const { left, right, width } = chip.getBoundingClientRect(); const name = chip.querySelector('.clip'); return { left, right, width, dots: chip.classList.contains('all'), short: !!name && textWidth(name) > name.getBoundingClientRect().width + .05 }; }), few = chips.filter(({ dots }) => !dots);
    return { names: chips.filter(({ dots }) => !dots).length, dots: chips.filter(({ dots }) => dots).length, narrow: few.filter(({ short, width }) => short && width < 60).length, out: chips.filter(({ left, right }) => left < box.left - 1 || right > Math.min(box.right, innerWidth) + 1).length, apart: chips.every((chip, i) => !i || chip.left - chips[i - 1].right > 4), scrolls: line.scrollWidth > line.clientWidth + 1, unfair: few.some((one) => one.short && few.some((other) => other.width > one.width + 1)) };
  }, area);

  for (const [width, height] of [[780, 360], [568, 320], [360, 780]]) it(`at ${width} by ${height} no name is cut off, and the others are behind three dots`, () => withDeck(browser, { page: 'stopwatch', time: NOON, width, height }, async (deck) => {
    const page = await deck.frame('stopwatch'), fine = async (area) => { const { names, dots, ...wrong } = await whole(page, area); assert.ok(names >= 1 && names <= 3 && dots === 1, `${area}: ${names} names, ${dots} dots`); assert.deepEqual(wrong, { narrow: 0, out: 0, apart: true, scrolls: false, unfair: false }, area); return names; };
    await fine('#line .names');
    await tell(deck, { choice: 25, timed: 25, times: [['Writing', 45]], inbox: true });
    await until(async () => (await page.locator('#line .chip').first().innerText()).startsWith('Writing'), 'a short name whole beside long ones');
    await fine('#line .names');
    await deck.press(page, '#line .chip.all');
    await until(() => page.locator('#all.show').count(), 'the list');
    await deck.wait(400);
    assert.deepEqual(await page.evaluate(() => { const { left, top, right, bottom } = document.querySelector('#all .sheet').getBoundingClientRect(), list = document.querySelector('#all .choices'); return [left > 0 && top > 0 && right < innerWidth && bottom < innerHeight, list.scrollHeight > list.clientHeight]; }), [true, true], 'the list is on the screen, and scrolls in itself');
    await deck.tap(4, 4);
    await tell(deck, { choice: 0, inbox: false });
    await calm(deck);
    await deck.press(page, '#start');
    await reads(page, /^0/);
    await fine('#for');
    await until(async () => (await deck.state('mac.watch.state')) === 'running', 'the computer knows');
    await tell(deck, {}, 5 * MINUTE);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(async () => /What was it for/.test(await text(page, '#kept')), 'it asks');
    await fine('#kept .names');
    await until(async () => (await deck.state('mac.watch.state')) === 'idle', 'the computer has finished it, too');
    await tell(deck, { state: 'over', name: '', since: 0, before: 25 * MINUTE, length: 25 * MINUTE, asked: 25, undo: null });
    await until(() => page.locator('#watch.over').count(), 'zero');
    assert.ok(await fine('#over .names') >= (width > height ? 3 : 1));
    if (width === 780) assert.equal(await page.evaluate(() => [...document.querySelectorAll('#over .chip .clip')].filter((name) => { const all = document.createRange(); all.selectNodeContents(name); return all.getBoundingClientRect().width > name.getBoundingClientRect().width + .05; }).length), 0, 'and all of them are whole where there is room');
  }));

  it('the list behind the dots starts, or names what runs, and says when it is over', at(async (deck, page) => {
    await deck.press(page, '#line .chip.all');
    await until(() => page.locator('#all.show').count(), 'the list');
    assert.equal(await text(page, '#all h2'), 'Start for');
    assert.equal(await page.locator('#all .choice').count(), 10, 'nine and New');
    await deck.wait(400);
    await deck.press(page, '#all .choice[data-for="task:4"]');
    await reads(page, /^0:0\d$/);
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-task 4000');
    assert.equal(await page.locator('#all.show').count(), 0);
  }));

  it('what it is for can be said while it runs, corrected, and taken back', at(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'What for?');
    await calm(deck);
    await pick(deck, page, '#for .chip[data-for="task:2"]');
    await until(async () => (await text(page, '#what')) === 'Reply to Maya about the workshop', 'the name');
    assert.equal(await page.locator('#for').isVisible(), false, 'and it is quiet again');
    await until(async () => (await deck.state('mac.watch.name')) === 'Reply to Maya about the workshop', 'the computer knows');
    await deck.press(page, '#what');
    await until(() => page.locator('#all.show').count(), 'a tap on it opens the list');
    assert.deepEqual([await text(page, '#all h2'), await text(page, '#all .choice.on .words')], ['What for?', 'Reply to Maya about the workshop']);
    await deck.wait(400);
    await page.locator('#all .choice[data-for="none:0"]').scrollIntoViewIfNeeded();
    await deck.press(page, '#all .choice[data-for="none:0"]');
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
    await pick(deck, page, '#kept .chip[data-for="task:2"]');
    await until(async () => /42m kept\s+Reply to Maya about the workshop/.test(await text(page, '#kept')), 'said');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-finish', 'dekko-stopwatch-for-task 2']);
    assert.equal(await page.locator('#line').isVisible(), true);
    await calm(deck);
    await deck.press(page, '#undo');
    await reads(page, /^42:1\d$/);
    assert.equal(await text(page, '#what'), 'Reply to Maya about the workshop', 'taking the end back keeps it');
  }));

  it('asks by what the computer says, not by its own clock', at(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    await until(async () => (await deck.state('mac.watch.state')) === 'running', 'the computer knows');
    await deck.tab.evaluate((ms) => { window.demo.mac.watch.since -= ms; }, 5 * MINUTE);      // and has not said it
    await calm(deck);
    await deck.press(page, '#finish');
    await until(async () => /5m kept\s+What was it for\?/.test(await text(page, '#kept')), 'it asks');
    await deck.wait(8500);
    assert.equal(await page.locator('#kept').isVisible(), true, 'and gives time to answer');
  }));

  it('a hold on a name means another time', at(async (deck, page) => {
    await pick(deck, page, '#line .chip[data-for="task:2"]', 650);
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
    assert.deepEqual(await page.locator('#line .chip:not(.new)').allInnerTexts(), ['Writing', 'Study', 'Client work']);
    assert.equal(await page.locator('#line .all').count(), 0, 'three need no list');
    assert.equal(await page.locator('#line .new').count(), 1, 'but room for another');
    await pick(deck, page, '#line .chip[data-for="name:3"]');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Client work');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-named 3000']);
  }));

  it('and nothing about tasks in the settings', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    await deck.press(page, '#begin .dots');
    await until(() => page.locator('#set.show').count(), 'the settings');
    assert.deepEqual((await page.locator('#set .set:not([hidden]) b:first-child').allInnerTexts()), ['Daily goal', 'Sound when time is up', 'Names and tasks']);
  }));
});

describe('The stopwatch without tasks and names', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('stopwatch-only', { tasks: { enabled: false }, stopwatch: { names: [] } }); browser = await openBrowser(); });
  after(() => browser.close());

  it('has only Start if they want no names, and asks nothing', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    await tell(deck, { line: false });
    await until(async () => !(await page.locator('#line').isVisible()), 'without the line');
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
    await tell(deck, { line: false });
    await deck.press(page, '#kinds [data-kind="timer"]');
    await until(() => page.locator('#tiles').isVisible(), 'the tiles');
    const [tiles, week] = await page.evaluate(() => ['tiles', 'week'].map((id) => document.getElementById(id).getBoundingClientRect().bottom));
    assert.ok(Math.abs(tiles - week) < 1);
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
