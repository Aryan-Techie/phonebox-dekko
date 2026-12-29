// Names of one's own, without any list of tasks: added with + New on the phone and typed on the computer, and removed with a hold.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';
import { MINUTE, NOON, tell, reads, runs, text, pick, calm } from './watch.mjs';

const sheet = (page) => page.locator('#wait.show').count();
const opens = async (page) => { await until(() => sheet(page), 'the phone says where to type'); };
const typed = async (deck, name) => { await until(async () => !!(await deck.state('mac.watch.asking')), 'the window is open on the computer'); await deck.mac('typed', name); };
/** Nobody types by themself here. */
const by = (browser, page, options = {}) => (test) => () => withDeck(browser(), { page: 'stopwatch', time: NOON, ...options }, async (deck) => { await deck.tab.evaluate(() => { window.demo.mac.types = null; }); await test(deck, await deck.frame('stopwatch')); });

describe('Somebody without tasks and names', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('names-none', { tasks: { enabled: false }, stopwatch: { names: [] } }); browser = await openBrowser(); });
  after(() => browser.close());
  const at = by(() => browser);

  it('sees that there is more than Start, and adds a first name', at(async (deck, page) => {
    assert.equal((await text(page, '#line')).replace(/\s+/g, ' ').trim(), 'New What do you spend your time on?');
    await deck.press(page, '#line .new');
    await opens(page);
    assert.deepEqual([await text(page, '#wait h2'), await text(page, '#wait p')], ['Type it on your computer', 'A small window is open there. Enter starts it.']);
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-new 0']);
    await deck.wait(800);
    assert.equal(await sheet(page), 1, 'it waits');
    await typed(deck, 'Learn guitar');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Learn guitar');
    assert.equal(await sheet(page), 0);
    await calm(deck);
    await deck.press(page, '#finish');
    await calm(deck);
    await deck.press(page, '#kept b');
    await until(async () => (await page.locator('#line .chip').allInnerTexts()).map((one) => one.trim()).join() === 'Learn guitar,New', 'it stays, and there is room for another');
  }));

  it('on the timer it begins with the green time', at(async (deck, page) => {
    await deck.press(page, '#kinds [data-kind="timer"]');
    await until(() => page.locator('#tiles').isVisible(), 'the tiles');
    await calm(deck);
    await deck.press(page, '#line .new');
    await opens(page);
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-new 25');
    await typed(deck, 'Learn guitar');
    await reads(page, /^24:5\d$/);
  }));

  it('is asked nothing while the time runs, nor at its end', at(async (deck, page) => {
    await deck.press(page, '#start');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Running');
    await tell(deck, {}, 5 * MINUTE);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(() => page.locator('#kept').isVisible(), 'the end');
    assert.doesNotMatch(await text(page, '#kept'), /What was it for/);
  }));

  it('can take it back, on the phone and on the computer', at(async (deck, page) => {
    await deck.press(page, '#line .new');
    await opens(page);
    await deck.wait(500);
    await deck.press(page, '#wait .button');
    await until(async () => !(await sheet(page)), 'Cancel');
    assert.deepEqual(await runs(deck), ['dekko-stopwatch-new 0', 'dekko-stopwatch-cancel-new']);
    await deck.wait(500);
    await deck.press(page, '#line .new');
    await opens(page);
    await until(async () => !!(await deck.state('mac.watch.asking')), 'the window is open');
    await deck.wait(400);
    await typed(deck, '');
    await until(async () => !(await sheet(page)), 'Escape there');
    assert.equal(await page.locator('#start').isVisible(), true);
    assert.equal(await page.locator('#line .chip:not(.new)').count(), 0);
  }));

  it('knows of a window that was closed at once', at(async (deck, page) => {
    await deck.tab.evaluate(() => { const { mac } = window.demo; mac.run = (id) => { if (id === 'stopwatch-new') setTimeout(() => { mac.watch.opened = Date.now(); mac.watch.asking = null; mac.tellWatch(); }, 200); }; });
    await deck.press(page, '#line .new');
    await opens(page);
    await until(async () => !(await sheet(page)), 'it goes', 3000);
    await deck.wait(6500);
    assert.equal(await page.locator('#popup.show').count(), 0, 'and nobody says that there was no answer');
  }));

  it('hears why there is no window', at(async (deck, page) => {
    for (const [why, words] of [['locked', 'Your computer is locked'], ['nowhere', 'Add it in dekko settings']]) {
      await deck.tab.evaluate((reason) => { window.demo.mac.why = reason; }, why);
      await deck.press(page, '#line .new');
      await until(async () => (await sheet(page)) && (await text(page, '#wait h2')) === words, words);
      await deck.wait(400);
      await deck.press(page, '#wait .button');
      await until(async () => !(await sheet(page)), 'closed');
      await deck.wait(400);
    }
  }));

  it('hears when the computer does not answer', at(async (deck, page) => {
    await deck.tab.evaluate(() => { window.demo.mac.run = () => {}; });
    await deck.press(page, '#line .new');
    await opens(page);
    await until(() => page.locator('#popup.show').count(), 'it says so', 9000);
    assert.equal(await sheet(page), 0);
  }));

  it('can do without all of it', at(async (deck, page) => {
    await deck.press(page, '#begin .dots');
    await until(() => page.locator('#set.show').count(), 'the settings');
    await deck.wait(400);
    await deck.press(page, '#set [data-set="line"]');
    await until(async () => (await deck.state('mac.watch.line')) === false, 'off');
    await deck.tap(8, 180);
    await until(async () => !(await page.locator('#set.show').count()) && !(await page.locator('#line').isVisible()), 'only Start');
    const [start, week] = await page.evaluate(() => ['start', 'week'].map((id) => document.getElementById(id).getBoundingClientRect().bottom));
    assert.ok(Math.abs(start - week) < 1);
  }));

  it('stays on the phone while somebody types', () => withDeck(browser, { page: 'stopwatch', time: NOON, idle: 7 }, async (deck) => {
    const page = await deck.frame('stopwatch');
    await deck.tab.evaluate(() => { window.demo.mac.types = null; });
    await deck.press(page, '#line .new');
    await opens(page);
    await deck.wait(8600);
    assert.equal(await deck.shown(), 'stopwatch');
    assert.equal(await sheet(page), 1);
  }));
});

