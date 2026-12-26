import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

describe('Tasks', { concurrency: 3 }, () => {
  let browser;
  before(async () => { buildDemo('tasks'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (test) => () => withDeck(browser, { page: 'tasks', time: '2026-09-15T10:09:00' }, async (deck) => test(deck, await deck.frame('tasks')));

  it('shows both lists, overdue first', at(async (deck, page) => {
    assert.equal(await page.locator('#today .count').innerText(), '6');
    assert.equal(await page.locator('#today .task h2').first().innerText(), 'Send the poster to the printer');
    assert.equal(await page.locator('#today .group').first().innerText(), 'OVERDUE');
    assert.equal(await page.locator('#inbox .task').count(), 6);
  }));

  it('a tick waits, so it can be taken back', at(async (deck, page) => {
    await deck.press(page, '.task[data-n="2"] .tick');
    await until(() => page.locator('.task[data-n="2"].ticked').count(), 'the tick');
    await deck.wait(1000);
    await deck.press(page, '.task[data-n="2"] .tick');
    await until(async () => !(await page.locator('.task[data-n="2"].ticked').count()), 'the tick goes');
    await deck.wait(6000);
    assert.deepEqual(await deck.state('runs'), []);
  }));

  it('a tick completes the task after six seconds', at(async (deck, page) => {
    await deck.press(page, '.task[data-n="1"] .tick');
    await deck.wait(4500);
    assert.deepEqual(await deck.state('runs'), []);
    await until(async () => !(await page.locator('.task[data-n="1"]').count()), 'the task leaves', 6000);
    assert.deepEqual(await deck.state('runs'), ['dekko-task-done 1']);
  }));

  it('several ticks all reach the Mac when the page leaves the screen', at(async (deck, page) => {
    for (const n of [1, 2, 3]) await deck.press(page, `.task[data-n="${n}"] .tick`);
    await until(async () => (await page.locator('.task.ticked').count()) === 3, 'three ticks');
    await deck.mac('go', 'music');
    await until(async () => (await deck.state('runs')).length === 3, 'three changes', 4000);
    assert.deepEqual((await deck.state('runs')).sort(), ['dekko-task-done 1', 'dekko-task-done 2', 'dekko-task-done 3']);
  }));

  it('says that it waits, and not that all is done, until the Mac sent the lists', at(async (deck) => {
    await deck.tab.evaluate(() => {      // the page starts again, on a Mac that has no lists yet
      delete window.demo.mac.data.push['dekko-tasks'];
      const frame = document.querySelector('iframe[title="tasks"]');
      frame.srcdoc = frame.srcdoc;
    });
    const text = async () => (await deck.frame('tasks')).locator('#today .list').innerText({ timeout: 1000 }).catch(() => '');
    await until(async () => /Waiting for Todoist/.test(await text()), 'it says so');
    await deck.mac('push', 'tasks', { today: [], inbox: [] });
    await until(async () => /All done for today/.test(await text()), 'the lists');
  }));

  it('says what is wrong, and not that all is done', at(async (deck, page) => {
    await deck.mac('push', 'tasks', { today: [], inbox: [], problem: 'Your notes are not where they were' });
    await until(async () => /not where they were/.test(await page.locator('#today .list').innerText()), 'the reason');
    assert.equal(await page.getByText(/All done|Inbox zero/).count(), 0);
  }));

  it('puts a time in UTC on its day here', () => withDeck(browser, { page: 'tasks', time: '2026-09-15T10:09:00', zone: 'Asia/Tokyo' }, async (deck) => {
    const page = await deck.frame('tasks');
    const due = await page.evaluate(() => new Date(new Date().setHours(5, 0, 0, 0)).toISOString().slice(0, 19) + 'Z');   // yesterday, in UTC
    await deck.mac('push', 'tasks', { today: [{ n: 1, text: 'Early call', due, priority: 4, labels: [] }], inbox: [] });
    await until(async () => (await page.locator('#today .task').count()) === 1, 'the task');
    assert.equal(await page.locator('#today .group.late').count(), 0);
    assert.match(await page.locator('#today .task').innerText(), /5:00|05:00/);
  }));

  it('a tap opens the task on the Mac', at(async (deck, page) => {
    await deck.press(page, '.task[data-n="11"] h2');
    await until(async () => (await deck.state('runs')).length, 'open');
    assert.deepEqual(await deck.state('runs'), ['dekko-task-open 11']);
  }));

  it('a hold opens the menu, and a day moves the task', at(async (deck, page) => {
    await deck.press(page, '.task[data-n="4"] h2', 650);
    await until(() => page.locator('#menu.show').count(), 'the menu');
    assert.equal(await page.locator('.choice.current[data-move]').innerText().then((text) => text.split('\n')[0]), 'Today');
    await deck.wait(400);
    await deck.press(page, '.choice[data-move="tomorrow"]');
    await until(async () => (await page.locator('.task[data-n="4"]').innerText()).includes('Moving to tomorrow'), 'the note');
    await until(async () => !(await page.locator('#today .task[data-n="4"]').count()), 'it leaves Today', 9000);
    assert.deepEqual(await deck.state('runs'), ['dekko-task-tomorrow 4']);
  }));

  it('sets a priority at once, and a tap beside the menu closes it', at(async (deck, page) => {
    await deck.press(page, '.task[data-n="13"] h2', 650);
    await until(() => page.locator('#menu.show').count(), 'the menu');
    await deck.wait(400);
    await deck.tap(12, 200);
    await until(async () => !(await page.locator('#menu.show').count()), 'the menu closes');
    await deck.wait(400);
    await deck.press(page, '.task[data-n="13"] h2', 650);
    await deck.wait(500);
    await deck.press(page, '.choice[data-priority="1"]');
    await until(async () => (await deck.state('runs')).length, 'priority');
    assert.deepEqual(await deck.state('runs'), ['dekko-task-p1 13']);
  }));

  it('a pull at the top syncs, a scroll does not', at(async (deck) => {
    await deck.drag([190, 250], [190, 120], { ms: 300 });
    await deck.wait(300);
    assert.deepEqual(await deck.state('runs'), []);
    await deck.drag([580, 110], [580, 260], { ms: 300 });
    await until(async () => (await deck.state('runs')).includes('dekko-task-sync'), 'sync');
  }));

  // ---- the bar between the two lists

  const parts = (page) => page.evaluate(() => {
    const [a, b] = ['today', 'inbox'].map((id) => document.getElementById(id).getBoundingClientRect()), upright = innerHeight > innerWidth;
    const [one, two] = upright ? [a.height, b.height] : [a.width, b.width];
    return { part: Math.round(one / (one + two) * 1000) / 10, end: upright ? innerHeight - b.bottom : innerWidth - b.right };
  });
  const settles = (page, part) => until(async () => Math.abs((await parts(page)).part - part) < .6, 'Today gets ' + part + ' %');
  /** Drags the bar by so many px along the screen. */
  async function pull(deck, page, by, how) {
    const [x, y] = await deck.middle(page, '#split'), upright = await page.evaluate(() => innerHeight > innerWidth);
    await deck.drag([x, y], upright ? [x, y + by] : [x + by, y], how);
  }

  it('the bar makes one list wider and the other narrower, and the computer remembers it', at(async (deck, page) => {
    assert.equal((await parts(page)).part, 50);
    await pull(deck, page, 110, { lift: false });
    const { part, end } = await parts(page);
    assert.ok(part > 62 && part < 68, 'under the finger: ' + part);
    assert.ok(Math.abs(end - 10.8) < 1, 'the inbox still ends where it did');
    assert.deepEqual(await deck.state('runs'), [], 'nothing leaves the page while the finger is down');
    await pull(deck, page, 0);
    await deck.wait(400);
    const runs = await deck.state('runs');
    assert.equal(runs.length, 1);
    assert.match(runs[0], /^dekko-task-split 6\d$/);
    assert.equal(await deck.shown(), 'tasks', 'the page did not turn');
    await deck.tab.evaluate(() => { const frame = document.querySelector('iframe[title="tasks"]'); frame.srcdoc = frame.srcdoc; });      // the page starts again
    await deck.wait(800);
    await settles(await deck.frame('tasks'), Number(runs[0].split(' ')[1]));
  }));

  it('a quick flick on the bar does not turn the page', at(async (deck, page) => {
    await pull(deck, page, -170, { ms: 90 });
    await deck.wait(700);
    assert.equal(await deck.shown(), 'tasks');
    await settles(page, 28);
  }));

  it('each list keeps 28 percent', at(async (deck, page) => {
    await pull(deck, page, 340);
    await settles(page, 72);
    await pull(deck, page, -480);
    await until(async () => (await deck.state('runs')).length === 2, 'both sizes');
    await settles(page, 28);
    assert.deepEqual(await deck.state('runs'), ['dekko-task-split 72', 'dekko-task-split 28']);
  }));

  it('near the middle it snaps to halves, and two taps bring them back', at(async (deck, page) => {
    await pull(deck, page, 21);
    await settles(page, 50);
    await pull(deck, page, 120);
    await until(async () => (await parts(page)).part > 60, 'a wide Today');
    await deck.press(page, '#split');
    await deck.wait(600);
    assert.ok((await parts(page)).part > 60, 'one tap does nothing');
    await deck.press(page, '#split');
    await deck.wait(60);
    await deck.press(page, '#split');
    await settles(page, 50);
    assert.equal((await deck.state('runs')).pop(), 'dekko-task-split 50');
  }));

  it('a tick beside the bar is still a tick', at(async (deck, page) => {
    await pull(deck, page, -150);
    await settles(page, (await parts(page)).part);
    await deck.press(page, '#inbox .task:nth-child(3) .tick');
    await until(() => page.locator('#inbox .task:nth-child(3).ticked').count(), 'the tick');
  }));

  it('a long text pushes no list off the screen', at(async (deck, page) => {
    const long = { n: 1, text: 'https://example.com/' + 'a'.repeat(260), note: 'word '.repeat(28), due: null, priority: 4, labels: ['l'.repeat(80)], project: 'p'.repeat(90), colour: '#fff' };
    await deck.mac('push', 'tasks', { today: [{ ...long, due: '2026-09-15' }], inbox: [{ ...long, n: 2 }] });
    await until(async () => (await page.locator('.task').count()) === 2, 'the tasks');
    assert.equal((await parts(page)).part, 50);
    for (const by of [-400, 700]) {
      await pull(deck, page, by);
      await deck.wait(400);
      const inside = await page.evaluate(() => [...document.querySelectorAll('.pane')].map((pane) => {
        const edge = pane.getBoundingClientRect().right;
        return Math.max(...[...pane.querySelectorAll('header *, .task, .task h2, .task p, .facts > *')].map((node) => node.getBoundingClientRect().right)) - edge;
      }));
      assert.ok(inside.every((over) => over <= 0), 'over the edge by ' + inside);
      assert.ok(Math.abs((await parts(page)).end - 10.8) < 1);
    }
  }));

  it('upright the bar lies between them, and Today is the larger one until it is moved', () => withDeck(browser, { page: 'tasks', time: '2026-09-15T10:09:00', width: 360, height: 780 }, async (deck) => {
    const page = await deck.frame('tasks');
    assert.ok(Math.abs((await parts(page)).part - 56.5) < .5);
    await pull(deck, page, -150);
    await until(async () => (await deck.state('runs')).length === 1, 'the size is kept');
    assert.ok((await parts(page)).part < 42);
    assert.equal(await page.locator('.pulling, .syncing').count(), 0, 'no list was pulled');
  }));
});
