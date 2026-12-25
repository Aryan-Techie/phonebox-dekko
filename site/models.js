// The phones: real ones, with the sizes their makers gave them. phones.js is made from phones.json when the site is built.
import PHONES from './phones.js';

export { PHONES };
/** The glass of a phone in millimetres, from its diagonal and its pixels. */
export function glass({ screen, pixels: [a, b] }) { const k = screen * 25.4 / Math.hypot(a, b); return [a * k, b * k]; }
export const phone = (id) => PHONES.find((one) => one.id === id);