describe('Names beside others', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('names'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = by(() => browser);
  const list = async (deck, page) => { await deck.press(page, '#line .chip.all'); await until(() => page.locator('#all.show').count(), 'the list'); await deck.wait(400); };

  it('New is the last one in the list, and starts', at(async (deck, page) => {
    assert.equal(await page.locator('#line .new').count(), 0, 'three names and the dots are enough there');
    await list(deck, page);
    assert.equal((await page.locator('#all .choice').last().innerText()).trim(), 'New');
    await page.locator('#all .new').scrollIntoViewIfNeeded();
    await deck.press(page, '#all .new');
    await opens(page);
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-new 0');
    await typed(deck, 'Learn guitar');
    await reads(page, /^0:0\d$/);
    assert.equal(await text(page, '#what'), 'Learn guitar');
  }));

  it('and names what runs, from the same list', at(async (deck, page) => {
    await tell(deck, {}, 5 * MINUTE);
    await reads(page, /^5:0\d$/);
    await calm(deck);
    await deck.press(page, '#for .chip.all');
    await until(() => page.locator('#all.show').count(), 'the list');
    await deck.wait(400);
    await page.locator('#all .new').scrollIntoViewIfNeeded();
    await deck.press(page, '#all .new');
    await opens(page);
    assert.equal(await text(page, '#wait p'), 'A small window is open there. The time goes on.');
    assert.equal((await runs(deck)).pop(), 'dekko-stopwatch-for-new');
    await typed(deck, 'Learn guitar');
    await until(async () => (await text(page, '#what')) === 'Learn guitar', 'named');
    await reads(page, /^5:\d\d$/, 'and it ran on');
  }));

  it('gives time to type after the end', at(async (deck, page) => {
    await tell(deck, {}, 5 * MINUTE);
    await reads(page, /^5:0\d$/);
    await calm(deck);
    await deck.press(page, '#finish');
    await until(async () => /What was it for/.test(await text(page, '#kept')), 'it asks');
    await calm(deck);
    await deck.press(page, '#kept .chip.all');
    await until(() => page.locator('#all.show').count(), 'the list');
    await deck.wait(400);
    await page.locator('#all .new').scrollIntoViewIfNeeded();
    await deck.press(page, '#all .new');
    await opens(page);
    await deck.wait(1000);
    await typed(deck, 'Learn guitar');
    await until(async () => /5m kept\s+Learn guitar/.test(await text(page, '#kept')), 'said');
    await calm(deck);
    await deck.press(page, '#undo');
    await until(async () => (await text(page, '#what')) === 'Learn guitar', 'and Undo keeps it');
  }));

  it('a hold removes a name, with a second tap, and never a task', at(async (deck, page) => {
    await pick(deck, page, '#line .chip[data-for="name:2"]', 650);
    await until(() => page.locator('#ask.show').count(), 'the lengths');
    assert.equal(await text(page, '#remove'), 'Remove from the list');
    await deck.wait(400);
    await deck.press(page, '#remove');
    await until(async () => (await text(page, '#remove')) === 'Tap again', 'it asks');
    assert.ok(!(await runs(deck)).some((id) => id.startsWith('dekko-stopwatch-forget')));
    await deck.press(page, '#remove');
    await until(async () => (await runs(deck)).pop() === 'dekko-stopwatch-forget 2', 'gone');
    await until(async () => (await deck.state('mac.watch.own')).join() === 'Writing,Client work', 'on the computer, too');
    await until(async () => !(await page.locator('#ask.show').count()), 'closed');
    await deck.wait(300);
    await list(deck, page);
    assert.ok(!(await page.locator('#all .words').allInnerTexts()).includes('Study'));
    await deck.tap(6, 180);
    await until(async () => !(await page.locator('#all.show').count()), 'closed');
    await deck.wait(300);
    await deck.press(page, '#line .chip[data-for="task:2"]', 650);
    await until(() => page.locator('#ask.show').count(), 'a task');
    assert.equal(await page.locator('#remove').isVisible(), false);
  }));

  it('says so when the list is full', at(async (deck, page) => {
    await tell(deck, { own: Array.from({ length: 50 }, (_, i) => 'Name ' + i) });
    await list(deck, page);
    await page.locator('#all .new').scrollIntoViewIfNeeded();
    await deck.press(page, '#all .new');
    await until(() => page.locator('#popup.show').count(), 'a note');
    assert.match(await text(page, '#popup .words'), /The list is full/);
    assert.deepEqual(await runs(deck), []);
  }));
});
