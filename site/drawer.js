// "Which phone do you have?" All of them stand for one picture. Who fits what is typed steps forward, and a tap opens the page.
import { find } from './find.js';
import { PHONES, drawn } from './models.js';
import { open } from './page.js';
import { about, family } from './shapes.js';
import { DAY, onFloor } from './stage.js';

const $ = (id) => document.getElementById(id), input = $('find').elements.q, told = $('told'), tag = $('tag'), hint = told.textContent;
const order = PHONES.map((phone, i) => i).sort((a, b) => PHONES[a].kind.localeCompare(PHONES[b].kind) || PHONES[a].size[1] - PHONES[b].size[1]);      // small ones in front, tablets at the back
const place = order.map((i) => PHONES[i]), sizes = place.map((phone) => ({ w: phone.size[0], h: phone.size[1] })), meant = new Float32Array(place.length), wanted = new Uint8Array(place.length);
let others = 0, fits = [], pointed = -1;

function setup() {
  const w = innerWidth, canvas = $('crowd'), h = canvas.clientHeight, narrow = w < 900;
  const across = narrow ? 9 : 20, step = w * (narrow ? 1 : .95) / across, size = step / 83, deep = step * 1.6;
  return { across, step, size, deep, floor: { turn: about(1, 0, 0, narrow ? 27 : 21), x: 0, y: -h / 2 + (narrow ? 46 : 60), z: 0 } };
}
const scene = { shape: family, near: .3, shy: null, delay: (i, n) => .5 * i / n,
  with: (c) => ({ ...setup(c), sizes, meant, others }), view: () => ({ ...DAY, lens: 26, soft: .2, ...onFloor(setup().floor, [-.4, 1, .5]) }) };
const stage = open(scene, { count: place.length });
place.forEach((phone, i) => stage.dress(i, drawn(phone, (i * 7) % phone.colours.length)));
stage.onStep = (c, step) => {
  const soft = 1 - Math.exp(-step * 8);
  others += ((fits.length || pointed >= 0 ? 1 : 0) - others) * soft;
  if (!fits.length && pointed >= 0) others = Math.min(others, .55);
  for (let i = 0; i < meant.length; i++) meant[i] += ((wanted[i] || i === pointed ? 1 : 0) - meant[i]) * soft;
};

const rows = new Map([...document.querySelectorAll('#all li')].map((row) => [row.dataset.id, row]));
function look() {
  fits = find(input.value);
  wanted.fill(0);
  for (const i of fits.slice(0, 12)) wanted[order.indexOf(i)] = 1;
  const some = !!input.value.trim();
  for (const [id, row] of rows) row.hidden = some && fits.length > 0 && !fits.some((i) => PHONES[i].id === id);
  for (const maker of document.querySelectorAll('.maker')) maker.hidden = ![...maker.querySelectorAll('li')].some((row) => !row.hidden);
  told.replaceChildren();
  if (!some) told.textContent = hint;
  else if (!fits.length) told.textContent = 'Not in this list, which does not mean no: any phone with Android 5 or later works.';
  else fits.slice(0, 6).forEach((i) => told.append(Object.assign(document.createElement('a'), { href: `/phones/${PHONES[i].id}/`, textContent: PHONES[i].name }), ' '));
  stage.touch();
}
input.addEventListener('input', look);
$('find').addEventListener('submit', (event) => { event.preventDefault(); if (fits.length) location.href = `/phones/${PHONES[fits[0]].id}/`; });
input.value = new URLSearchParams(location.search).get('q') || input.value;
if (input.value) look();

const opening = document.querySelector('.opening');
function under(event) { const box = $('crowd').getBoundingClientRect(); return event.target.closest('a, input, button') ? -1 : stage.under(event.clientX - box.left, event.clientY - box.top); }
opening.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  pointed = under(event);
  opening.style.cursor = pointed >= 0 ? 'pointer' : '';
  tag.textContent = pointed >= 0 ? `${place[pointed].name}, ${place[pointed].year}` : '';
  if (pointed >= 0) { const box = opening.getBoundingClientRect(), [x, y] = stage.crowd.spot(pointed, 0, 0, 0); tag.style.transform = `translate(${x}px, ${y - setup().step}px) translate(-50%, -100%)`; void box; }
  stage.touch();
});
opening.addEventListener('pointerleave', () => { pointed = -1; tag.textContent = ''; stage.touch(); });
opening.addEventListener('click', (event) => { const i = under(event); if (i >= 0) location.href = `/phones/${place[i].id}/`; });
