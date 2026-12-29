// PhoneBox's own picture behind the pages: "wallpaper": "phonebox".
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo, openBrowser, until, withDeck } from './deck.mjs';

const THEMES = { 'Dekko\'s own': false, dark: { background: '#1a1b26', foreground: '#c0caf5' }, light: { background: '#eff1f5', foreground: '#4c4f69' } };
const PICTURES = { white: ['#ffffff'], black: ['#000000'], 'of many colours': ['#ffffff', '#000000', '#ff2020', '#20ff20', '#2020ff'] };

/** What PhoneBox does behind its pages: the picture, and black (or white, with its theme White) over it. */
const lay = (deck, colours, shade = 'rgba(0, 0, 0, .45)') => deck.tab.evaluate(([colours, shade]) => {
  const stripes = colours.map((colour, i) => `${colour} ${i * 100 / colours.length}% ${(i + 1) * 100 / colours.length}%`);
  document.getElementById('screen').style.background = `linear-gradient(${shade}, ${shade}), linear-gradient(90deg, ${stripes})`;
}, [colours, shade]);
const push = async (deck, key, value) => { await deck.tab.evaluate(([name, data]) => window.demo.mac.push(name, data), [key, value]); await deck.wait(200); };

/** The colours at these points of the screen, once everything in these frames that is not a background is out of sight. */
async function dots(deck, frames, points, { cards = false } = {}) {
  for (const frame of frames) {
    await frame.addStyleTag({ content: `body *:not(iframe) { visibility: hidden !important; } #beside, #backdrop { visibility: visible !important; } ${cards ? '.card, #dock { visibility: visible !important; } .card *, #dock * { visibility: hidden !important; }' : ''}` });
  }
  await deck.wait(100);
  const shot = (await deck.tab.screenshot()).toString('base64');
  return frames[0].evaluate(async ([data, points]) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
    [canvas.width, canvas.height] = [image.width, image.height];
    pen.drawImage(image, 0, 0);
    return points.map(([x, y]) => [...pen.getImageData(x, y, 1, 1).data].slice(0, 3));
  }, [shot, points]);
}
const isLike = (a, b, far = 3) => a.every((value, i) => Math.abs(value - b[i]) <= far);
const inkOf = (frame, name) => frame.evaluate((name) => {
  const probe = document.body.appendChild(document.createElement('b'));
  probe.style.color = `var(${name})`;
  const [r, g, b, a = 1] = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
  probe.remove();
  return { rgb: [r, g, b], a };
}, name);
const glare = (colour) => colour.reduce((sum, v, i) => { v /= 255; return sum + (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i]; }, 0);
/** The least contrast an ink has with any of these colours below it. */
const least = ({ rgb, a }, colours) => Math.min(...colours.map((under) => {
  const [x, y] = [glare(under), glare(rgb.map((v, i) => v * a + under[i] * (1 - a)))].sort((p, q) => p - q);
  return (y + .05) / (x + .05);
}));
const boxOf = async (frame, selector) => { const { x, y, width, height } = await frame.locator(selector).first().boundingBox(); return [x, y, width, height].map(Math.round); };
/** Points all over a piece of the screen. */
const spread = ([x, y, width, height]) => [...Array(60)].map((_, i) => [x + Math.floor(width * (i % 12 + .5) / 12), y + Math.floor(height * (Math.floor(i / 12) + .5) / 5)]);
const mix = (from, to, share) => from.map((value, i) => value + (to[i] - value) * share);
/** What is easy to read: 4.5 to 1, or nine tenths of what the theme has by itself. */
const enough = (own) => Math.min(4.5, own * .9) - .1;

