// The timer beside the stopwatch, and where the time went: the week, twelve of them, and the year.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';
import { MINUTE, NOON, tell, reads, runs, text, pick, calm, isOn } from './watch.mjs';

describe('More and fewer lengths than five', () => {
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
    const under = () => page.evaluate(() => { const line = document.getElementById('dial').getBoundingClientRect(), middle = line.left + line.width / 2; return 1 + [...document.querySelectorAll('#ruler i')].findIndex((node) => { const { left, right } = node.getBoundingClientRect(); return left <= middle && middle < right; }); });
    assert.equal(await under(), 25, 'the line stands on it');
    const [x, y] = await deck.middle(page, '#ruler');
    await deck.drag([x, y], [x - 60, y], { ms: 700, hold: 60 });
    await until(async () => { const now = await text(page, '#many'); await deck.wait(150); return Number(now) > 28 && now === await text(page, '#many'); }, 'more');
    assert.equal(await deck.shown(), 'stopwatch', 'and no other page');
    const many = Number(await text(page, '#many'));
    assert.equal(await under(), many);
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
    await deck.press(page, '#line .chip.all');
    await until(() => page.locator('#all.show').count(), 'the list');
    assert.match(await page.locator('#all .choice[data-for="name:2"]').innerText(), /^Study\s*25$/);
    await deck.wait(400);
    await page.locator('#all .choice[data-for="name:2"]').scrollIntoViewIfNeeded();
    await deck.press(page, '#all .choice[data-for="name:2"]', 650);
    await until(async () => (await page.locator('#ask.show').count()) && (await text(page, '#ask h2')) === 'Study', 'a hold means another time there, too');
    await deck.tap(6, 180);
    await until(async () => !(await page.locator('#ask.show').count()), 'closed');
    await calm(deck);
    await pick(deck, page, '#line .chip[data-for="name:1"]');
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
    await pick(deck, page, '#over .chip[data-for="name:1"]');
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
    const line = await page.locator('#stretches').evaluate((node) => { const all = node.getBoundingClientRect(); return [...node.children].map((part) => { const box = part.getBoundingClientRect(); return [box.left - all.left, box.width].map((px) => Math.round(px / all.width * 960)); }); });
    for (const [i, [from, long]] of [[100, 120], [240, 40], [370, 60], [510, 40]].entries()) assert.ok(Math.abs(line[i][0] - from) < 6 && Math.abs(line[i][1] - long) < 6, 'minutes after seven: ' + JSON.stringify(line));
    const [first, second, third] = await colour(page, '#stretches i');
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

  it('a bar can be tapped where the line of the goal crosses it', at(async (deck, page) => {
    await seven(deck, page);
    const [x, y] = await page.evaluate(() => { const bar = document.querySelector('#large .day:nth-child(6)').getBoundingClientRect(); return [bar.left + bar.width / 2, document.querySelector('#large .goal').getBoundingClientRect().top]; });
    await deck.tap(x, y);
    await until(async () => (await words(page, '#one p > *'))[0] === 'Monday', 'the day');
  }));

  it('the line gets longer for a night', at(async (deck, page) => {
    const night = (from, to) => tell(deck, { days: [0, 0, 0, 0, 0, 0, to - from], names: [['', to - from]], parts: [[], [], [], [], [], [], [[0, to - from]]], sessions: [[], [], [], [], [], [], [[from, to, 0]]] });
    const inside = () => page.evaluate(() => { const [all, part] = [document.getElementById('stretches'), document.querySelector('#stretches i')].map((node) => node.getBoundingClientRect()); return part.left >= all.left - 1 && part.right <= all.right + 1; });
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
    assert.deepEqual(await words(page, '#twelve .months span'), ['July', 'August', 'September']);
    assert.deepEqual(await words(page, '#facts .card'), ['9 days longest run at your 4 hours', '2h 10m longest without a break', '9 AM to 12 PM when you get most done']);
    const weeks = await deck.state('mac.watch.weeks');
    assert.equal(await text(page, '#far-sum'), Math.round(weeks.slice(-79).reduce((sum, day) => sum + day) / 60) + 'h');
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
    assert.deepEqual([months[0], months[months.length - 1], months.length], ['Oct', 'Sept', 12]);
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
    assert.deepEqual(await page.locator('#set .set b:first-child').allInnerTexts(), ['Daily goal', 'Sound when time is up', 'Names and tasks', 'Tasks of today', 'Tasks of the inbox, too']);
    assert.deepEqual([await goal(), await is('sound'), await is('tasks'), await is('inbox')], ['4 hours', true, true, false]);
    await until(() => page.locator('#island.show').count(), 'the song is up there');
    await deck.wait(600);
    const [island, sheet] = await page.evaluate(() => [document.getElementById('island').getBoundingClientRect().bottom, document.querySelector('#set .sheet').getBoundingClientRect().top]);
    assert.ok(sheet > island, `the sheet begins at ${sheet}, and the island ends at ${island}`);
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

describe('A week that starts on Sunday', () => {
  let browser;
  before(async () => { await buildDemo('sunday', { weekStarts: 'sunday' }); browser = await openBrowser(); });
  after(() => browser.close());

  it('has its Sunday in the first row, also in the twelve weeks and the year', () => withDeck(browser, { page: 'stopwatch', time: NOON }, async (deck) => {
    const page = await deck.frame('stopwatch');
    await deck.press(page, '#week');
    await until(() => page.locator('#seven').isVisible(), 'your week');
    await deck.wait(350);
    await deck.press(page, '#views [data-view="2"]');
    await until(() => page.locator('#twelve').isVisible(), 'twelve weeks');
    assert.equal(await page.locator('#grid i').count(), 11 * 7 + 3, 'eleven weeks, Sunday, Monday and Tuesday');
    await deck.press(page, '#views [data-view="3"]');
    await until(() => page.locator('#year').isVisible(), 'the year');
    assert.equal(await page.locator('#year .cells i').count(), 52 * 7 + 3);
  }));
});
