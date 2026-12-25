// A CV for an old phone: a picture that is drawn here, in the browser, and goes nowhere unless somebody sends it.
import { ANYTHING, find, short, tooOld } from './find.js';
import { PHONES, glass, phone as phoneOf } from './models.js';

const $ = (id) => document.getElementById(id), form = $('cv').elements, paper = $('paper'), NOW = new Date().getFullYear(), query = new URLSearchParams(location.search);
const W = 1080, H = 1350, EDGE = 74, SOFT = '#000000ad';
const DRAWER = ['On call the whole time. Nobody called.', 'With three cables and a key that fits nothing.', 'Second from the top. No light, no complaints.', 'Night shift. Day shift, too.', 'Between the batteries and a takeaway menu.'];

let phone, colour = 0, story = 0, count = 0, hired = query.has('hired'), blob = null, said = '';
const marks = new Set(['Knows every Wi-Fi password']);

// ---- its passport photo: from behind, in its colour and its true proportions
const LENSES = {      // places in millimetres from the upper left corner of the back, and what is around them
  corner: () => [[[10, 10]], null], 'pill-corner': () => [[[10.5, 11], [10.5, 24]], [5, 5, 11, 25, 5.5]], 'square-corner': () => [[[11, 11.5], [11, 25], [23, 18]], [4.5, 5, 25, 26.5, 7]],
  centre: (w) => [[[w / 2, 13]], null], 'centre-stack': (w) => [[[w / 2, 12], [w / 2, 25]], [w / 2 - 5.5, 6, 11, 25, 5.5]], bar: (w) => [[[w * .26, 17], [w * .42, 17]], [0, 10, w, 14, 0]],
};
function photo(ground, body, x, y, wide, high) {
  const [w, h] = phone.size, size = Math.min(high * .84 / h, wide * .74 / w), dark = (by) => `rgb(${body.map((part) => Math.round(part * by)).join()})`, pale = (by) => `rgb(${body.map((part) => Math.round(part + (255 - part) * by)).join()})`;
  const box = (...its) => { pen.beginPath(); if (pen.roundRect) pen.roundRect(...its); else pen.rect(...its.slice(0, 4)); };      // iOS 15 has no round ones
  const dot = (cx, cy, r, colour) => { pen.beginPath(); pen.arc(cx, cy, r, 0, 7); pen.fillStyle = colour; pen.fill(); };
  const [lenses, around] = (LENSES[phone.lens] || LENSES.corner)(w), round = Math.min(phone.kind === 'tablet' ? 9 : 10.5, w / 5);
  pen.save();
  pen.fillStyle = '#ffffffd0'; pen.fillRect(x, y, wide, high);
  pen.fillStyle = ground; pen.fillRect(x + 12, y + 12, wide - 24, high - 24); pen.fillStyle = '#0000001f'; pen.fillRect(x + 12, y + 12, wide - 24, high - 24);
  pen.translate(x + wide / 2, y + high / 2); pen.rotate(-.045); pen.scale(size, size); pen.translate(-w / 2, -h / 2);
  pen.shadowColor = '#0000006b'; pen.shadowBlur = 34; pen.shadowOffsetX = -10; pen.shadowOffsetY = 20;
  pen.fillStyle = dark(.62); box(0, 0, w, h, round); pen.fill();
  pen.shadowColor = '#0000';
  const sheen = pen.createLinearGradient(0, 0, w, h * .9);
  for (const [at, colour] of [[0, pale(.2)], [.34, pale(.06)], [.36, dark(.97)], [1, dark(.82)]]) sheen.addColorStop(at, colour);
  pen.fillStyle = sheen; box(.8, .8, w - 1.6, h - 1.6, round - .7); pen.fill();
  if (around) { pen.fillStyle = dark(.72); box(...around); pen.fill(); }
  for (const [cx, cy] of lenses) { dot(cx, cy, 4.4, '#0c0c0f'); dot(cx, cy, 2.6, '#23242c'); dot(cx - 1, cy - 1, .8, '#8d93a8'); }
  if (phone.lens === 'corner') dot(20, 10, 1.7, '#fff4d8');
  if (phone.touch === 'back') { dot(w / 2, h * .27, 6.4, dark(.7)); dot(w / 2, h * .27, 5.5, dark(.9)); }
  pen.restore();
}

