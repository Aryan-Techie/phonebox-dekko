import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

const MINUTE = 60e3, HOUR = 60 * MINUTE, WEEK = 7 * 24 * 3600;

/** What PhoneBox would send. Times are in minutes from now. */
const send = (deck, { sessions, accounts }) => deck.tab.evaluate(([some, others, MINUTE]) => {
  const { mac } = window.demo, time = (minutes) => minutes === undefined ? undefined : Date.now() + minutes * MINUTE;
  if (some) { mac.data.work = { sessions: some.map((item) => ({ tool: 'claude', ...item, since: time(item.since), startedAt: time(item.startedAt ?? -600), turnStartedAt: time(item.turnStartedAt) })) }; mac.onChange('work'); }
  if (others) { mac.data.quotas = { providers: others.map((item) => ({ updatedAt: Date.now(), ...item, limits: item.limits.map((limit) => ({ ...limit, resetsAt: time(limit.resetsAt) ?? null })) })) }; mac.onChange('quotas'); }
}, [sessions, accounts, MINUTE]);
const names = (page) => page.locator('.agent h2 > span').allInnerTexts();

describe('Agents', { concurrency: 3 }, () => {
  let browser;
  before(async () => { await buildDemo('agents'); browser = await openBrowser(); });
  after(() => browser.close());
  const at = (test, options = {}) => () => withDeck(browser, { page: 'agents', time: '2026-09-15T10:09:00', ...options }, async (deck) => test(deck, await deck.frame(options.page || 'agents')));

  it('says first who waits for you, then what works, is done and rests', at(async (deck, page) => {
    assert.deepEqual(await names(page), ['recipe-site', 'garden-planner', 'tide-clock', 'letter-to-the-council', 'photo-index']);
    assert.equal(await page.locator('#sessions h1').innerText(), 'Needs you');
    assert.equal(await page.locator('#sessions .count').innerText(), '1');
    assert.equal(await page.locator('#sessions header p').innerText(), '1 waiting, 2 working, 1 done, 1 resting');
    assert.match(await page.locator('.agent').first().innerText(), /Needs you\s*·?\s*May it change 3 files\?[\s\S]*2m/);
    assert.match(await page.locator('.agent').nth(1).innerText(), /Running the tests[\s\S]*6m/);
  }));

  it('the headline follows', at(async (deck, page) => {
    const headline = async (...sessions) => { await send(deck, { sessions: sessions.map((item, i) => ({ id: 's' + i, name: 'n' + i, ...item })) }); await deck.wait(80); return page.locator('#sessions h1').innerText(); };
    assert.equal(await headline({ status: 'busy', since: -3 }, { status: 'idle', since: -1 }), 'Working');
    assert.equal(await headline({ status: 'failed', since: -3 }, { status: 'busy', since: -1 }), 'Stopped');
    assert.equal(await headline({ status: 'idle', since: -3 }, { status: 'completed', since: -1 }), 'All done');
    assert.equal(await headline({ status: 'idle', since: -30 }, { status: 'failed', since: -90 }), 'Quiet', 'what ended long ago is no news');
    assert.equal(await headline({ status: 'idle', since: -2, startedAt: -2 }), 'Quiet', 'one that was only opened has finished nothing');
    assert.equal(await headline({ status: 'something new', since: -40 }), 'Quiet');
  }));

  it('who waits longest is first, what ended last is first', at(async (deck, page) => {
    await send(deck, { sessions: [['a', 'waiting', -2], ['b', 'waiting', -9], ['c', 'idle', -300], ['d', 'idle', -200], ['e', 'idle', -8], ['f', 'idle', -4]].map(([name, status, since]) => ({ id: name, name, status, since })) });
    await until(async () => (await names(page)).join('') === 'bafedc', 'the order');
  }));

  it('a question from yesterday comes after one from today, and a server in the background is no news', at(async (deck, page) => {
    await send(deck, { sessions: [['a', 'waiting', -1500], ['b', 'waiting', -5], ['c', 'shell', -300], ['d', 'shell', -10], ['e', 'busy', -90]].map(([name, status, since]) => ({ id: name, name, status, since })) });
    await until(async () => (await names(page)).join('') === 'baedc', 'the order');
    assert.equal(await page.locator('.agent.works').count(), 2);
    assert.equal(await page.locator('.agent.rests').count(), 1);
  }));

  it('a tap shows the window on the computer, a hold tells more', at(async (deck, page) => {
    await deck.press(page, '[data-id="demo:3"]');
    await until(async () => (await deck.state('runs')).length, 'the tap');
    assert.deepEqual(await deck.state('runs'), ['dekko-session 503']);
    await deck.press(page, '[data-id="demo:1"]', 700);
    await until(() => page.locator('#about.show').count(), 'what there is to know');
    const text = await page.locator('#sheet').innerText();
    for (const part of ['garden-planner', 'Claude Code', 'Running the tests', '41% full']) assert.ok(text.includes(part), part + ' in ' + text);
    assert.equal((await deck.state('runs')).length, 1, 'a hold alone shows no window');
    await deck.wait(400);
    await deck.press(page, '#sheet .show-window');
    await until(async () => (await deck.state('runs')).length === 2, 'its button');
    assert.equal((await deck.state('runs'))[1], 'dekko-session 501');
    assert.equal(await page.locator('#about.show').count(), 0);
  }));

  it('one without a process has no window to show, so a tap tells more', at(async (deck, page) => {
    await send(deck, { sessions: [{ id: 'x', tool: 'codex', name: 'far away', status: 'busy', since: -3 }] });
    await until(async () => (await names(page)).length === 1, 'the session');
    await deck.press(page, '.agent');
    await until(() => page.locator('#about.show').count(), 'what there is to know');
    assert.equal(await page.locator('.show-window').count(), 0);
    await deck.wait(400);
    await deck.tap(8, 8);
    await until(async () => !(await page.locator('#about.show').count()), 'a tap beside it closes it');
    assert.deepEqual(await deck.state('runs'), []);
  }));

  it('limits: how much, until when, and whether it lasts', at(async (deck, page) => {
    const limit = (label, percent, windowSec, resetsAt, severity) => ({ label, percent, windowSec, resetsAt, severity });
    await send(deck, { accounts: [{ id: 'claude', name: 'Claude', plan: 'Max', extra: 'Credits: 5', limits: [limit('5-hour session', 50, 5 * 3600, 60), limit('Weekly', 85, WEEK, 24 * 60), limit('Weekly · Fable', 30, WEEK, 24 * 60 - .3)] },
      { id: 'codex', name: 'Codex', limits: [limit('5-hour', 0, 5 * 3600), limit('Monthly', 97, 30 * 24 * 3600, 60 * 24 * 20)] }] });
    await until(async () => (await page.locator('.limit').count()) === 5, 'the rings');
    const rings = (await page.locator('.limit').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());      // a comma is drawn between the two times
    assert.match(rings[0], /^50 ?% 5 hours 11:09 ?am ?in 1h Plenty left$/i);
    assert.match(rings[1], /^85 ?% Week Wed 10:09 ?am ?in 1d On pace$/i);
    assert.match(rings[2], /^30 ?% Week · Fable .* ?in 1d Plenty left$/i);      // some seconds less than a day are a day, not 24h
    assert.match(rings[3], /^0 ?% 5 hours Not started$/);
    assert.match(rings[4], /^97 ?% Month .* Full in 7h 25m$/);
    const colour = (n) => page.locator('.ring').nth(n).evaluate((node) => node.style.getPropertyValue('--level'));
    assert.deepEqual([await colour(0), await colour(1), await colour(4)], ['', 'var(--orange)', 'var(--red)']);
    assert.match(await page.locator('.account header').first().innerText(), /Claude\s+Max\s+Credits: 5/);
  }));

  it('a limit whose time is over is empty again, and old numbers say so', at(async (deck, page) => {
    await send(deck, { accounts: [{ id: 'claude', name: 'Claude', updatedAt: Date.parse('2026-09-15T08:09:00'), limits: [{ label: '5-hour session', percent: 96, windowSec: 5 * 3600, resetsAt: -5, severity: 'critical' }] }] });
    await until(async () => (await page.locator('.limit').count()) === 1, 'the ring');
    assert.match(await page.locator('.limit').innerText(), /^0/);
    assert.match(await page.locator('.account .old').innerText(), /As of 2h ago/);
  }));

  it('without sessions the limits have the page, without limits the sessions have it, and without both it says what to do', at(async (deck, page) => {
    const width = async (selector) => (await page.locator(selector).boundingBox())?.width || 0;
    await send(deck, { sessions: [] });
    await until(async () => await width('#limits') > 740, 'the limits have it all');
    await send(deck, { sessions: [{ id: 'x', name: 'x', status: 'busy', since: -1 }], accounts: [] });
    await until(async () => await width('#sessions') > 740, 'the sessions have it all');
    await send(deck, { sessions: [] });
    await until(() => page.locator('#nothing').isVisible(), 'the hint');
  }));

  it('names from the computer are only text', at(async (deck, page) => {
    const bad = '<img src=x onerror="document.title=1">';
    await send(deck, { sessions: [{ id: bad, name: bad, project: bad, tool: bad, status: 'waiting', waitingFor: bad, since: -1 }], accounts: [{ id: bad, name: bad, plan: bad, extra: bad, limits: [{ label: bad, percent: 5, severity: bad }] }] });
    await until(async () => (await names(page))[0] === bad, 'the name as it is');
    await deck.press(page, '.agent', 700);
    await until(() => page.locator('#about.show').count(), 'the card');
    assert.equal(await page.locator('img').count(), 0);
  }));

  it('a name that is only an id gives way to the project', at(async (deck, page) => {
    const open = (id, name, more) => ({ id: 'opencode:' + id, tool: 'opencode', name, project: 'tide-clock', status: 'busy', since: -3, ...more });
    await send(deck, { sessions: [open('ses_4b1f2Z8AhR', '2Z8AhR'), open('ses_4b1fQm31xT', 'Fix the tides', { title: 'Fix the tides', since: -2 }), { id: 'claude:77-tides', name: 'tides', project: 'garden', status: 'busy', since: -1 }] });
    await until(async () => (await names(page)).length === 3, 'the sessions');
    assert.deepEqual(await names(page), ['tide-clock', 'Fix the tides', 'tides'], 'a name somebody chose stays');
    await deck.press(page, '[data-id="opencode:ses_4b1f2Z8AhR"]', 700);
    await until(() => page.locator('#about.show').count(), 'the card');
    assert.match((await page.locator('#sheet').innerText()).replace(/\s+/g, ' '), /^tide-clock .*Session 2Z8AhR/, 'two of one project can still be told apart');
  }));

  it('two checkouts of one project can be told apart', at(async (deck, page) => {
    const rows = async () => (await page.locator('.agent .words').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
    const places = (found) => deck.tab.evaluate((found) => window.demo.mac.push('checkouts', found), found);
    const wait = (pid, project, more) => ({ id: 's' + pid, pid, name: project, project, status: 'waiting', waitingFor: 'Yes?', since: -pid, ...more });
    await send(deck, { sessions: [wait(1, 'site'), wait(2, 'bold-oak-a3f2'), wait(3, 'src', { title: 'Watering plan' }), wait(4, 'elsewhere')] });
    await places({ 1: { repo: 'site', branch: 'main', folder: '~/code/site' }, 2: { repo: 'site', branch: 'new-search', folder: '~/a/rather/long/way/down/to/.claude/worktrees/bold-oak-a3f2' }, 3: { repo: 'garden', branch: 'main' } });
    await until(async () => (await rows())[2]?.startsWith('site new-search'), 'the branch');
    assert.deepEqual(await rows(), ['elsewhere Needs youYes?', 'Watering plan Needs youYes? garden', 'site new-search Needs youYes?', 'site main Needs youYes?']);      // the dot between is drawn
    await deck.press(page, '[data-id="s2"]', 700);
    await until(() => page.locator('#about.show').count(), 'the card');
    assert.match((await page.locator('#sheet').innerText()).replace(/\s+/g, ' '), /Project site Branch new-search Folder ….*\.claude\/worktrees\/bold-oak-a3f2 /);
    await deck.wait(400);
    await deck.tap(8, 8);
    await places({ 1: { repo: 'site', branch: 'main' }, 2: { repo: 'other', branch: 'master' } });
    await until(async () => !(await page.locator('.branch').count()), 'alone, "main" tells nothing');
    const bad = '<img src=x onerror="document.title=1">';
    await places({ 1: { repo: bad, branch: bad, folder: bad } });
    await until(async () => (await rows()).some((text) => text.startsWith(bad + ' ' + bad)), 'only text');
    assert.equal(await page.locator('img').count(), 0);
  }));

  it('everything there is to know fits a small phone', at(async (deck, page) => {
    await send(deck, { sessions: [{ id: 'a', pid: 1, name: 'site', project: 'site', title: 'Fix the form', status: 'waiting', waitingFor: 'Yes?', since: -2, lastTool: 'Edit', model: 'Opus', totalTokens: 5e6, contextPercent: 40 }] });
    await deck.tab.evaluate(() => window.demo.mac.push('checkouts', { 1: { repo: 'site', branch: 'main', folder: '~/site' } }));
    await until(async () => (await names(page)).length === 1, 'the session');
    await deck.press(page, '.agent', 700);
    await until(() => page.locator('#about.show').count(), 'the card');
    await deck.wait(400);
    assert.equal(await page.locator('#sheet .fact').count(), 11);
    const sheet = await page.locator('#sheet').boundingBox(), whole = await page.locator('#about').boundingBox();
    assert.ok(sheet.y >= whole.y && sheet.y + sheet.height <= whole.y + whole.height, JSON.stringify([sheet, whole]));
  }));

  it('its rings rest while nobody looks', at(async (deck, page) => {
    const turning = () => page.evaluate(() => document.getAnimations().filter((motion) => motion.animationName === 'turn' && motion.playState === 'running').length);
    assert.equal(await turning(), 2);
    await deck.mac('go', 'music');
    await until(async () => (await turning()) === 0, 'they stop');
  }));

  it('a pill on the other pages says who waits, and shows its window', at(async (deck, page) => {
    const waits = () => deck.tab.evaluate(() => { const { mac } = window.demo, now = Date.now(); Object.assign(mac.data.work.sessions[0], { status: 'waiting', waitingFor: 'May it delete a branch?', since: now }); mac.push('checkouts', { 501: { repo: 'garden-planner', branch: 'beds' } }); mac.onChange('work'); });
    await waits();
    await until(() => page.locator('#popup.open').count(), 'the pill');
    assert.match(await page.locator('#popup').innerText(), /garden-planner needs you[\s\S]*May it delete a branch\? · beds · Claude Code/);
    await deck.wait(400);
    await deck.press(page, '#popup');
    await until(() => page.locator('#popup.card-view').count(), 'the card');
    await deck.wait(450);
    await deck.press(page, '#popup .action');
    await until(async () => (await deck.state('runs')).length, 'its button');
    assert.deepEqual(await deck.state('runs'), ['dekko-session 501']);
  }, { page: 'shortcuts' }));
});

const SOME = [['asks', 'waiting', -400], ['works', 'busy', -50], ['fresh', 'idle', -3], ['over', 'idle', -8], ['old', 'idle', -90], ['broke', 'failed', -8], ['server', 'shell', -300]].map(([name, status, since]) => ({ id: name, name, status, since }));
for (const [clear, expected] of [[0, 'asks,broke,works,fresh,over,old,server'], [5, 'asks,broke,works,fresh'], [60, 'asks,broke,works,fresh,over']]) {
  describe(`Finished sessions leave after ${clear} minutes`, () => {
    let browser;
    before(async () => { await buildDemo('agents-clear-' + clear, { agents: { clear } }); browser = await openBrowser(); });
    after(() => browser.close());
    const at = (test) => () => withDeck(browser, { page: 'agents', time: '2026-09-15T10:09:00' }, async (deck) => test(deck, await deck.frame('agents')));

    it('and what waits, works or has just failed stays', at(async (deck, page) => {
      await send(deck, { sessions: SOME });
      await until(async () => (await names(page)).join() === expected, expected);
      if (clear === 5) assert.equal(await page.locator('#sessions header p').innerText(), '1 waiting, 1 working, 1 done', 'nobody counts what is not there');
    }));

    if (clear === 5) it('when all have left the limits have the page, and one that works again is back', at(async (deck, page) => {
      const old = SOME.find(({ name }) => name === 'old');
      await send(deck, { sessions: [old] });
      await until(() => page.locator('#agents.no-sessions').count(), 'the limits alone');
      await send(deck, { accounts: [] });
      await until(() => page.locator('#nothing').isVisible(), 'the hint');
      assert.match(await page.locator('#nothing').innerText(), /All quiet/, 'there are agents, they only rest');
      await send(deck, { sessions: [{ ...old, status: 'busy', since: 0 }] });
      await until(async () => (await names(page)).join() === 'old', 'it is back');
      await send(deck, { sessions: [] });
      await until(async () => /No agents yet/.test(await page.locator('#nothing').innerText()), 'the first hint again');
    }));
  });
}
