import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, buildDemo, openBrowser, until, withDeck } from './deck.mjs';

describe('Shortcuts', { concurrency: 3 }, () => {
  let browser;
  before(async () => {
    buildDemo('shortcuts', { shortcuts: { dock: [...JSON.parse(readFileSync(ROOT + 'demo/config.json', 'utf8')).shortcuts.dock.slice(0, 4), { name: 'Undo', keys: 'ctrl+z', glyph: 'undo' }] } });
    browser = await openBrowser();
  });
  after(() => browser.close());
  const at = (options, test) => () => withDeck(browser, { page: 'shortcuts', ...options }, test);

  it('opens on a tap and lights the dot', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    assert.equal(await page.locator('.app[data-id="terminal"].running').count(), 0);
    await deck.press(page, '.app[data-id="terminal"]');
    await until(() => page.locator('.app[data-id="terminal"].running').count(), 'the dot');
    assert.deepEqual(await deck.state('runs'), ['dekko-open-terminal']);
  }));

  it('closes on a hold, and does not open as well', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await deck.press(page, '.app[data-id="mail"]', 700);
    await until(async () => !(await page.locator('.app[data-id="mail"].running').count()), 'the dot goes out');
    assert.deepEqual(await deck.state('runs'), ['dekko-close-mail']);
  }));

  it('shows how a command ended, and a hold stops one', at({}, async (deck) => {
    const page = await deck.frame('shortcuts'), tile = page.locator('.app[data-id="publish"]');
    await deck.press(page, '.app[data-id="publish"]');
    await until(() => page.locator('.app[data-id="publish"].running').count(), 'the dot while it runs');
    await tile.locator('.badge:not(.failed)').waitFor();
    assert.equal(await page.locator('.app[data-id="publish"].running').count(), 0);
    await tile.locator('.badge').waitFor({ state: 'detached' });
    await deck.mac('push', 'ran', { id: 'publish', ok: false });
    await tile.locator('.badge.failed').waitFor();
    await deck.press(page, '.app[data-id="publish"]');
    await deck.press(page, '.app[data-id="publish"]', 700);
    await until(async () => !(await page.locator('.app[data-id="publish"].running').count()), 'the dot goes out');
  }));

  it('presses the keys of a tile, also when the tap takes longer, and shows no dot', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    await deck.press(page, '.app[data-id="undo"]');
    await deck.press(page, '.app[data-id="undo"]', 700);
    await until(async () => (await deck.state('runs')).length === 2, 'two presses');
    assert.deepEqual(await deck.state('runs'), ['dekko-open-undo', 'dekko-open-undo']);
    await deck.wait(400);
    assert.equal(await page.locator('.app[data-id="undo"]:is(.running, .closing)').count(), 0);
  }));

  it('turns pages on a swipe that starts on an icon, and presses nothing', at({}, async (deck) => {
    const page = await deck.frame('shortcuts');
    const [x, y] = await deck.middle(page, '.app[data-id="files"]');
    await deck.drag([x, y], [x - 200, y + 6], { ms: 160 });
    await until(async () => (await deck.shown()) === 'music', 'Music');
    assert.deepEqual(await deck.state('runs'), []);
    assert.equal(await page.locator('.app.down').count(), 0);
  }));

  it('goes round from the last page to the first', at({ page: 'agents' }, async (deck) => {
    await deck.drag([600, 330], [380, 332], { ms: 160 });
    await until(async () => (await deck.shown()) === 'tasks', 'Tasks');
  }));

  for (const [width, height] of [[780, 360], [640, 360], [864, 360], [1024, 768]]) {
    it(`fits ${width}x${height}`, at({ width, height }, async (deck) => {
      const page = await deck.frame('shortcuts');
      const boxes = await page.locator('.icon, #dock').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
      assert.equal(boxes.length, 16);
      for (const box of boxes) assert.ok(box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height, JSON.stringify(box));
      const icons = boxes.filter((box) => box.width < width / 2);
      assert.ok(icons.every((box) => box.width >= 44), 'icons are large enough for a thumb');
    }));
  }
});
