// Finding a phone by what people type: "s8", "samsung galaxy s8", "note 4 redmi".
import { PHONES } from './models.js';

const plain = (text) => text.toLowerCase().replace(/[()]/g, ' ').replace(/(\d+)\s*(gb|g\b)/g, ' ').replace(/[^a-z0-9.+ ]+/g, ' ').trim();
const KNOWN = PHONES.map((phone, i) => ({ i, phone, words: plain(`${phone.whole} ${phone.maker === 'Apple' ? 'Apple ' : ''}${phone.year}`).split(/\s+/), joined: plain(phone.whole).replace(/\s+/g, '') }));

/** What to tell somebody whose iPhone or iPad stops before the iOS that Dekko needs. Nothing, if that is not so. */
export function tooOld(text) {
  const [, iphone, ipad] = plain(text).match(/\b(iphone (?:[345]\w*|6)(?: plus)?)$|\b(ipad(?: [1234]| air(?: 1)?| mini(?: [123])?))$/) || [];
  if (iphone) return 'That iPhone stops before iOS 15.4, which Dekko needs. It begins with the iPhone 6s and the first SE.';
  return ipad ? `The first iPad${ipad.includes('air') ? ' Air stops' : ipad.includes('mini') ? ' minis stop' : 's stop'} before iPadOS 15.4, which Dekko needs. It begins with the iPad Air 2, the mini 4 and the iPad of 2017.` : '';
}
/** As people say it: "iPad 9" and not "iPad (9th generation)". */
export const short = (name) => name.replace(/ \((\d+)\w+ generation\)/, ' $1');
export const ANYTHING = 'Android 5, iOS 15.4 and anything newer will do.';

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
