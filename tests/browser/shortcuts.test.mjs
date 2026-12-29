import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, buildDemo, openBrowser, until, withDeck } from './deck.mjs';

describe('Shortcuts', { concurrency: 3 }, () => {
  let browser;
  before(async () => {
    await buildDemo('shortcuts', { shortcuts: { dock: [...JSON.parse(readFileSync(ROOT + 'demo/config.json', 'utf8')).shortcuts.dock.slice(0, 4), { name: 'Undo', keys: 'ctrl+z', glyph: 'undo' }] } });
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
    await until(async () => (await deck.shown()) === 'stopwatch', 'the stopwatch, which lies left of Tasks');
  }));

  describe('with further pages', () => {
    before(async () => {
      const twelve = Array.from({ length: 12 }, (_, i) => ({ name: 'Key ' + i, keys: 'f' + (i + 1) }));
      await buildDemo('more', { shortcuts: { more: [{ name: 'Editing', grid: twelve }, { name: 'Servers', grid: [{ name: 'Website', run: 'make' }], dock: [] }] } });
    });
    const dots = (page) => page.locator('#dots i').evaluateAll((nodes) => nodes.map((node) => node.classList.contains('here')));

    it('a swipe goes on to them, dots say where, and the dock stays', at({}, async (deck) => {
      assert.deepEqual(await dots(await deck.frame('shortcuts')), [true, false, false]);
      await deck.drag([600, 200], [380, 202], { ms: 160 });
      await until(async () => (await deck.shown()) === 'more-editing', 'the second page');
      const page = await deck.frame('more-editing');
      assert.deepEqual(await dots(page), [false, true, false]);
      await deck.press(page, '.app[data-id="key-3"]');
      await deck.press(page, '#dock .app[data-id="browser"]');
      await until(async () => (await deck.state('runs')).length > 1, 'both taps');
      assert.deepEqual(await deck.state('runs'), ['dekko-open-key-3', 'dekko-open-browser']);
      assert.deepEqual(await deck.state('problems'), []);
      await deck.mac('go', 'next');
      await until(async () => (await deck.shown()) === 'more-servers', 'a hotkey goes on as well');
      assert.equal(await (await deck.frame('more-servers')).locator('#dock .app').count(), 0);
      await deck.still();
      await deck.mac('go', 'next');
      await until(async () => (await deck.shown()) === 'music', 'Music comes after them');
    }));

    for (const [width, height] of [[780, 360], [640, 360], [360, 780], [1024, 768], [768, 1024]]) {
      it(`twelve and a dock fit ${width}x${height}, as large as on the first page`, at({ page: 'more-editing', width, height }, async (deck) => {
        const boxes = await (await deck.frame('more-editing')).locator('.icon, .name:visible, #dots, #dock').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
        for (const box of boxes) assert.ok(box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height, JSON.stringify(box));
        const [names, line] = await (await deck.frame('more-editing')).evaluate(() => [Math.max(...[...document.querySelectorAll('#grid .name')].map((node) => node.getBoundingClientRect().bottom)), document.querySelector('#dots i').getBoundingClientRect().top]);
        assert.ok(names <= line, `the names end at ${names}, the dots start at ${line}`);
        if (width > height && width < 1000) {
          const wide = async (name) => (await deck.frame(name)).locator('#dock .icon').first().evaluate((node) => node.getBoundingClientRect().width);
          assert.equal(await wide('more-editing'), await wide('shortcuts'));
        }
      }));
    }
  });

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
