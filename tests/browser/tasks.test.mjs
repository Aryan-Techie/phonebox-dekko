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
});
