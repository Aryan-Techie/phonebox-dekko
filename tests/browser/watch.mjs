// What the tests of the stopwatch and of the timer have in common. Here demo/mac.js is the computer that keeps the time.
import { until } from './deck.mjs';

export const MINUTE = 60e3, HOUR = 60 * MINUTE;
export const NOON = '2026-09-15T12:09:00';      // a Tuesday

/** The computer says that this is so now. `ago`: ms since the time began to run. */
export const tell = (deck, change, ago) => deck.tab.evaluate(([more, ms]) => {
  const { mac } = window.demo;
  Object.assign(mac.watch, { state: ms == null ? mac.watch.state : 'running', since: ms == null ? 0 : Date.now() - ms }, more);
  mac.tellWatch();
}, [change, ago]);
export const digits = (page) => page.locator('#digits').innerText();
export const reads = (page, pattern, what = 'the time ' + pattern) => until(async () => pattern.test(await digits(page)), what);
export const runs = (deck) => deck.state('runs');
export const text = (page, selector) => page.locator(selector).innerText();
/** A tap on one of the names. They are in a line that scrolls. */
export const pick = async (deck, page, selector, hold) => { await page.locator(selector).scrollIntoViewIfNeeded(); await deck.press(page, selector, hold); };
export const calm = (deck) => deck.wait(700);      // the page takes no second tap right after a change
export const isOn = (deck, name) => until(async () => (await deck.shown()) === name, name);
