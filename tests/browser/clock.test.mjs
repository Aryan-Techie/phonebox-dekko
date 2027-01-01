// Standby in a file of its own (dekko.aroice.in/clock): what somebody gets who only presses Import in PhoneBox, without Dekko's helper.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { openBrowser } from './deck.mjs';
import { serveWebsite } from './website.mjs';

const HOUR = 3600e3, WEATHER = { current: { temperature_2m: 21, weather_code: 0, is_day: 1 }, daily: { temperature_2m_max: [24], temperature_2m_min: [12] },
  hourly: { time: Array.from({ length: 24 }, (_, i) => Date.now() + i * HOUR), temperature_2m: Array(24).fill(20), weather_code: Array(24).fill(3), is_day: Array(24).fill(1) } };

describe('The clock from a file', { concurrency: 3 }, () => {
  let browser, site;
  before(async () => { site = await serveWebsite('clock-test'); browser = await openBrowser({ flat: true }); });
  after(async () => { await browser?.close(); site?.close(); });

  /** The page /clock/, with what the visitor's browser says about itself. */
  async function visit(options = {}) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', ...options }), tab = await context.newPage(), wrong = [];
    tab.on('pageerror', (error) => wrong.push(String(error)));
    await tab.goto(site.address + '/clock/');
    await tab.locator('#file[href^="blob:"]').waitFor();
    return { tab, wrong, async file() {
      const [saved] = await Promise.all([tab.waitForEvent('download'), tab.locator('#file').click()]);
      return { name: saved.suggestedFilename(), ...JSON.parse(readFileSync(await saved.path(), 'utf8')) };
    }, async end() { assert.deepEqual(wrong, []); await context.close(); } };
  }

  /** What PhoneBox does with it: the page in a frame, with a bridge that knows nothing of Dekko. */
  async function open(html, { width = 873, height = 393, state = {}, weather = WEATHER } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true }), tab = await context.newPage(), wrong = [];
    tab.on('pageerror', (error) => wrong.push(String(error)));
    await tab.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%}</style><script>
      window.asked = []; const subs = {}, data = ${JSON.stringify({ state, weather, push: {} })};
      window.phonebox = { data, on(k, f) { (subs[k] = subs[k] || []).push(f); if (data[k]) f(data[k]); }, run(id) { asked.push('run ' + id); }, goto(id) { asked.push('goto ' + id); }, attention() {} };
      window.send = (k, v) => { data[k] = v; (subs[k] || []).forEach((f) => f(v)); };</script>` + html);
    return { tab, text: (id) => tab.locator('#' + id).innerText(), async end() { assert.deepEqual(wrong, []); await context.close(); } };
  }

  it('is a file PhoneBox can import: one page with one Custom HTML widget', async () => {
    const page = await visit(), file = await page.file();
    assert.equal(file.name, 'dekko-clock.json');
    assert.equal(file.phonebox, 'pages');
    assert.equal(file.pages.length, 1);
    const [{ title, widgets }] = file.pages;
    assert.equal(title, 'Standby');
    assert.deepEqual(widgets.map(({ type, x, y, w, h }) => [type, x, y, w, h]), [['html', 0, 0, 12, 6]]);
    assert.match(widgets[0].options.html, /^<!-- [^>]*github\.com\/Aryan-Techie\/phonebox-dekko/, 'says where it comes from');
    await page.end();
  });

  it('takes language, clock and degrees from the visitor, and they can choose others', async () => {
    const american = await visit({ locale: 'en-US' }), said = async (page) => JSON.parse(/const CONFIG = (.*);/.exec((await page.file()).pages[0].widgets[0].options.html)[1]);
    let config = await said(american);
    assert.deepEqual([config.locale, config.clock24, config.fahrenheit], ['en-US', false, true]);
    await american.tab.getByLabel('Clock').selectOption('24');
    await american.tab.getByLabel('Weather in').selectOption('c');
    await american.tab.getByLabel('Language').selectOption('pt-BR');
    await american.tab.waitForFunction(() => document.getElementById('preview').srcdoc.includes('"locale": "pt-BR"'));
    config = await said(american);
    assert.deepEqual([config.locale, config.clock24, config.fahrenheit], ['pt-BR', true, false]);
    await american.end();
    const german = await visit();
    config = await said(german);
    assert.deepEqual([config.locale, config.clock24, config.fahrenheit], ['en-GB', true, false], 'English words with the days as in Britain');
    await german.end();
  });

  it('works without the helper: time, weather, month, and a song that plays', async () => {
    const page = await visit(), { pages } = await page.file(), clock = await open(pages[0].widgets[0].options.html);
    assert.match(await clock.text('time'), /^\d\d:\d\d$/);
    assert.match(await clock.text('weather-chip'), /21°\s*Clear/);
    assert.equal(await clock.tab.locator('#meeting').isVisible(), false);
    assert.equal(await clock.tab.locator('#calendars').innerText().then((text) => text.includes(String(new Date().getFullYear()))), true, 'the month, where Dekko has the meetings');
    await clock.tab.evaluate(() => send('state', { media: { title: 'Slow Tide', artist: 'The Quiet Meridian', playing: true, posMs: 1000, durMs: 200000 } }));
    await clock.tab.locator('#extras.has-music').waitFor({ timeout: 4000 });
    assert.equal(await clock.text('song-title'), 'Slow Tide');
    await clock.tab.locator('#quote').tap();
    assert.deepEqual(await clock.tab.evaluate(() => asked), [], 'there is no Music page to open, and nothing to run');
    await clock.tab.evaluate(() => send('state', { media: { title: 'A film', playing: true } }));
    await clock.tab.locator('#extras:not(.has-music)').waitFor({ timeout: 9000 });
    await clock.end(); await page.end();
  });

  it('starts the week as the visitor’s country does', async () => {
    for (const [locale, names] of [['en-US', 'SMTWTFS'], ['en-GB', 'MTWTFSS'], ['pt-BR', 'DSTQQSS']]) {
      const page = await visit({ locale }), { pages } = await page.file(), clock = await open(pages[0].widgets[0].options.html);
      assert.equal((await clock.tab.locator('.month b').allInnerTexts()).join(''), names, locale);
      const under = await clock.tab.evaluate(() => { const box = document.querySelector('.month .now').getBoundingClientRect(), middle = box.left + box.width / 2; return [...document.querySelectorAll('.month b')].findIndex((name) => { const one = name.getBoundingClientRect(); return Math.abs(one.left + one.width / 2 - middle) < 3; }); });
      const first = { 'en-GB': 1 }[locale] ?? 0;
      assert.equal(under, (new Date().getDay() - first + 7) % 7, `${locale}: today stands under its day`);
      assert.match(await clock.tab.locator('#progress').evaluate((node) => node.textContent), new RegExp(`(Day|Dia) ${(new Date().getDay() - first + 7) % 7 + 1} (of|de) 7`), `${locale}: and the ring counts from the same day`);
      await clock.end(); await page.end();
    }
  });

  it('fits every screen, lying and standing', async () => {
    const page = await visit(), { pages } = await page.file(), html = pages[0].widgets[0].options.html;
    await Promise.all([[568, 320], [320, 568], [873, 393], [393, 873], [1194, 834], [834, 1194]].map(async ([width, height]) => {
      const clock = await open(html, { width, height });
      const over = await clock.tab.evaluate(() => [...document.querySelectorAll('.card, #time, #date')].map((node) => [node.id, node.getBoundingClientRect()]).filter(([, box]) => box.left < -5 || box.top < -5 || box.right > innerWidth + 5 || box.bottom > innerHeight + 5).map(([id]) => id));
      assert.deepEqual(over, [], `${width} x ${height}`);
      await clock.end();
    }));
    await page.end();
  });
});
