// The website: one real phone in its photo, the panel that works in its screen and follows the text, and every page and link.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { openBrowser } from './deck.mjs';
import { serveWebsite } from './website.mjs';

const WIDE = { viewport: { width: 1440, height: 900 } }, HAND = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

describe('The website', { concurrency: 3 }, () => {
  let browser, site, pages;
  before(async () => {
    site = await serveWebsite('site-test');
    pages = [...readFileSync(site.folder + 'sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map((found) => found[1]);
    browser = await openBrowser({ flat: true });
  });
  after(async () => { await browser?.close(); site?.close(); });

  /** A page, a look at what its phone does, and everything that went wrong. */
  async function visit(page = '/tour/', options = WIDE) {
    const context = await browser.newContext(options), tab = await context.newPage(), wrong = [];
    context.setDefaultTimeout(60000);
    const waiting = new Set();      // when a page does not load, it is good to know for what
    tab.on('request', (request) => waiting.add(request));
    for (const over of ['requestfinished', 'requestfailed']) tab.on(over, (request) => waiting.delete(request));
    tab.on('pageerror', (error) => wrong.push(String(error)));
    tab.on('response', (response) => { if (!/^(data|blob):/.test(response.url()) && (!response.url().startsWith(site.address) || response.status() >= 400)) wrong.push(`${response.status()} ${response.url()}`); });
    await tab.goto(site.address + page).catch((error) => { throw new Error(`${error.message}\nStill waiting for: ${[...waiting].map((request) => request.url())}`); });
    if (/^\/(tour\/)?(#.*)?$/.test(page)) await tab.locator('body.ready').waitFor();
    return {
      tab, wrong,
      demo: (path) => tab.evaluate((name) => name.split('.').reduce((value, key) => value[key], document.getElementById('demo').contentWindow.demo), path),
      run: (id, value) => tab.evaluate(([what, how]) => document.getElementById('demo').contentWindow.demo.mac.run(what, how), [id, value]),
      until: (path, wanted) => tab.waitForFunction(([name, value]) => JSON.stringify(name.split('.').reduce((from, key) => from?.[key], document.getElementById('demo').contentWindow.demo)) === JSON.stringify(value), [path, wanted], { timeout: 20000 }),
      scene: async (name) => { await tab.evaluate((id) => { const node = document.querySelector(`[data-act="${id}"]`) || document.getElementById(id); scrollTo({ top: node.getBoundingClientRect().top + scrollY + 8, behavior: 'instant' }); }, name); if (name !== 'install') await tab.locator(`body[data-now="${name}"]`).waitFor(); },
      press: (name) => tab.getByRole('button', { name, exact: true }).click(),
      heard: (wanted) => tab.waitForFunction((want) => { const now = sound.state; return Object.entries(want).every(([name, value]) => (name === 'volume' ? Math.abs(now.volume - value) < .02 : now[name] === value)); }, wanted, { timeout: 20000 }),
      async end() { assert.deepEqual(wrong, []); await context.close(); },
    };
  }

  /** Where a spot of the phone's screen, 780 by 360, is drawn on the page. */
  const onGlass = (tab, x, y) => tab.evaluate(([left, top]) => {
    const phone = document.getElementById('phone'), at = new DOMMatrix(getComputedStyle(phone).transform).transformPoint(new DOMPoint(left, top)), home = phone.offsetParent.getBoundingClientRect();
    return [at.x / at.w + home.left, at.y / at.w + home.top];
  }, [x, y]);

  /** Until the phone in the photo stands still, however slow the computer: counted in pictures drawn, not in time. */
  const rest = (tab) => tab.evaluate(async () => {
    const seen = () => document.getElementById('phone').style.transform;
    for (let was = '', still = 0; still < 8; still = was === (was = seen()) ? still + 1 : 0) await new Promise(requestAnimationFrame);
  });
  /** The word that stands on the wall. */
  const sign = (tab, text) => tab.waitForFunction((wanted) => [...document.querySelectorAll('.sign')].some((node) => node.textContent.trim() === wanted && getComputedStyle(node).visibility === 'visible' && !node.classList.contains('down')), text);

  describe('has a front page', () => {
    const show = (tab, name) => tab.locator(`[data-show="${name}"]`).click(), field = (tab) => tab.evaluate(() => document.body.style.getPropertyValue('--lit'));

    it('that shows on the phone what one picks, on a field in its colour', async () => {
      const { tab, until, demo, end } = await visit('/');
      assert.equal(await demo('mac.playing'), false, 'nothing plays before somebody asks');
      const colours = new Set();
      for (const [name, path, wanted] of [['music', 'page', 'music'], ['tasks', 'page', 'tasks'], ['agents', 'page', 'agents'], ['live', 'mac.live.microphone', ['Meet']], ['clock', 'mac.locked', true]]) {
        await show(tab, name);
        await until(path, wanted);
        assert.equal(await tab.locator('#pick [aria-pressed="true"]').getAttribute('data-show'), name);
        colours.add(await field(tab));
      }
      assert.equal(colours.size, 5);
      await show(tab, 'apps');
      await until('mac.locked', false);
      await until('page', 'shortcuts');
      assert.deepEqual(await demo('mac.live.microphone'), [], 'the call has ended');
      const told = () => tab.waitForFunction(() => /^WhatsApp (opens|closes) on your computer$/.test(document.getElementById('note').textContent), null, { timeout: 2000 }).then(() => true, () => false);
      let heard = false;
      for (let i = 0; i < 10 && !heard; i++) { await tab.mouse.click(...await onGlass(tab, 90, 70)); heard = await told(); }      // while the clock leaves, the glass is still its own, and on a busy computer that takes long
      assert.ok(heard, 'a tap on the phone reaches the app');
      assert.deepEqual(await demo('problems'), []);
      await end();
    });

    it('that goes round once by itself, but not for somebody who wants it calm', async () => {
      const [loud, calm] = await Promise.all([visit('/'), visit('/', { ...WIDE, reducedMotion: 'reduce' })]);
      await loud.until('page', 'music');
      await calm.tab.waitForTimeout(4500);
      assert.equal(await calm.demo('page'), 'shortcuts');
      assert.equal(await calm.tab.evaluate(() => getComputedStyle(document.getElementById('top')).transitionDuration), '0s');
      await show(calm.tab, 'music');
      await calm.until('page', 'music');
      await loud.end();
      await calm.end();
    });

    it('with one phone in view at most, however far one scrolls', async () => {
      for (const size of [WIDE, HAND]) {
        const { tab, end } = await visit('/', size);
        assert.equal(await tab.locator('iframe').count(), 1);
        const [most, sideways] = await tab.evaluate(async () => {
          let most = 0;
          for (let y = 0; y < document.documentElement.scrollHeight; y += 200) {
            scrollTo({ top: y, behavior: 'instant' }); await new Promise((done) => setTimeout(done, 40));
            most = Math.max(most, [...document.querySelectorAll('#set, .night')].filter((node) => { const box = node.getBoundingClientRect(); return box.bottom > 0 && box.top < innerHeight; }).length);
          }
          return [most, document.documentElement.scrollWidth - innerWidth];
        });
        assert.deepEqual([most, sideways], [1, 0]);
        assert.deepEqual(await tab.evaluate(() => [...document.images].filter((node) => node.complete && !node.naturalWidth && !node.hidden).map((node) => node.src)), []);
        await end();
      }
    });

    it('with a bar that nothing runs into, on every width', async () => {
      const told = readFileSync(new URL('../../site/stars.txt', import.meta.url), 'utf8').trim();
      await Promise.all([[1440, 900], [1024, 768], [961, 700], [900, 700], [390, 760], [320, 640]].map(async ([width, height]) => {
        const { tab, end } = await visit('/', { viewport: { width, height } });
        const bar = () => tab.evaluate(() => {
          const shown = [...document.querySelectorAll('#head > .name, #head nav > *')].filter((n) => n.offsetWidth).map((n) => n.getBoundingClientRect());
          return { apart: shown.every((r, i) => !i || r.left >= shown[i - 1].right), right: Math.max(...shown.map((r) => r.right)), middles: shown.map((r) => r.top + r.height / 2), ground: getComputedStyle(document.getElementById('head')).backgroundColor, field: getComputedStyle(document.getElementById('top')).backgroundColor };
        });
        const { apart, right, middles, ground, field } = await bar();
        assert.ok(apart && right <= width, `${width}: everything has its place`);
        assert.ok(Math.max(...middles) - Math.min(...middles) < 1, `${width}: on one line`);
        assert.equal(ground, field, `${width}: in the colour of the field, so that the headline goes under it`);
        for (const number of await tab.locator('.stars b, .acts b').allTextContents()) assert.equal(number, told);
        if (await tab.locator('#head nav .more').isVisible()) {
          await tab.locator('#head nav .more').click();
          await tab.locator('#menu').getByRole('link', { name: 'Guides' }).waitFor();
          await tab.locator('#menu .more').click();
          await tab.locator('#menu').waitFor({ state: 'hidden' });
        }
        await end();
      }));
    });

    it('that offers a computer the line, and a phone the star and the link', async () => {
      const wide = await visit('/#install');
      assert.ok(await wide.tab.evaluate(() => Math.abs(document.getElementById('install').getBoundingClientRect().top) < 120), 'the address leads to the steps');
      for (const [name, line] of [['Windows', 'install.ps1 | iex'], ['Linux', 'install.sh | bash'], ['Mac', 'install.sh | bash']]) {
        await wide.press(name);
        assert.equal(await wide.tab.locator('.line:visible').count(), 1);
        assert.ok((await wide.tab.locator('.line:visible code').textContent()).endsWith(line));
      }
      assert.equal(await wide.tab.locator('.carry:visible').count(), 0);
      await wide.end();

      const { tab, end } = await visit('/', HAND), star = 'https://github.com/Aryan-Techie/phonebox-dekko';
      await tab.evaluate(() => { navigator.share = async (what) => { window.shared = what; }; });
      assert.equal(await tab.locator('.line:visible').count(), 0);
      assert.equal(await tab.locator('#top .acts:visible a').first().getAttribute('href'), star);
      assert.equal(await tab.locator('#end .acts:visible a').first().getAttribute('href'), star);
      await tab.locator('#top .carry:visible').tap();
      assert.equal(await tab.evaluate(() => window.shared.url), star + '#install');
      await end();
    });

    it('that is light on a phone, and in which nothing jumps', async () => {
      const context = await browser.newContext(HAND), tab = await context.newPage(), asked = new Map();
      await context.addInitScript(() => { window.jumped = 0; new PerformanceObserver((list) => { for (const one of list.getEntries()) window.jumped += one.value; }).observe({ type: 'layout-shift', buffered: true }); });
      tab.on('response', async (response) => { asked.set(new URL(response.url()).pathname, gzipSync(await response.body().catch(() => '')).length); });
      await tab.goto(site.address + '/');
      await tab.locator('body.ready').waitFor({ timeout: 60000 });
      await tab.waitForTimeout(600);
      const panel = asked.get('/demo.html') / 1024, weight = [...asked.values()].reduce((sum, size) => sum + size, 0) / 1024 - panel;
      assert.ok(![...asked.keys()].some((name) => name.endsWith('.mp3')));
      assert.ok(weight < 300 && panel < 345, `${Math.round(weight)} KB, and ${Math.round(panel)} KB for the panel, which comes after it`);
      assert.deepEqual([...asked.keys()].filter((name) => /\/(apps|clock|music)\.webp$/.test(name)), [], 'no picture that is made for a wide screen');
      assert.ok(await tab.evaluate(() => window.jumped) < .02);
      await context.close();
    });
  });

  it('has one phone that follows the text', async () => {
    const { scene, until, demo, tab, end, press } = await visit();
    assert.equal(await demo('mac.playing'), false, 'nothing plays before somebody asks');
    assert.equal(await tab.locator('iframe').count(), 1);
    await scene('music');
    await until('page', 'music');
    await sign(tab, 'DJ');
    await scene('live');
    await until('mac.live.microphone', ['Meet']);
    await press('Mute');
    await until('mac.live.muted', true);
    await scene('tasks');
    await until('page', 'tasks');
    assert.deepEqual(await demo('mac.live.microphone'), [], 'the call has ended');
    await press('Tick one off');
    await sign(tab, '5 left');
    await scene('themes');
    await until('mac.data.push.dekko-theme.data.name', 'Tokyo Night');
    await scene('standby');
    await until('mac.locked', true);
    assert.equal(await demo('mac.data.push.dekko-theme.data'), false, 'a theme nobody picked is taken off again');
    await scene('phones');
    await until('mac.locked', false);
    await sign(tab, 'Yours');
    assert.equal(await tab.evaluate(() => [...document.querySelectorAll('#bodies i')].filter((node) => getComputedStyle(node).visibility === 'visible').length), 1, 'never two phones');
    assert.deepEqual(await demo('problems'), []);
    await end();
  });

  it('says on the wall what the phone opens', async () => {
    const { tab, scene, press, demo, end } = await visit(), running = () => demo('mac.data.push.dekko-running.data');
    await scene('shortcuts');
    await rest(tab);
    await tab.mouse.click(...await onGlass(tab, 90, 70));
    await sign(tab, 'WhatsApp');
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow.demo.mac.data.push['dekko-running'].data.includes('whatsapp'));      // its dot is on
    await press('Open Figma');
    await sign(tab, 'Figma');
    await press('Quit Figma');
    await sign(tab, 'Operator');
    await tab.waitForFunction(() => !document.getElementById('demo').contentWindow.demo.mac.data.push['dekko-running'].data.includes('figma'));
    assert.deepEqual(await running(), ['whatsapp']);
    await press('Run a command');
    await sign(tab, 'Published');
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
    await end();
  });

  it('lets a finger tap and swipe the phone', async () => {
    const { tab, until, demo, end } = await visit('/tour/', HAND);
    await rest(tab);
    const touch = await tab.context().newCDPSession(tab), finger = async (...spots) => {
      const sent = [], began = Date.now();      // a finger does not wait for the page to keep up, and keeps to the clock: what takes too long is no swipe
      for (const [i, [x, y]] of spots.entries()) { sent.push(touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] })); await new Promise((done) => setTimeout(done, began + 30 * (i + 1) - Date.now())); }
      await Promise.all([...sent, touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]);
    };
    await finger(await onGlass(tab, 90, 70));
    await sign(tab, 'WhatsApp');
    await finger(...await Promise.all([600, 540, 480, 400, 320, 240, 180].map((x) => onGlass(tab, x, 230))));
    await until('page', 'music');
    assert.equal(await tab.evaluate(() => scrollY), 0, 'the website stays where it is');
    assert.deepEqual(await demo('problems'), []);
    await end();
  });

  it('plays what the phone plays, as loud as the phone says', async () => {
    const { tab, run, heard, scene, press, end } = await visit();
    assert.equal(await tab.evaluate(() => sound.state.heard), false, 'quiet until somebody asks');
    await scene('music');
    await press('Play the song');
    await heard({ heard: true, song: 0, volume: .42 ** 1.7 });
    await run('next');
    await heard({ heard: true, song: 1 });
    await run('volume', 80);
    await heard({ volume: .8 ** 1.7 });
    await run('mute');
    await heard({ volume: 0 });
    await press('Pause');
    await heard({ heard: false });
    await end();
  });

  it('is light on a phone: nothing that jumps, and no song before one comes near it', async () => {
    const context = await browser.newContext(HAND), tab = await context.newPage(), asked = new Map();
    context.setDefaultTimeout(60000);
    await context.addInitScript(() => { window.jumped = 0; new PerformanceObserver((list) => { for (const one of list.getEntries()) window.jumped += one.value; }).observe({ type: 'layout-shift', buffered: true }); });
    tab.on('response', async (response) => { if (response.url().startsWith(site.address)) asked.set(new URL(response.url()).pathname, gzipSync(await response.body().catch(() => '')).length); });
    await tab.goto(site.address + '/tour/');
    await tab.locator('body.ready').waitFor();
    await tab.waitForTimeout(600);
    const names = [...asked.keys()], weight = [...asked.values()].reduce((sum, size) => sum + size, 0) / 1024;
    assert.ok(!names.some((name) => name.endsWith('.mp3')), names.join());
    assert.ok(weight < 585, `${Math.round(weight)} KB`);
    assert.ok(await tab.evaluate(() => window.jumped) < .03);
    await Promise.all([tab.waitForResponse(/tide\.mp3$/), tab.evaluate(() => scrollTo({ top: document.querySelector('[data-act="music"]').offsetTop + 60, behavior: 'instant' }))]);
    await context.close();
  });

  it('leaves the picture alone while a finger scrolls, and lays nothing over it that a phone has to mix again', async () => {
    const { tab, scene, end } = await visit('/tour/', HAND);
    await scene('music');
    await rest(tab);
    await tab.waitForTimeout(1500);      // the light in the room has come on
    const { still, across } = await tab.evaluate(async () => {
      let written = 0;
      const watch = new MutationObserver((list) => { written += list.length; }), stage = document.getElementById('stage'), act = document.querySelector('[data-act="music"]'), top = act.offsetTop, frames = async (n) => { while (n--) await new Promise(requestAnimationFrame); };
      watch.observe(stage, { attributes: true, childList: true, subtree: true });
      for (let y = 8; y < act.offsetHeight * .3; y += 12) { scrollTo({ top: top + y, behavior: 'instant' }); await frames(1); }
      const still = written;
      scrollTo({ top: document.querySelector('[data-act="tasks"]').offsetTop + 8, behavior: 'instant' });
      while (!written) await frames(1);
      return { still, across: written };
    });
    assert.equal(still, 0, 'within one act only the text moves');
    assert.ok(across > 0, 'the next act changes the picture, so the count above counts');
    for (const name of ['top', 'music', 'live', 'phones']) {
      await scene(name);
      assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('body > *, #stage, #stage *')].filter((node) => {
        const box = node.getBoundingClientRect(), look = getComputedStyle(node);
        return box.width * box.height > innerWidth * innerHeight * .3 && look.visibility === 'visible' && look.display !== 'none'
          && (look.mixBlendMode !== 'normal' || look.filter !== 'none' || (look.backdropFilter || 'none') !== 'none' || (look.maskImage || 'none') !== 'none' || look.backgroundAttachment.includes('fixed'));
      }).map((node) => node.id || node.className || node.localName)), [], name);
    }
    await end();
  });

  it('scrolls under a finger that lands on the phone, and stands still while the address bar folds away', async () => {
    const { tab, end } = await visit('/tour/', HAND);
    await rest(tab);
    const touch = await tab.context().newCDPSession(tab), [x, y] = await onGlass(tab, 390, 250), sent = [];
    for (let i = 0; i < 10; i++) { sent.push(touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y: y - i * 24 }] })); await tab.waitForTimeout(16); }
    await Promise.all([...sent, touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]);
    await tab.waitForFunction(() => scrollY > 150);
    await rest(tab);      // a page that still glides does not stay at its top
    await tab.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const place = () => tab.evaluate(() => { const box = document.getElementById('phone').getBoundingClientRect(); return [box.x, box.y, box.width].map(Math.round); });
    await tab.setViewportSize({ width: 390, height: 788 });      // with the bar: this is what 100svh is, always
    await rest(tab);
    const small = await place();
    await touch.send('Emulation.setSmallViewportHeightDifferenceOverride', { difference: 56 });
    await tab.setViewportSize({ width: 390, height: 844 });      // and without it
    await rest(tab);
    assert.equal(await tab.evaluate(() => innerHeight), 844);
    assert.deepEqual(await place(), small);
    await end();
  });

  it('gives a finger 44 pixels for everything it can press', async () => {
    for (const page of ['/', '/tour/', '/overview/', '/features/', '/guides/stream-deck/', '/phones/', '/cv/']) {
      const { tab, end } = await visit(page, HAND);
      assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('a, button, input, select, summary')].filter((node) => {
        const box = node.getBoundingClientRect(), inText = node.localName === 'a' && getComputedStyle(node).display === 'inline' && node.closest('p, li, dd');
        return box.width && !inText && Math.round(box.height) < 44;
      }).map((node) => `${node.textContent.trim().slice(0, 20) || node.id} ${Math.round(node.getBoundingClientRect().height)}`)), [], page);
      await end();
    }
  });

  it('has a short page, too: one phone at a time, nothing that jumps, and little to load', async () => {
    const context = await browser.newContext(HAND), tab = await context.newPage(), asked = new Map();
    await context.addInitScript(() => { window.jumped = 0; new PerformanceObserver((list) => { for (const one of list.getEntries()) window.jumped += one.value; }).observe({ type: 'layout-shift', buffered: true }); });
    tab.on('response', async (response) => { asked.set(new URL(response.url()).pathname, gzipSync(await response.body().catch(() => '')).length); });
    await tab.goto(site.address + '/overview/');
    await tab.waitForTimeout(600);
    const weight = [...asked.values()].reduce((sum, size) => sum + size, 0) / 1024;
    assert.ok(weight < 300, `${Math.round(weight)} KB`);      // 239, and 52 more where a slow start fetches the wide picture, too
    assert.equal(await tab.locator('iframe').count(), 0);
    const seen = await tab.evaluate(async () => {
      let most = 0;
      for (let y = 0; y < document.documentElement.scrollHeight; y += 200) {
        scrollTo({ top: y, behavior: 'instant' }); await new Promise((done) => setTimeout(done, 40));
        most = Math.max(most, [...document.querySelectorAll('.morning img, .evening img')].filter((node) => { const box = node.getBoundingClientRect(); return box.bottom > 0 && box.top < innerHeight; }).length);
      }
      return most;
    });
    assert.equal(seen, 1);
    assert.ok(await tab.evaluate(() => window.jumped) < .01);
    await context.close();
  });

  it('gives a phone no command to copy, but a way to take the page to the computer', async () => {
    const { tab, scene, end } = await visit('/tour/', HAND);
    await tab.evaluate(() => { navigator.share = async (what) => { window.shared = what; }; });
    await scene('install');
    assert.equal(await tab.locator('#line').isVisible(), false);
    await tab.getByRole('button', { name: 'Send it to my computer' }).tap();
    assert.equal(await tab.evaluate(() => window.shared.url), 'https://github.com/Aryan-Techie/phonebox-dekko#install');
    assert.ok(await tab.getByRole('link', { name: 'star it on GitHub', exact: true }).isVisible());
    await tab.setViewportSize({ width: 1200, height: 800 });      // a tablet wide enough to be read beside the computer keeps the command
    assert.deepEqual([await tab.locator('#line').isVisible(), await tab.locator('#carry').isVisible()], [true, false]);
    assert.equal(await tab.getByRole('link', { name: 'star it on GitHub', exact: true }).isVisible(), false);
    await end();
  });

  it('knows which phone you have', async () => {
    const { tab, scene, end } = await visit();
    await scene('phones');
    await tab.getByRole('searchbox').fill('galaxy');
    await tab.locator('#fits button').nth(3).waitFor();
    await tab.getByRole('searchbox').fill('samsung s5');
    await tab.keyboard.press('Enter');
    await tab.getByRole('link', { name: 'More about the Galaxy S5' }).waitFor();
    await sign(tab, 'Galaxy S5');
    await tab.getByRole('searchbox').fill('no such phone');
    await tab.getByText('Android 5, iOS 15.4 and anything newer will do').waitFor();
    await tab.getByRole('searchbox').fill('iPhone 6');
    await tab.getByText('It begins with the iPhone 6s').waitFor();
    await tab.getByRole('searchbox').fill('ipad 9');
    await tab.getByRole('button', { name: 'iPad 9', exact: true }).waitFor();
    await tab.getByRole('searchbox').fill('');
    await tab.getByRole('link', { name: 'See all phones' }).waitFor();
    await end();

    const list = await visit('/phones/?q=pixel');
    assert.ok(await list.tab.locator('#all li:visible').count() < 20);
    assert.ok(await list.tab.locator('#told a').first().isVisible());
    await list.tab.getByRole('searchbox').fill('fairphone 2');
    await list.tab.keyboard.press('Enter');
    await list.tab.waitForURL('**/phones/fairphone-2/');
    await list.tab.locator('body.ready').waitFor();
    assert.equal(await list.tab.locator('iframe').count(), 1);
    await list.tab.mouse.click(...await onGlass(list.tab, 90, 70));      // the photo of its opening works, too
    await list.until('mac.data.push.dekko-running.data', ['whatsapp']);
    await list.end();
  });

  it('writes a CV for an old phone, as a picture to keep', async () => {
    const { tab, press, end } = await visit('/cv/?phone=galaxy-s8', { ...WIDE, acceptDownloads: true }), says = (text) => tab.waitForFunction((part) => cv.said.includes(part), text);
    await says('The CV of my Galaxy S8. Born 2017.');
    await says('Open to work. Looking for a desk job. Can start today. Since 2020: drawer.');
    await press('Touch panel on my desk');
    await says(`Since ${new Date().getFullYear()}: touch panel.`);
    await tab.locator('input[name="q"]').fill('pixel 4a');
    await press('Pixel 4a');
    await tab.locator('input[name="called"]').fill('Ginger');
    await says('The CV of Ginger, my Pixel 4a. Born 2020.');
    await tab.locator('select[name="to"]').selectOption(String(new Date().getFullYear()));      // still in use: it never saw the drawer
    await tab.waitForFunction(() => !cv.said.includes('drawer'));
    await tab.locator('select[name="to"]').selectOption('2021');
    await says('2020 to 2021: my phone. A year without a day off.');
    for (const one of ['Cracked, still works', 'Never wore a case']) await press(one);
    await tab.locator('input[name="own"]').fill('Saw the sea');
    await says('Been through: Cracked, still works; Never wore a case; Saw the sea.');      // three, and the first one made room
    assert.equal(await tab.locator('#marks [aria-pressed="true"]').count(), 2);
    await tab.waitForFunction(() => document.getElementById('paper').alt === cv.said);
    const [file] = await Promise.all([tab.waitForEvent('download'), press('Save the picture')]), picture = readFileSync(await file.path());
    assert.equal(file.suggestedFilename(), 'cv-pixel-4a.png');
    assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [1080, 1350]);
    await tab.locator('input[name="q"]').fill('nokia 3310');
    await tab.getByText('Take one that looks like yours').waitFor();
    await end();
  });

  it('turns the phone that opens it into the panel, until it goes back', async () => {
    const { tab, demo, until, heard, end } = await visit('/try/', HAND), said = (text) => tab.waitForFunction((wanted) => document.getElementById('note').textContent === wanted, text);
    assert.equal(await tab.locator('#code').isVisible(), false, 'a phone needs no code');
    for (let i = 0; i < 2; i++) {      // it can be started again
      await tab.locator('#start').tap();
      await tab.locator('#panel.on').waitFor();
      assert.deepEqual(await tab.locator('#demo').boundingBox(), { x: 0, y: 0, width: 390, height: 844 });
      await tab.frameLocator('#demo').frameLocator('iframe[name="shortcuts"]').getByText('Figma', { exact: true }).tap();
      await said('Figma opens on your computer');
      assert.deepEqual(await demo('runs'), ['dekko-open-figma']);
      await tab.evaluate(() => document.getElementById('demo').contentWindow.demo.mac.run('play'));
      await heard({ heard: true, song: 0 });
      await until('mac.playing', true);
      await tab.goBack();
      await tab.locator('#panel').waitFor({ state: 'hidden' });
      await heard({ heard: false });
      assert.equal(new URL(tab.url()).pathname, '/try/');
      assert.equal(await tab.locator('iframe').count(), 0);
    }
    await end();
  });

  it('shows a computer the code for the phone', async () => {
    const { tab, end } = await visit('/try/');
    assert.ok(await tab.locator('#code').isVisible());
    assert.equal(await tab.locator('#start').isVisible(), false);
    await end();
  });

  it('plays its songs on the page of features, too', async () => {
    const { tab, run, heard, end } = await visit('/features/');
    await tab.locator('body.ready').waitFor();
    await tab.mouse.click(5, 300);
    await run('play');
    await heard({ heard: true, song: 0 });
    await end();
  });

  it('has a phone beside the list of features that shows what one reads', async () => {
    const { tab, until, end } = await visit('/features/');
    const read = (id) => tab.evaluate((name) => document.getElementById(name).scrollIntoView({ block: 'center', behavior: 'instant' }), id);
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow?.demo);
    await read('live');
    await until('mac.live.microphone', ['Meet']);
    await read('tasks');
    await until('page', 'tasks');
    await read('stopwatch');
    await until('page', 'stopwatch');
    await until('mac.watch.state', 'running');
    await read('standby');
    await until('mac.locked', true);
    await until('mac.watch.state', 'idle');
    await read('themes');
    await until('mac.locked', false);
    await end();
  });

  it('moves less for those who ask for it', async () => {
    const { tab, scene, end } = await visit('/tour/', { ...WIDE, reducedMotion: 'reduce' }), where = () => tab.evaluate(() => document.getElementById('phone').style.transform);
    await scene('music');
    const first = await where();
    await tab.waitForTimeout(400);
    assert.equal(await where(), first, 'it is there at once');
    await end();
  });

  it('is a page without a script, too', async () => {
    const context = await browser.newContext({ ...WIDE, javaScriptEnabled: false }), tab = await context.newPage();
    for (const page of ['/', '/tour/', '/guides/stream-deck/', '/phones/pixel-4a/']) {
      await tab.goto(site.address + page);
      assert.ok(await tab.getByRole('heading', { level: 1 }).isVisible(), page);
      assert.ok(await tab.getByRole('heading', { level: 2 }).nth(1).isVisible(), page);
    }
    await context.close();
  });

  it('covers no words, whatever the window', async () => {
    await Promise.all([[1440, 900], [1280, 640], [820, 1180, true], [390, 844, true], [360, 640, true], [844, 390, true], [2560, 1080]].map(async ([width, height, touch]) => {
      const { tab, scene, end } = await visit('/tour/', { viewport: { width, height }, hasTouch: touch, isMobile: touch });
      for (const name of await tab.evaluate(() => [...document.querySelectorAll('[data-act]')].map((node) => node.dataset.act))) {
        await scene(name);
        await rest(tab);
        const spots = await Promise.all([[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => tab.evaluate(([u, v]) => { const phone = document.getElementById('phone'), p = new DOMMatrix(getComputedStyle(phone).transform).transformPoint(new DOMPoint(u * phone.offsetWidth, v * phone.offsetHeight)); return [p.x / p.w, p.y / p.w]; }, [x, y])));
        const covered = await tab.evaluate(([id, quad]) => {
          const head = document.getElementById('head').getBoundingClientRect(), inside = (x, y) => quad.every(([ax, ay], i) => { const [bx, by] = quad[(i + 1) % 4]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0; });
          return [...document.querySelectorAll(`[data-act="${id}"] :is(h2, p:not(.acts), a, button, input)`)].filter((node) => {
            const box = node.getBoundingClientRect();
            if (!box.width || !node.textContent.trim() && node.localName !== 'input') return false;
            const points = [0, .25, .5, .75, 1].flatMap((u) => [0, .5, 1].map((v) => [box.left + box.width * u, box.top + box.height * v]));
            return box.right > innerWidth + 1 || box.left < 0 || box.bottom > innerHeight + 1 || box.top < head.bottom - 8 || points.some(([x, y]) => inside(x, y));
          }).map((node) => node.textContent.trim().slice(0, 30));
        }, [name, spots]);
        assert.deepEqual(covered, [], `${width}x${height}, ${name}`);
      }
      await end();
    }));
  });

  it('has pages that lead to pages, and tells search engines the truth', () => {
    const idsOf = (page) => new Set([...readFileSync(`${site.folder}${page}index.html`, 'utf8').matchAll(/id="([^"]+)"/g)].map((found) => found[1])), known = new Map(), titles = new Map();
    assert.ok(pages.length > 100, `${pages.length} pages`);
    for (const page of [...pages, '/404.html']) {
      const text = readFileSync(site.folder + (page.endsWith('.html') ? page : page + 'index.html'), 'utf8'), one = (pattern) => text.match(pattern)?.[1];
      assert.doesNotMatch(text, /\{\w+\}|<!-- /, page + ' has nothing left to fill in');
      assert.equal(text.match(/<h1/g)?.length, 1, page + ' has one heading of the first order');
      const title = one(/<title>([^<]+)/), about = one(/name="description" content="([^"]+)/);
      assert.ok(title.length <= 75, `${page}: "${title}" is too long`);
      assert.ok(about.length > 40 && about.length < 260, `${page}: description of ${about.length}`);
      assert.ok(!titles.has(title), `${page} and ${titles.get(title)} have the same title`);
      titles.set(title, page);
      if (page !== '/404.html') assert.ok(one(/rel="canonical" href="([^"]+)/).endsWith('.in' + page), page);
      assert.ok(existsSync(site.folder + one(/property="og:image" content="https:\/\/[^/]+\/([^"]+)/)), page + ': its picture is there');
      for (const [, data] of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) assert.ok(JSON.parse(data)['@context'], page);
      assert.doesNotMatch(text.replace(/<(script|style)[\s\S]*?<\/\1>/g, ''), /—/, page);
      for (const [, link] of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (/^(https:|data:|mailto:)/.test(link)) continue;
        const [to, part] = link.replace(/\?.*(?=#|$)/, '').split('#'), target = to || page;
        assert.ok(target.startsWith('/'), `${page}: ${link} must start at the root`);
        assert.ok(existsSync(site.folder + target.replace(/^\//, '')), `${page}: ${link}`);
        if (part && target.endsWith('/')) { if (!known.has(target)) known.set(target, idsOf(target.slice(1))); assert.ok(known.get(target).has(part), `${page}: ${link}`); }
      }
    }
    const count = (folder) => readdirSync(site.folder + folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length;
    assert.equal(pages.filter((page) => /^\/phones\/./.test(page)).length, count('phones'));
    const feed = readFileSync(site.folder + 'feed.xml', 'utf8');
    assert.equal(feed.match(/<entry>/g).length, count('guides') + count('blog'));
    const newestFirst = [...feed.matchAll(/<link href="[^"]*\/blog\/dekko-1-(\d+)\/"\/>/g)].map(([, version]) => Number(version));
    assert.ok(newestFirst.length > 4 && newestFirst.every((version, i) => !i || version <= newestFirst[i - 1]), `newest first: ${newestFirst}`);
  });

  it('fits a phone on every page, and asks nobody else for anything', async () => {
    const queue = [...pages.filter((page) => !/^\/phones\/./.test(page)), '/phones/galaxy-s8/', '/phones/galaxy-tab-a-10-1-2019/', '/phones/moto-g-2013/', '/nothing-here/'];
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (queue.length) {
        const page = queue.shift(), { tab, wrong, end } = await visit(page, { ...HAND, viewport: { width: 360, height: 740 } });
        await tab.waitForTimeout(500);
        assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page + ': nothing sticks out');
        if (page === '/nothing-here/') { assert.ok(await tab.getByRole('heading', { level: 1 }).isVisible()); wrong.splice(0); }
        await end();
      }
    }));
  });
});
