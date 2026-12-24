// Finding a phone by what people type: "s8", "samsung galaxy s8", "note 4 redmi".
import { PHONES } from './models.js';

const plain = (text) => text.toLowerCase().replace(/[()]/g, ' ').replace(/(\d+)\s*(gb|g\b)/g, ' ').replace(/[^a-z0-9.+ ]+/g, ' ').trim();
const KNOWN = PHONES.map((phone, i) => ({ i, phone, words: plain(`${phone.whole} ${phone.year}`).split(/\s+/), joined: plain(phone.whole).replace(/\s+/g, '') }));

/** The places in PHONES of what fits, the best first. */
export function find(text) {
  const asked = plain(text).split(/\s+/).filter((word) => word && !['the', 'my', 'phone', 'a'].includes(word) || word === 'a');
  if (!asked.length) return [];
  const whole = asked.join('');
  return KNOWN.map((one) => {
    let points = 0;
    for (const word of asked) {
      const best = Math.max(...one.words.map((own) => (own === word ? 3 : own.startsWith(word) ? 2 : own.includes(word) && word.length > 1 ? 1 : 0)));
      if (!best) { points = 0; break; }
      points += best;
    }
    if (!points && whole.length > 2 && one.joined.includes(whole)) points = 1;
    return { ...one, points: points ? points - one.words.length * .1 : 0 };
  }).filter((one) => one.points).sort((a, b) => b.points - a.points || b.phone.year - a.phone.year).map((one) => one.i);
}
