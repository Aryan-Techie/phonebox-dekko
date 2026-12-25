// "Which phone do you have?" What is typed picks from the list below.
import { ANYTHING, find, short, tooOld } from './find.js';
import { PHONES } from './models.js';

const $ = (id) => document.getElementById(id), input = $('find').elements.q, told = $('told'), hint = told.textContent;
const rows = new Map([...document.querySelectorAll('#all li')].map((row) => [row.dataset.id, row]));
let fits = [];
function look() {
  fits = find(input.value);
  const some = !!input.value.trim();
  for (const [id, row] of rows) row.hidden = some && fits.length > 0 && !fits.some((i) => PHONES[i].id === id);
  for (const maker of document.querySelectorAll('.maker')) maker.hidden = ![...maker.querySelectorAll('li')].some((row) => !row.hidden);
  told.replaceChildren();
  if (!some) told.textContent = hint;
  else if (tooOld(input.value)) told.textContent = tooOld(input.value);
  else if (!fits.length) told.textContent = 'Not in this list, which does not mean no. ' + ANYTHING;
  else fits.slice(0, 6).forEach((i) => told.append(Object.assign(document.createElement('a'), { href: `/phones/${PHONES[i].id}/`, textContent: short(PHONES[i].name) }), ' '));
}
input.addEventListener('input', look);
$('find').addEventListener('submit', (event) => { event.preventDefault(); if (fits.length) location.href = `/phones/${PHONES[fits[0]].id}/`; });
input.value = new URLSearchParams(location.search).get('q') || input.value;
if (input.value) look();
