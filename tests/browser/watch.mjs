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
/** A tap on one of the names, as '#line .chip[data-for="task:2"]'. If it is not among the few that stand there, it is in the list behind the three dots. */
export const pick = async (deck, page, selector, hold) => {
  const [, area, id] = selector.match(/^(#\w+) \.chip\[data-for="([^"]+)"\]$/);
  if (await page.locator(selector).count()) return deck.press(page, selector, hold);
  await deck.press(page, area + ' .chip.all');
  await until(() => page.locator('#all.show').count(), 'the list');
  await deck.wait(350);
  const row = `#all .choice[data-for="${id}"]`;
  await page.locator(row).scrollIntoViewIfNeeded();
  await deck.press(page, row, hold);
};
/** All of the names, from the list behind the three dots, or as they stand there if there is none. */
export const allNames = async (deck, page, area = '#line') => {
  const dots = page.locator(area + ' .chip.all');
  if (!await dots.count()) return page.locator(area + ' .chip:not(.new)').allInnerTexts();
  await deck.press(page, area + ' .chip.all');
  await until(() => page.locator('#all.show').count(), 'the list');
  const names = await page.locator('#all .choice:not(.new) .words').allInnerTexts();
  await deck.wait(350);
  await deck.tap(6, 180);
  await until(async () => !(await page.locator('#all.show').count()), 'the list is closed');
  await deck.wait(250);      // it fades
  return names;
};
export const calm = (deck) => deck.wait(700);      // the page takes no second tap right after a change
export const isOn = (deck, name) => until(async () => (await deck.shown()) === name, name);