// ---- the words
const years = () => { const from = +form.from.value, to = Math.max(from, +form.to.value); return { from, to, n: to - from }; };
function words() {
  const { from, to, n } = years(), [sw, sh] = glass(phone), called = form.called.value.trim(), name = short(phone.name), known = phone.colours[colour][0];
  return {
    title: called ? [[`The CV of ${called},`, `my ${name}.`], ['The CV of', `${called},`, `my ${name}.`]] : [['The CV of', `my ${name}.`]],      // ways to break it into lines
    born: `Born ${phone.year}. ${known ? known + ', ' : ''}${phone.weight} g.`,
    jobs: [
      hired ? [`Since ${NOW}: touch panel`, 'On my desk. Apps, music, tasks and the time.'] : ['Open to work', 'Looking for a desk job. Can start today.'],
      ...(to < NOW ? [[hired ? `${to} to ${NOW}: drawer` : `Since ${to}: drawer`, DRAWER[story]]] : []),
      [`${n ? `${from} to ${to}` : from}: my ${phone.kind}`, n > 1 ? `${n} years without a day off.` : n ? 'A year without a day off.' : 'Some months without a day off.'],
    ],
    good: [`${phone.kind === 'tablet' ? 'Large keys' : '15 keys'} of ${Math.round(sh / 5)} by ${Math.round(sw / 3)} mm`, phone.panel === 'LCD' ? 'Long hours, as LCDs hardly burn in' : 'Black that is really black', 'Sitting still beside a keyboard'],
    past: [...marks],
  };
}

// ---- the picture
const pen = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { alpha: false });
const type = (weight, size, narrow = false) => { pen.font = `${weight} ${size}px ${narrow ? '"Anek Narrow", ' : ''}Anek, sans-serif`; if ('letterSpacing' in pen) pen.letterSpacing = narrow ? `${(-size * .03).toFixed(1)}px` : '0px'; };
function wrap(text, wide) {
  const lines = [];
  for (const word of text.split(' ')) { const last = lines.at(-1); if (last !== undefined && pen.measureText(last + ' ' + word).width <= wide) lines[lines.length - 1] += ' ' + word; else lines.push(word); }
  return lines;
}
/** A line for each sentence, or lines of about the same length, so that no word stands alone at the end. */
function even(text, wide) {
  const { length } = wrap(text, wide), sentences = text.match(/[^.]+\.?/g).map((one) => one.trim());
  if (length > 1 && sentences.length === length && sentences.every((one) => pen.measureText(one).width <= wide)) return sentences;
  while (wide > 60 && wrap(text, wide - 8).length === length) wide -= 8;
  return wrap(text, wide);
}
function say(text, x, y, wide, high) { const lines = even(text, wide); lines.forEach((line, i) => pen.fillText(line, x, y + i * high)); return y + lines.length * high; }

function draw() {
  const its = words(), body = [1, 3, 5].map((at) => parseInt(phone.colours[colour][1].slice(at, at + 2), 16)), tint = .05 + (Math.max(...body) - Math.min(...body)) / 255 * .3;      // paper in the phone's colour, and nearly white for a black one
  const ground = '#' + body.map((part) => Math.round(part * tint + 249 * (1 - tint)).toString(16).padStart(2, '0')).join('');
  // the heading: broken in the way that lets it be largest
  const fit = (lines) => { let size = Math.min(154, 358 / lines.length); do { size -= 2; type(620, size, true); } while (size > 50 && lines.some((line) => pen.measureText(line).width > W - 2 * EDGE)); return [size, lines]; };
  const [size, lines] = its.title.map(fit).sort((a, b) => b[0] - a[0])[0];
  const first = EDGE + size * .74, born = first + (lines.length - 1) * size * .92 + 84, top = born + 34, low = H - 336;
  pen.fillStyle = ground; pen.fillRect(0, 0, W, H);
  photo(ground, body, W - EDGE - 384, top + 8, 384, low - top - 34);
  type(620, size, true); pen.fillStyle = '#000';
  lines.forEach((line, i) => pen.fillText(line, EDGE - size * .03, first + i * size * .92));
  type(450, 35); pen.fillStyle = SOFT; pen.fillText(its.born, EDGE, born);
  // what it did, beside the photo
  let y = top + 62;
  for (const [what, how] of its.jobs) {
    type(620, 41, true); pen.fillStyle = '#000'; y = say(what, EDGE, y, 480, 44);
    type(430, 32); pen.fillStyle = SOFT; y = say(how, EDGE, y, 440, 40) + 36;
  }
  // what it can do, what it has been through
  for (const [x, head, list] of [[EDGE, 'Good at', its.good], ...(its.past.length ? [[W / 2 + 22, 'Been through', its.past]] : [])]) {
    type(620, 41, true); pen.fillStyle = '#000'; pen.fillText(head, x, low + 44);
    type(430, 31); pen.fillStyle = SOFT;
    list.slice(0, 3).forEach((line, i) => pen.fillText(line, x, low + 92 + i * 42, W / 2 - 40 - EDGE / 2));
  }
  type(560, 31); pen.fillStyle = '#000';
  if (logo.complete && logo.naturalWidth) pen.drawImage(logo, EDGE, H - EDGE - 40, 46, 46);
  pen.fillText('Write one for your old phone: dekko.aroice.in/cv', EDGE + 62, H - EDGE - 6);
  said = [lines.join(' '), its.born, ...its.jobs.map((job) => job.join('. ').replace('..', '.')), `Good at: ${its.good.join('; ')}.`, ...(its.past.length ? [`Been through: ${its.past.slice(0, 3).join('; ')}.`] : [])].join(' ');
  const mine = ++count;
  pen.canvas.toBlob((made) => {
    if (!made || mine !== count) return;      // an older picture may be ready later than a newer one
    blob = made;
    const old = paper.src;
    paper.src = URL.createObjectURL(made); paper.alt = said;
    if (old.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 2000);
    document.body.classList.add('ready');
  }, 'image/png');
}
let soon = 0;
const again = () => { cancelAnimationFrame(soon); soon = requestAnimationFrame(() => phone && draw()); };

