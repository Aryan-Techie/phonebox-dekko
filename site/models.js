// The phones: real ones, with the sizes their makers gave them. phones.js is made from phones.json when the site is built.
import PHONES from './phones.js';

export { PHONES };
const ROUND = { Sony: 5, HTC: 9, Motorola: 9, Nokia: 9, LG: 10, Samsung: 12, OnePlus: 12, Fairphone: 8, Razer: 4, Essential: 9 };
const LENS = { corner: 0, 'pill-corner': 1, centre: 2, 'centre-stack': 2, 'square-corner': 3, bar: 4 };

const light = (hex) => [1, 3, 5].reduce((sum, at, i) => sum + parseInt(hex.slice(at, at + 2), 16) / 255 * [.3, .59, .11][i], 0);

/** The glass of a phone in millimetres, from its diagonal and its pixels. */
export function glass({ screen, pixels: [a, b] }) { const k = screen * 25.4 / Math.hypot(a, b); return [a * k, b * k]; }

/** What the engine draws: name, year, body, screen, what is cut out of it, colour, back. In millimetres from the middle. */
export function drawn(phone, colour = 0) {
  const [w, h, d] = phone.size, [sw, sh] = glass(phone), long = sh / sw > 1.95, tablet = phone.kind === 'tablet';
  const apple = phone.maker === 'Apple', r = tablet ? 9 : apple ? (long ? 11 : 9.5) : ROUND[phone.maker] || 11, middle = phone.key === 'none' && long ? Math.min(.9, (h - sh) / 4) : 0, top = middle + sh / 2;
  let kind = 0, a = 0, b = 0;
  if (phone.front.startsWith('hole')) { kind = 1; a = { 'hole-left': -1, 'hole-right': 1 }[phone.front] * (sw / 2 - 6.2) || 0; b = top - 5; }
  if (phone.front === 'notch') { kind = 2; a = apple ? 17 : 12; b = apple ? 5 : 4.4; }
  if (phone.front === 'drop') { kind = 2; a = 3.6; b = 4.6; }
  if (phone.key !== 'none') { kind = phone.key === 'round' ? 4 : 3; }
  const shiny = phone.year > 2017 && !['mi-a2', 'moto-g6'].includes(phone.id) || ['galaxy-s6', 'galaxy-s7', 'galaxy-s8', 'galaxy-note-8', 'lg-g6', 'lg-v30', 'htc-u11', 'honor-8', 'xperia-z', 'xperia-z3', 'essential-phone'].includes(phone.id);
  const white = (phone.year < 2017 || apple && phone.year < 2021 && phone.id !== 'iphone-se-2') && phone.key !== 'none' && light(phone.colours[colour][1]) > .62;      // some had a face as light as their back
  return [phone.name, phone.year, w, h, d, Math.min(r, w / 4), sw, sh, long ? Math.min(6.5, r - 2) : .3, middle, kind, a, b, phone.colours[colour][1], (LENS[phone.lens] ?? 0) + (phone.touch === 'back' ? 8 : 0), shiny ? .07 : .42, white ? '#e9e8e4' : '#050506'];
}
export const phone = (id) => PHONES.find((one) => one.id === id);

// Who stands in the crowd, and in which of its colours. All of them are different
const CROWD = ['moto-g-2013 0', 'huawei-p10 3', 'pixel-3 2', 'galaxy-s5 2', 'oneplus-one 1', 'iphone-6s 3', 'galaxy-s7 1', 'pixel 2', 'galaxy-s8 1', 'nexus-5 2', 'iphone-7 0', 'pixel-4 2', 'oneplus-5t 0', 'mi-9 1', 'iphone-x 1', 'htc-one-m7 1',
  'oneplus-6 3', 'oppo-f9 2', 'redmi-note-7 1', 'nexus-5x 2', 'pixel-4a 0', 'galaxy-s9 3', 'nokia-8 3', 'pixel-2 1', 'htc-u11 1', 'galaxy-a50 3', 'lg-g3 4', 'iphone-xr 3', 'redmi-note-9 0', 'galaxy-note-9 1', 'xperia-xz2 2', 'galaxy-s21 0',
  'fairphone-2 3', 'iphone-8-plus 3', 'huawei-p20 3', 'pixel-6 1', 'iphone-se-1 2', 'xperia-z3 2', 'galaxy-s10 2', 'lg-g7-thinq 3', 'galaxy-note-10 0', 'realme-3-pro 1', 'iphone-8 2', 'iphone-11 3', 'poco-x3-nfc 1', 'nexus-6p 0', 'iphone-12-mini 2', 'iphone-13-mini 3'];
/** Their ids, in the order in which they stand. */
export const NAMES = CROWD.map((one) => one.split(' ')[0]);
export const MODELS = CROWD.map((one) => { const [id, colour] = one.split(' '); return drawn(phone(id), +colour); });