for (const [phoneBox, edit, shade] of [['', undefined, undefined], [' with its theme White', (html) => html.replaceAll('[0, 140]', '[115, 255]'), 'rgba(255, 255, 255, .45)']]) {
  describe('PhoneBox\'s picture' + phoneBox, { concurrency: 3 }, () => {
    let browser;
    before(async () => { await buildDemo('behind' + (edit ? '-white' : ''), { wallpaper: 'phonebox', stopwatch: { enabled: true } }, edit); browser = await openBrowser(); });
    after(() => browser.close());

    for (const [name, theme] of Object.entries(THEMES)) {
      it(`shows behind the page and leaves every word easy to read: ${name}`, () => withDeck(browser, { page: 'shortcuts' }, async (deck) => {
        const page = await deck.frame('shortcuts'), dock = await boxOf(page, '#dock'), grid = await boxOf(page, '#grid'), middles = [];
        await push(deck, 'theme', theme);
        const [text, pale] = [await inkOf(page, '--text'), await inkOf(page, '--text-2')];
        const paper = theme ? theme.background.match(/[0-9a-f]{2}/g).map((part) => parseInt(part, 16)) : [0, 0, 0];
        const own = { page: least(text, [paper]), card: least(pale, [mix(paper, text.rgb, theme ? .08 : .11)]) };
        for (const [picture, colours] of Object.entries(PICTURES)) {
          await lay(deck, colours, shade);
          const bare = await dots(deck, [page], spread(grid)), covered = await dots(deck, [page], spread([dock[0] + 30, dock[1] + 8, dock[2] - 60, dock[3] - 16]), { cards: true });
          const onPage = least(text, bare), onCard = least(pale, covered);
          assert.ok(onPage >= enough(own.page), `${picture}: ${onPage.toFixed(2)} on the page, ${own.page.toFixed(2)} without`);
          assert.ok(onCard >= enough(own.card), `${picture}: ${onCard.toFixed(2)} on a card, ${own.card.toFixed(2)} without`);
          middles.push(bare[30]);
        }
        assert.ok(Math.abs(middles[0][1] - middles[1][1]) > (edit ? 20 : 40), 'a white one and a black one look different: ' + middles.slice(0, 2).join(' and '));
      }));
    }

    if (edit) return;      // the rest does not depend on it

    it('shows behind Controls and Standby as it does behind the page, with one veil and not two', () => withDeck(browser, { page: 'tasks' }, async (deck) => {
      await lay(deck, ['#c08040']);
      const tasks = await deck.frame('tasks'), [own] = await dots(deck, [tasks], [[390, 5]]);
      assert.ok(own[0] > own[2] + 30, 'the picture: ' + own);
      for (const [name, y] of [['controls', 1], ['standby', -1]]) {
        await deck.mac('go', name);
        const sheet = await deck.frame(name);
        await until(() => tasks.evaluate((title) => { const frame = document.querySelector(`iframe.layer[title="${title}"]`); return !!frame && frame.style.visibility === 'visible' && !frame.style.transition.includes('ms') && Math.abs(frame.getBoundingClientRect().top) < 1; }, name), name + y);
        for (const seen of await dots(deck, [tasks, sheet], [[8, 5], [390, 5], [770, 350]])) assert.ok(isLike(seen, own), `${name}: ${seen} and not ${own}`);
      }
    }));

    it('stays away from Music, which has its cover, and shows behind Controls above it', () => withDeck(browser, { page: 'music' }, async (deck) => {
      const music = await deck.frame('music'), seen = [];
      for (const colours of [['#ffffff'], ['#000000']]) {
        await lay(deck, colours);
        seen.push(await dots(deck, [music], [[5, 5], [390, 180], [770, 350]]));
      }
      assert.deepEqual(seen[0], seen[1], 'the picture does not matter');
      await lay(deck, ['#c08040']);
      await deck.mac('go', 'controls');
      const controls = await deck.frame('controls');
      await until(() => music.evaluate(() => { const frame = document.querySelector('iframe.layer[title="controls"]'); return !!frame && frame.style.visibility === 'visible' && Math.abs(frame.getBoundingClientRect().top) < 1; }), 'Controls');
      await deck.wait(500);
      const [[red, , blue]] = await dots(deck, [music, controls], [[390, 5]]);
      assert.ok(red > blue + 30, 'the picture is behind Controls');
    }));

    it('goes through both halves of a tablet, with one veil and not two', () => withDeck(browser, { page: 'shortcuts', width: 1180, height: 820 }, async (deck) => {
      await lay(deck, ['#c08040']);
      const page = await deck.frame('shortcuts');
      await push(deck, 'music', false);
      const inside = await page.evaluate(() => [...document.querySelectorAll('#beside iframe')].filter((frame) => frame.style.visibility !== 'hidden').map((frame) => frame.title));
      assert.equal(inside.length, 1);
      const half = await deck.frame(inside[0]);
      if (inside[0] === 'music beside') await half.addStyleTag({ content: '#backdrop { display: none; }' });
      const [left, right] = await dots(deck, [page, half], [[200, 6], [1000, 400]]);
      assert.ok(left[0] > left[2] + 30, 'the picture: ' + left);
      assert.ok(isLike(left, right), `${left} on one side and ${right} on the other`);
    }));
  });
}