// ---- the form
function become(id, how = 0) {
  phone = phoneOf(id); colour = Math.min(how, phone.colours.length - 1);
  form.q.value = phone.name;
  $('fits').replaceChildren();
  const ends = Array.from({ length: NOW - phone.year + 1 }, (_, i) => phone.year + i);
  for (const [name, wanted] of [['from', phone.year], ['to', Math.min(NOW, phone.year + 3)]]) form[name].replaceChildren(...ends.map((year) => new Option(year, year, false, year === wanted)));
  $('paint').replaceChildren(...phone.colours.map(([known, hex], i) => {
    const name = known || `Colour ${i + 1}`, dot = Object.assign(document.createElement('button'), { type: 'button', title: name, onclick: () => { colour = i; tick(); again(); } });
    dot.setAttribute('aria-label', name); dot.style.background = hex;
    return dot;
  }));
  tick(); again();
}
function tick() { [...$('paint').children].forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === colour))); }
form.q.addEventListener('input', () => {
  const text = form.q.value, list = text.trim() ? find(text) : [];
  $('fits').replaceChildren(...(list.length ? list.slice(0, 4).map((i) => Object.assign(document.createElement('button'), { type: 'button', textContent: short(PHONES[i].name), onclick: () => become(PHONES[i].id) })) : text.trim() ? [`${tooOld(text) || ANYTHING.replace('will do', 'has a page here')} Take one that looks like yours and give it its name below.`] : []));
});
form.q.addEventListener('focus', () => form.q.select());
$('cv').addEventListener('submit', (event) => { event.preventDefault(); $('fits').querySelector('button')?.click(); form.q.blur(); });
form.called.addEventListener('input', again);
form.from.addEventListener('change', () => { if (+form.to.value < +form.from.value) form.to.value = form.from.value; again(); });
form.to.addEventListener('change', () => { if (+form.to.value < +form.from.value) form.from.value = form.to.value; again(); });
for (const one of $('marks').children) one.onclick = () => { if (!marks.delete(one.textContent)) add(one.textContent); marked(); };
function add(text) { marks.add(text); if (marks.size > 3) marks.delete([...marks][0]); }      // three fit: the one that was picked first makes room
function marked() { for (const one of $('marks').children) one.setAttribute('aria-pressed', String(marks.has(one.textContent))); again(); }
let own = '';
form.own.addEventListener('input', () => { marks.delete(own); own = form.own.value.trim(); if (own) add(own); marked(); });
marked();
const jobs = [...$('today').children].slice(1);
function job(has) { hired = has; jobs.forEach((one, i) => one.setAttribute('aria-pressed', String(hired === !!i))); again(); }
jobs.forEach((one, i) => { one.onclick = () => job(!!i); });
job(hired);
$('story').addEventListener('click', () => { story = (story + 1) % DRAWER.length; again(); });

// ---- out of the page: share it where a phone can, otherwise save it or copy it
const file = () => new File([blob], `cv-${phone.id}.png`, { type: 'image/png' });
const told = (node, text) => { const was = node.dataset.was ??= node.textContent; node.textContent = text; setTimeout(() => { node.textContent = was; }, 1800); };
const hand = matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });
$('send').hidden = !hand; $('copy').hidden = hand || !window.ClipboardItem;
$('send').addEventListener('click', async () => { try { await navigator.share({ files: [file()], text: `The CV of my ${short(phone.name)}. Write one for yours: https://dekko.aroice.in/cv/` }); } catch { /* they changed their mind */ } });
$('save').addEventListener('click', () => { const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file().name }); link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 5000); told($('save'), 'Saved'); });
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); told($('copy'), 'Copied'); } catch { told($('copy'), 'Your browser said no'); } });

const logo = new Image();
logo.onload = again;
logo.src = '/media/logo.svg';
become(phoneOf(query.get('phone')) ? query.get('phone') : 'iphone-8', phoneOf(query.get('phone')) ? 0 : 3);
Promise.all(['620 60px "Anek Narrow"', '430 30px Anek'].map((one) => document.fonts.load(one))).then(again);
window.cv = { words, get said() { return said; }, get blob() { return blob; } };
