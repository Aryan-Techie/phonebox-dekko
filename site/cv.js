// A CV for an old phone: a picture that is drawn here, in the browser, and goes nowhere unless somebody sends it.
import { AT, LOOK, SHOWS, light, makeCrowd, wear } from './crowd.js';
import { ANYTHING, find, short, tooOld } from './find.js';
import { PHONES, drawn, glass, phone as phoneOf } from './models.js';
import { open } from './page.js';
import { around, turned } from './shapes.js';
import { DAY } from './stage.js';

const $ = (id) => document.getElementById(id), form = $('cv').elements, paper = $('paper'), NOW = new Date().getFullYear(), query = new URLSearchParams(location.search);
const W = 1080, H = 1350, EDGE = 74, SOFT = '#000000ad';
const MARKS = ['Cracked, still works', 'Never wore a case', 'Knows every Wi-Fi password', 'Fell into the sink once', 'Took my best pictures', 'Lost twice, came back twice', 'Battery lasts until lunch', '4,000 photos, none sorted', 'Survived the washing machine'];
const DRAWER = ['On call the whole time. Nobody called.', 'With three cables and a key that fits nothing.', 'Second from the top. No light, no complaints.', 'Night shift. Day shift, too.', 'Between the batteries and a takeaway menu.'];

let phone, colour = 0, story = 0, count = 0, ready = false, hired = query.has('hired'), blob = null, said = '';
const marks = new Set(['Knows every Wi-Fi password']);

// ---- the paper hangs in a ring of phones that move on slowly
const canvas = $('crowd');
const scene = { shape: around, near: .2, with: () => { const a = canvas.getBoundingClientRect(), b = paper.getBoundingClientRect(); return { paper: { x: b.left + b.width / 2 - a.left - a.width / 2, y: a.top + a.height / 2 - b.top - b.height / 2, w: b.width, h: b.height } }; }, view: { ...DAY, ground: [0, 0, 1, -60] } };
try { open(scene); } catch (error) { console.warn(error); }

// ---- its photo: from behind, in its colour, and from the front with its new job on the screen. Drawn once, on a canvas of its own
const studio = document.createElement('canvas'), screen_ = Object.assign(document.createElement('canvas'), { width: 768, height: 354 }), sheet = new Image();
let camera = null;
/** The page of icons as it stands on this phone, drawn on its side, as all pages of the crowd are. */
function icons() {
  const pen = screen_.getContext('2d'), [sw, sh] = glass(phone), long = Math.min(768, 354 * sh / sw), cell = sheet.width / 4, across = phone.kind === 'tablet' ? 4 : 3, step = 354 / across, size = step * .66, part = cell / 768 * 236;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.fillStyle = '#000'; pen.fillRect(0, 0, 768, 354);
  pen.setTransform(0, -1, 1, 0, (768 - long) / 2, 354);
  const box = (...its) => { pen.beginPath(); if (pen.roundRect) pen.roundRect(...its); else pen.rect(...its.slice(0, 4)); };      // iOS 15 has no round ones
  pen.fillStyle = '#ffffff24'; box(9, long - step - 4, 336, step - 8, 30); pen.fill();
  const rows = Math.max(1, Math.floor((long - step * 1.45) / (step * .98)));
  for (let i = 0; i < across * (rows + 1); i++) {
    const at = 17 + i * 7 % 15, row = Math.floor(i / across), x = step * (i % across + .5), y = row === rows ? long - step / 2 - 8 : step * (.72 + row * .98);
    pen.save();
    box(x - size / 2, y - size / 2, size, size, size * .23); pen.clip();
    pen.drawImage(sheet, at % 4 * cell + (cell - part) / 2, Math.floor(at / 4) * cell * 354 / 768 + (cell * 354 / 768 - part) / 2, part, part, x - size / 2, y - size / 2, size, size);
    pen.restore();
  }
  return screen_;
}
/** `top` and `low`: between which lines of the paper there is room for it. */
function photo(ground, top, low) {
  camera ??= makeCrowd(studio, { count: 2, layers: 1, pageWidth: 768, pageHeight: 354 });
  const made = drawn(phone, colour), [, , wide, high] = made, size = Math.min((low - top) / 2 * .86 / high, 132 / wide), y = (H - top - low) / 4, by = wide * size * .36;
  camera.size(W / 2, H / 2, 2);
  if (ready) camera.put(0, icons());
  for (const [i, at, turn] of [[0, [133 - by, y + 10, 20], turned(3, 180 + 15, -5)], [1, [133 + by, y - 10, 80], turned(-3, -14, -5)]]) {
    wear(camera.table, i, made);
    camera.table.set([...at, size, ...turn], i * 56 + AT);
    camera.table.set([0, 0, 1, i], i * 56 + SHOWS);
    camera.table.set([0, 1, 0], i * 56 + LOOK);
  }
  const view = { ...DAY, background: light(ground), ground: [0, 0, 1, -24], soft: .5, moments: 1, time: 0, music: [0, 0] };
  for (let i = 0; i < 2; i++) camera.draw(view, 1);      // twice: nothing has moved then, and what stands still is sharp
  return studio;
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
  pen.drawImage(photo(ground, top, low), 0, 0, W, H);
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
$('marks').replaceChildren(...MARKS.map((text) => Object.assign(document.createElement('button'), { type: 'button', textContent: text, onclick() { if (!marks.delete(text)) add(text); marked(); } })));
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
sheet.src = Math.min(innerWidth, innerHeight) < 500 ? '/media/crowd-small.webp' : '/media/crowd.webp';
become(phoneOf(query.get('phone')) ? query.get('phone') : 'iphone-8', phoneOf(query.get('phone')) ? 0 : 3);
sheet.decode().then(() => { ready = true; again(); });
Promise.all(['620 60px "Anek Narrow"', '430 30px Anek'].map((one) => document.fonts.load(one))).then(again);
window.cv = { words, get said() { return said; }, get blob() { return blob; } };
