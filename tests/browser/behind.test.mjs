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
/** Opens Controls or Standby over the page that is on the screen, once that page has said that it is there. */
async function open(deck, name, over) {
  await until(() => deck.tab.evaluate(() => window.demo.mac.data.push['dekko-page']?.data % 10 > 0), 'a page that says it is seen');
  await deck.mac('go', name);
  await until(() => over.evaluate((title) => { const frame = document.querySelector(`iframe.layer[title="${title}"]`); return !!frame && frame.style.visibility === 'visible' && !frame.style.transition.includes('ms') && Math.abs(frame.getBoundingClientRect().top) < 1; }, name), name);
  return deck.frame(name);
}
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
    before(async () => { await buildDemo('behind' + (edit ? '-white' : ''), { wallpaper: 'phonebox', theme: 'dekko', stopwatch: { enabled: true } }, edit); browser = await openBrowser(); });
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
        assert.ok(Math.abs(middles[0][1] - middles[1][1]) > 20, 'a white one and a black one look different: ' + middles.slice(0, 2).join(' and '));
      }));
    }

    if (edit) return;      // the rest does not depend on it

    it('shows behind Controls and Standby as it does behind the page, with one veil and not two', () => withDeck(browser, { page: 'tasks' }, async (deck) => {
      await lay(deck, ['#c08040']);
      const tasks = await deck.frame('tasks'), [own] = await dots(deck, [tasks], [[390, 5]]);
      assert.ok(own[0] > own[2] + 30, 'the picture: ' + own);
      for (const name of ['controls', 'standby']) {
        const sheet = await open(deck, name, tasks);
        for (const seen of await dots(deck, [tasks, sheet], [[8, 5], [390, 5], [770, 350]])) assert.ok(isLike(seen, own), `${name}: ${seen} and not ${own}`);
      }
    }));

    it('stays away from Music, which has its cover, and shows behind Controls above it', () => withDeck(browser, { page: 'music' }, async (deck) => {
      const music = await deck.frame('music'), seen = [];
      for (const colours of [['#ffffff'], ['#000000']]) {
        await lay(deck, colours);
        seen.push(await dots(deck, [music], [[5, 5], [390, 180], [770, 320]]));
      }
      assert.deepEqual(seen[0], seen[1], 'the picture does not matter');
      await lay(deck, ['#c08040']);
      const controls = await open(deck, 'controls', music), [[red, , blue]] = await dots(deck, [music, controls], [[390, 5]]);
      assert.ok(red > blue + 30, 'the picture is behind Controls');
    }));

    it('has no edge at the bottom, where PhoneBox keeps a strip for its dots and shows the bare picture', () => withDeck(browser, { page: 'shortcuts' }, async (deck) => {
      for (const theme of [THEMES['Dekko\'s own'], THEMES.light]) {
        const page = await deck.frame('shortcuts'), box = await page.locator('#dock').boundingBox(), grey = 140;      // white under 45 % black
        await push(deck, 'theme', theme);
        await lay(deck, ['#ffffff']);
        const column = await dots(deck, [page], [...Array(40)].map((_, i) => [3, 359 - i])), steps = column.slice(1).map((colour, i) => Math.abs(colour[0] - column[i][0]));
        assert.ok(Math.abs(column[0][0] - grey) <= 6, `the last line is ${column[0]}`);
        assert.ok(Math.max(...steps) <= 12, 'steps of ' + steps);
        const above = 361 - Math.floor(box.y + box.height);      // the first whole line of the dock
        assert.ok(isLike(column[above], column[39], 1), `the veil is whole behind the dock: ${column[above]} and ${column[39]}`);
      }
    }));

    it('has no edge under Music either: the cover fades into it', () => withDeck(browser, { page: 'music' }, async (deck) => {
      const music = await deck.frame('music'), grey = 140;
      await lay(deck, ['#ffffff']);
      const column = await dots(deck, [music], [...Array(48)].map((_, i) => [390, 359 - i])), steps = column.slice(1).map((colour, i) => Math.abs(colour[0] - column[i][0]));
      assert.ok(Math.abs(column[0][0] - grey) <= 8, `the last line is ${column[0]}`);
      assert.ok(Math.max(...steps) <= 12, 'steps of ' + steps);
      await lay(deck, ['#000000']);
      const [over] = await dots(deck, [music], [[390, 359 - 40]]);
      assert.ok(isLike(over, column[40], 1), `and above that it is the cover alone: ${over} and ${column[40]}`);
    }));

    it('shows on Music too while nothing plays, with a dark veil in every theme: the words there are white', () => withDeck(browser, { page: 'music' }, async (deck) => {
      const music = await deck.frame('music');
      await deck.tab.evaluate(() => { const { mac } = window.demo, tick = mac.tick; mac.tick = function () { tick.call(this); this.data.state.media = null; this.onChange('state'); }; mac.tick(); });
      await music.locator('#nothing').waitFor();
      for (const [name, theme] of Object.entries(THEMES)) {
        await push(deck, 'theme', theme);
        await lay(deck, ['#4080c0']);      // the last cover was red
        const [[red, , blue]] = await dots(deck, [music], [[390, 60]]);
        assert.ok(blue > red + 20, `${name}: the picture is there: ${red} and ${blue}`);
        await lay(deck, ['#ffffff']);
        const { ink, a } = await music.evaluate(() => { const [r, g, b, a = 1] = getComputedStyle(document.getElementById('nothing')).color.match(/[\d.]+/g).map(Number); return { ink: [r, g, b], a }; });
        const words = least({ rgb: ink, a }, await dots(deck, [music], [[390, 60], [30, 200]]));
        assert.ok(words >= 4.4, `${name}: ${words.toFixed(2)}`);
      }
    }));

    it('leaves the words of a song without a cover easy to read as well', () => withDeck(browser, { page: 'music' }, async (deck) => {
      const music = await deck.frame('music');
      await push(deck, 'cover', '');
      await lay(deck, ['#ffffff']);
      const [seen] = await dots(deck, [music], [[600, 140]]), artist = least({ rgb: [255, 255, 255], a: Number(await music.locator('#artist').evaluate((node) => getComputedStyle(node).opacity)) }, [seen]);
      assert.ok(artist >= 4.4, `${artist.toFixed(2)} on ${seen}`);
      assert.ok(seen[0] > 15, 'and the picture is still there: ' + seen);
    }));

    it('lies in the demo as on the phone: one behind all pages, and in front of it the one of a page', () => withDeck(browser, { page: 'shortcuts' }, async (deck) => {
      const plain = (colour) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><path fill="${colour}" d="M0 0h4v4H0z"/></svg>`);
      const one = (colour, more) => ({ picture: plain(colour), dim: 45, place: '50% 50%', ...more });
      const seen = async (name) => { await deck.tab.evaluate((name) => window.demo.show(name, 1, true), name); return (await dots(deck, [await deck.frame(name)], [[5, 5]]))[0]; };
      await deck.tab.evaluate((about) => window.demo.behind(about), { theme: 'warm', pictures: { '': one('#c08040'), tasks: one('#4080c0'), agents: one('#c08040', { dim: 90 }) } });
      const [all, own, darker] = [await seen('shortcuts'), await seen('tasks'), await seen('agents')];
      assert.ok(all[0] > all[2] + 30 && own[2] > own[0] + 30, `${all} behind all, ${own} behind Tasks`);
      assert.ok(darker[0] < all[0] / 2 && darker[0] > darker[2], `${darker} with 90 % black`);
      await deck.tab.evaluate((about) => window.demo.behind(about), { theme: 'white', pictures: {} });
      assert.deepEqual(await seen('tasks'), await seen('shortcuts'), 'and gone again');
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
