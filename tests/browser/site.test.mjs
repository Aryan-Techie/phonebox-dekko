// The website: a crowd of phones that follows the text, the phone that works in front of it, and every page and link.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { openBrowser } from './deck.mjs';
import { serveWebsite } from './website.mjs';

const WIDE = { viewport: { width: 1440, height: 900 } }, HAND = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const NO_WEBGL = () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind.startsWith('webgl') ? null : get.call(this, kind, ...more); }; };

describe('The website', { concurrency: 3 }, () => {
  let browser, site, pages;
  before(async () => {
    site = await serveWebsite('site-test');
    pages = [...readFileSync(site.folder + 'sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map((found) => found[1]);
    browser = await openBrowser({ gpu: true });
  });
  after(async () => { await browser?.close(); site?.close(); });

  /** A page, a look at what its phone does, and everything that went wrong. Most run without WebGL, which is quicker where there is no graphics card. */
  async function visit(page = '/', options = WIDE, { webgl = false } = {}) {
    const context = await browser.newContext(options), tab = await context.newPage(), wrong = [];
    context.setDefaultTimeout(60000);
    tab.on('pageerror', (error) => wrong.push(String(error)));
    tab.on('response', (response) => { if (!/^(data|blob):/.test(response.url()) && (!response.url().startsWith(site.address) || response.status() >= 400)) wrong.push(`${response.status()} ${response.url()}`); });
    if (!webgl) await context.addInitScript(NO_WEBGL);
    await tab.goto(site.address + page);
    if (/^\/(#.*)?$/.test(page)) await tab.locator('body.ready').waitFor();
    return {
      tab, wrong,
      demo: (path) => tab.evaluate((name) => name.split('.').reduce((value, key) => value[key], document.getElementById('demo').contentWindow.demo), path),
      run: (id, value) => tab.evaluate(([what, how]) => document.getElementById('demo').contentWindow.demo.mac.run(what, how), [id, value]),
      until: (path, wanted) => tab.waitForFunction(([name, value]) => JSON.stringify(name.split('.').reduce((from, key) => from[key], document.getElementById('demo').contentWindow.demo)) === JSON.stringify(value), [path, wanted], { timeout: 20000 }),
      scene: async (name) => { await tab.evaluate((id) => { const node = document.querySelector(`[data-scene="${id}"]`); scrollTo({ top: node.offsetTop + Math.max(0, node.offsetHeight - innerHeight) * .4, behavior: 'instant' }); }, name); await tab.locator(`body[data-now="${name}"]`).waitFor(); },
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

  /** Until the phone that works and the crowd stand still, however slow the computer. */
  const rest = async (tab) => {
    await tab.waitForTimeout(700);
    await tab.evaluate(async () => {
      const seen = () => [stage.LIVE, 3, 20, 44].flatMap((i) => stage.crowd.spot(i, 0, 0, 0));
      for (let was = seen(), still = 0; still < 5;) {
        await new Promise((done) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), 70));
        const now = seen();
        still = now.some((v, i) => Math.abs(v - was[i]) >= 3) ? 0 : still + 1;
        was = now;
      }
    });
  };

  it('has a phone that follows the text, and a crowd that follows the phone', async () => {
    const { scene, until, demo, tab, end, press } = await visit();
    assert.equal(await demo('mac.playing'), false, 'nothing plays before somebody asks');
    await scene('music');
    await until('page', 'music');
    await scene('live');
    await until('mac.live.microphone', ['Meet']);
    await press('Mute');
    await until('mac.live.muted', true);
    await scene('tasks');
    await until('page', 'tasks');
    assert.deepEqual(await demo('mac.live.microphone'), [], 'the call has ended');
    await scene('themes');
    await until('mac.data.push.dekko-theme.data.name', 'Tokyo Night');
    await scene('standby');
    await until('mac.locked', true);
    assert.equal(await demo('mac.data.push.dekko-theme.data'), false, 'a theme nobody picked is taken off again');
    assert.equal(await tab.locator('body.dark').count(), 1);
    await scene('phones');
    await until('mac.locked', false);
    assert.deepEqual(await demo('problems'), []);
    await end();
  });

  it('opens on the page what the phone opens, and quits it', async () => {
    const { tab, demo, run, scene, end } = await visit(), running = () => demo('mac.data.push.dekko-running.data');
    await scene('shortcuts');
    await rest(tab);
    await tab.mouse.click(...await onGlass(tab, 90, 180));
    await tab.locator('.window[data-app="calendar"]').waitFor();
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow.demo.mac.data.push['dekko-running'].data.includes('calendar'));      // its dot is on
    assert.ok(await tab.evaluate(() => document.querySelector('.window').offsetHeight) < 500, 'as large as what is in it');
    await run('open-calendar');
    await tab.waitForFunction(() => document.querySelector('.window[data-app="calendar"]').hidden);
    assert.ok((await running()).includes('calendar'), 'out of the way, and still running');
    for (const name of ['messages', 'mail', 'notes', 'terminal', 'editor', 'calendar', 'photos', 'files', 'team-chat', 'music', 'charts', 'settings', 'browser', 'sketches', 'publish']) { await run('open-' + name); assert.equal(await tab.evaluate((app) => computer.isShown(app), name), true, name); }
    await tab.waitForTimeout(500);
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
    await run('close-calendar');
    await tab.waitForFunction(() => !document.querySelector('.window[data-app="calendar"]'));
    await tab.waitForFunction(() => !document.getElementById('demo').contentWindow.demo.mac.data.push['dekko-running'].data.includes('calendar'));
    await end();
  });

  it('lets a finger tap and swipe the phone', async () => {
    const { tab, until, demo, end } = await visit('/', HAND);
    await rest(tab);
    const touch = await tab.context().newCDPSession(tab), finger = async (...spots) => {
      const sent = [];      // a finger does not wait for the page to keep up
      for (const [i, [x, y]] of spots.entries()) { sent.push(touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] })); await tab.waitForTimeout(30); }
      await Promise.all([...sent, touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]);
    };
    await finger(await onGlass(tab, 90, 180));
    await tab.locator('.window[data-app="calendar"]').waitFor();
    await finger(...await Promise.all([600, 540, 480, 400, 320, 240, 180].map((x) => onGlass(tab, x, 230))));
    await until('page', 'music');
    assert.equal(await tab.evaluate(() => scrollY), 0, 'the website stays where it is');
    assert.deepEqual(await demo('problems'), []);
    await end();
  });

  it('has keys as large as phones, and names for them', async () => {
    const { tab, scene, end } = await visit();
    await scene('shortcuts');
    await rest(tab);
    const [x, y] = await tab.evaluate(async () => { const { keyOf } = await import('/shapes.js'); return stage.crowd.spot([...Array(48).keys()].find((i) => keyOf(i) === 2), 0, 0, 0); });
    await tab.mouse.click(x, y);
    await tab.locator('.window[data-app="notes"]').waitFor();
    await scene('phones');
    await rest(tab);
    const spot = await tab.evaluate(async () => { const { NAMES } = await import('/models.js'); return { id: NAMES[20], at: stage.crowd.spot(20, 0, 0, 0) }; });
    await tab.mouse.move(...spot.at);
    await tab.waitForFunction(() => /, 20\d\d$/.test(document.getElementById('tag').textContent));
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

  it('is light on a phone: small pictures, nothing that jumps, and no song before one comes near it', async () => {
    const context = await browser.newContext(HAND), tab = await context.newPage(), asked = new Map();
    context.setDefaultTimeout(60000);
    await context.addInitScript(NO_WEBGL);
    await context.addInitScript(() => { window.jumped = 0; new PerformanceObserver((list) => { for (const one of list.getEntries()) window.jumped += one.value; }).observe({ type: 'layout-shift', buffered: true }); });
    tab.on('response', async (response) => { if (response.url().startsWith(site.address)) asked.set(new URL(response.url()).pathname, gzipSync(await response.body().catch(() => '')).length); });
    await tab.goto(site.address);
    await tab.locator('body.ready').waitFor();
    await tab.waitForTimeout(600);
    const names = [...asked.keys()], weight = [...asked.values()].reduce((sum, size) => sum + size, 0) / 1024;
    assert.ok(names.includes('/media/crowd-small.webp') && !names.includes('/media/crowd.webp'), names.join());
    assert.ok(!names.some((name) => name.endsWith('.mp3')), names.join());
    assert.ok(weight < 520, `${Math.round(weight)} KB`);
    assert.ok(await tab.evaluate(() => window.jumped) < .03);
    await Promise.all([tab.waitForResponse(/tide\.mp3$/), tab.evaluate(() => scrollTo({ top: document.querySelector('[data-scene="music"]').offsetTop + 200, behavior: 'instant' }))]);
    await context.close();
  });

  it('gives a phone no command to copy, but a way to take the page to the computer', async () => {
    const { tab, scene, end } = await visit('/', HAND);
    await tab.evaluate(() => { navigator.share = async (what) => { window.shared = what; }; });
    await scene('install');
    assert.equal(await tab.locator('#line').isVisible(), false);
    await tab.getByRole('button', { name: 'Send it to my computer' }).tap();
    assert.equal(await tab.evaluate(() => window.shared.url), 'https://dekko.aroice.in/#install');
    await tab.setViewportSize({ width: 1200, height: 800 });      // a tablet wide enough to be read beside the computer keeps the command
    assert.deepEqual([await tab.locator('#line').isVisible(), await tab.locator('#carry').isVisible()], [true, false]);
    await end();
  });

  it('knows which phone you have', async () => {
    const { tab, scene, end } = await visit();
    await scene('phones');
    await tab.getByRole('searchbox').fill('galaxy');
    assert.equal(await tab.locator('#fits button').count(), 4);
    await tab.getByRole('searchbox').fill('samsung s5');
    await tab.keyboard.press('Enter');
    await tab.getByRole('link', { name: 'More about the Galaxy S5' }).waitFor();
    assert.equal(await tab.evaluate(() => document.getElementById('phone').style.width), '640px', 'the phone that works has the shape of the one that was picked');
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
    await list.tab.locator('#paint button').nth(1).click();
    assert.equal(await list.tab.locator('#paint button').nth(1).getAttribute('aria-pressed'), 'true');
    await list.end();
  });

  it('stands the phone up, and its pages with it', async () => {
    const glass = (tab) => tab.evaluate(() => { const phone = document.getElementById('phone'), inside = document.getElementById('demo').contentWindow; return [phone.offsetWidth, phone.offsetHeight, inside.innerWidth < inside.innerHeight]; });
    const { tab, scene, press, demo, until, end } = await visit();
    await scene('shortcuts');
    assert.deepEqual(await glass(tab), [780, 360, false]);
    await tab.evaluate(() => { const node = document.getElementById('upright'); scrollTo({ top: node.offsetTop + node.offsetHeight * .8 - innerHeight * .56, behavior: 'instant' }); });
    await tab.waitForFunction(() => document.getElementById('phone').classList.contains('stands'));
    await until('page', 'shortcuts');
    await tab.waitForFunction(() => document.getElementById('phone').classList.contains('notch'), null, { timeout: 20000 });      // it is an iPhone X here
    assert.deepEqual(await glass(tab), [360, 780, true]);
    await press('Turn it');
    await tab.waitForFunction(() => !document.getElementById('phone').classList.contains('stands'));
    await scene('themes');
    await tab.waitForFunction(() => !document.getElementById('phone').classList.contains('notch'), null, { timeout: 20000 });
    assert.deepEqual(await glass(tab), [780, 360, false]);
    assert.deepEqual(await demo('problems'), []);
    await end();

    const own = await visit('/phones/iphone-8/');
    await own.tab.locator('body.ready').waitFor();
    assert.deepEqual(await glass(own.tab), [640, 360, false]);
    await own.press('Stand it up');
    await own.tab.waitForFunction(() => document.getElementById('phone').classList.contains('stands'));
    assert.deepEqual(await glass(own.tab), [360, 640, true]);
    await own.press('Lay it down');
    await own.tab.waitForFunction(() => !document.getElementById('phone').classList.contains('stands'));
    await own.end();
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

  it('has a phone beside the list of features that shows what one reads', async () => {
    const { tab, until, end } = await visit('/features/');
    const read = (id) => tab.evaluate((name) => document.getElementById(name).scrollIntoView({ block: 'center', behavior: 'instant' }), id);
    await tab.waitForFunction(() => document.getElementById('demo').contentWindow?.demo);
    await read('live');
    await until('mac.live.microphone', ['Meet']);
    await read('tasks');
    await until('page', 'tasks');
    await read('standby');
    await until('mac.locked', true);
    await read('themes');
    await until('mac.locked', false);
    await end();
  });

  it('draws with WebGL, and again after the graphics card was gone', async () => {
    const { tab, end } = await visit('/guides/omarchy/', WIDE, { webgl: true });
    if (await tab.evaluate(() => stage.crowd.flat)) { console.log('no WebGL 2 in this browser'); await end(); return; }
    await tab.waitForTimeout(1500);
    assert.equal(await tab.evaluate(() => stage.crowd.gl.getError()), 0);
    await tab.evaluate(() => { window.card = stage.crowd.gl.getExtension('WEBGL_lose_context'); card.loseContext(); });
    await tab.waitForTimeout(300);
    await tab.evaluate(() => card.restoreContext());
    await tab.waitForTimeout(1500);
    assert.equal(await tab.evaluate(() => stage.crowd.gl.getError()), 0);
    await end();
  });

  it('moves less for those who ask for it', async () => {
    const { tab, scene, end } = await visit('/', { ...WIDE, reducedMotion: 'reduce' });
    await scene('privacy');
    await tab.waitForTimeout(250);
    const first = await tab.evaluate(() => stage.crowd.spot(3, 0, 0, 0)), later = await tab.waitForTimeout(400).then(() => tab.evaluate(() => stage.crowd.spot(3, 0, 0, 0)));
    assert.ok(Math.hypot(first[0] - later[0], first[1] - later[1]) < 12, 'it is there at once');
    await end();
  });

  it('covers no words, whatever the window', async () => {
    await Promise.all([[1440, 900], [1280, 640], [820, 1180, true], [390, 844, true], [360, 640, true], [844, 390, true]].map(async ([width, height, touch]) => {
      const { tab, end } = await visit('/', { viewport: { width, height }, hasTouch: touch, isMobile: touch });
      for (const name of await tab.evaluate(() => [...document.querySelectorAll('[data-scene]')].map((node) => node.dataset.scene))) {
        await tab.evaluate((id) => { const node = document.querySelector(`[data-scene="${id}"]`); scrollTo({ top: node.offsetTop + (id === 'top' ? 0 : 8), behavior: 'instant' }); }, name);
        await tab.locator(`body[data-now="${name}"]`).waitFor();
        await rest(tab);
        const covered = await tab.evaluate((id) => {
          const phone = document.getElementById('phone').getBoundingClientRect(), crowd = innerWidth < innerHeight ? [...Array(48).keys()].filter((i) => stage.crowd.table[i * 56 + 3] > .02).map((i) => stage.crowd.spot(i, 0, 0, 0)) : [];
          return [...document.querySelectorAll(`[data-scene="${id}"] :is(h1, h2, h3, p:not(.acts), a, button, input)`)].filter((node) => {
            const box = node.getBoundingClientRect();
            if (!box.width || box.top > innerHeight) return false;
            return box.right > innerWidth + 1 || (box.right > phone.left + 6 && box.left < phone.right - 6 && box.bottom > phone.top + 6 && box.top < phone.bottom - 6) || crowd.some(([x, y]) => x > box.left && x < box.right && y > box.top && y < box.bottom);
          }).map((node) => node.textContent.trim().slice(0, 30));
        }, name);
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
        if (/^(https:|data:)/.test(link)) continue;
        const [to, part] = link.replace(/\?.*(?=#|$)/, '').split('#'), target = to || page;
        assert.ok(target.startsWith('/') || page === '/', `${page}: ${link} must start at the root`);
        assert.ok(existsSync(site.folder + target.replace(/^\//, '')), `${page}: ${link}`);
        if (part && target.endsWith('/')) { if (!known.has(target)) known.set(target, idsOf(target.slice(1))); assert.ok(known.get(target).has(part), `${page}: ${link}`); }
      }
    }
    const count = (folder) => readdirSync(site.folder + folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length;
    assert.equal(pages.filter((page) => /^\/phones\/./.test(page)).length, count('phones'));
    const feed = readFileSync(site.folder + 'feed.xml', 'utf8');
    assert.equal(feed.match(/<entry>/g).length, count('guides') + count('blog'));
  });

  it('fits a phone on every page, and asks nobody else for anything', async () => {
    const queue = [...pages.filter((page) => !/^\/phones\/./.test(page)), '/phones/galaxy-s8/', '/phones/galaxy-tab-a-10-1-2019/', '/phones/moto-g-2013/', '/nothing-here/'].filter((page) => page !== '/');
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
