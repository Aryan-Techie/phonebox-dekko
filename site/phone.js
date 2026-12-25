// The page of one phone: it stands there with Dekko on it, working, and behind it are the colours it was sold in.
import { drawn, phone as phoneOf } from './models.js';
import { area, open } from './page.js';
import { colours, mix, turned } from './shapes.js';
import { DAY } from './stage.js';
import { makeTurning } from './turning.js';

const $ = (id) => document.getElementById(id), made = $('made'), phone = phoneOf(made.dataset.id), frame = $('demo'), many = phone.colours.length;
const tablet = phone.kind === 'tablet';
let up = 0, upright = false, touched = false;

const narrow = () => innerWidth < 900;
function long() { const a = area(); return narrow() ? Math.min(innerWidth * .92, a.h * 1.3) : Math.min(innerWidth * .425, a.h * (tablet ? .98 : 1.18)); }
function live(o) {
  const a = area(), h = $('crowd').clientHeight;
  const tall = narrow() ? Math.min(a.h * .96, innerWidth * 1.3) : a.h * (tablet ? .98 : 1.02);      // standing, it is as high as there is room
  o.at = narrow() ? [0, mix(-h / 2 + long() * .27 + 18, -h / 2 + tall / 2 + 12, up), 60] : [a.x * .95, mix(a.y - a.h * (tablet ? .1 : .2), a.y - a.h * .02, up), 90];
  o.size = mix(long(), tall, up) / phone.size[1]; o.turn = narrow() ? turned(-7, -6, 90 * (1 - up)) : turned(-11, -17, 90 * (1 - up));
  o.page = 0; o.light = 0; o.plain = [0, 0, 0, 0]; o.lamp = 0; o.aside = 1; o.glow = 0;
}
const scene = { shape: colours, near: .3, with: () => { const a = area(); return { many, tall: phone.size[1], long: narrow() ? Math.min(a.h * .62, innerWidth * .6) : a.h * .72, area: { ...a, y: narrow() ? a.y + a.h * .16 : a.y + a.h * .17 } }; }, view: { ...DAY, ground: [0, 0, 1, -420] } };
const stage = open(scene, { count: Math.max(2, many), live });
for (let i = 0; i < Math.max(2, many); i++) stage.dress(i, drawn(phone, i % many));
const turning = makeTurning(stage, $('phone'), frame);
stage.onLaid = () => turning.place();
stage.onStep = (c, step) => { up += ((upright ? 1 : 0) - up) * (1 - Math.exp(-step * 5)); };
function turn(on = !upright) { upright = on; $('turn').textContent = upright ? 'Lay it down' : 'Stand it up'; stage.touch(); }
$('turn').addEventListener('click', () => { touched = true; turn(); });

function paint(i) {
  stage.dress(stage.LIVE, drawn(phone, i));
  [...$('paint').children].forEach((dot, k) => dot.setAttribute('aria-pressed', String(k === i)));
  stage.touch();
}
phone.colours.forEach(([known, colour], i) => {
  const name = known || `Colour ${i + 1}`;
  const dot = $('paint').appendChild(Object.assign(document.createElement('button'), { type: 'button', title: name, onclick: () => paint(i) }));
  dot.setAttribute('aria-label', name);
  dot.style.background = colour;
});
paint(0);

$('share').addEventListener('click', async () => {
  const what = { title: document.title, text: `My old ${phone.name} has a new job.`, url: document.querySelector('link[rel="canonical"]').href };
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share(what); } catch { /* they changed their mind */ } return; }
  await navigator.clipboard.writeText(what.url);
  $('share').textContent = 'Link copied';
  setTimeout(() => { $('share').textContent = 'Share this phone'; }, 1800);
});

frame.addEventListener('load', () => {
  const demo = frame.contentWindow.demo;
  if (!demo) return;
  if (demo.mac.playing) demo.mac.run('play');
  document.body.classList.add('ready');
  turning.wear(phone);
  // left alone, it turns its pages by itself, and itself once in a while
  let at = 0;
  frame.contentWindow.addEventListener('pointerdown', () => { touched = true; }, true);
  setInterval(() => { if (touched || document.hidden || window.scrollY > innerHeight) return; const pages = ['shortcuts', 'music', 'shortcuts', 'tasks']; at = (at + 1) % 8; if (at % 4 === 2) turn(); demo.mac.go(pages[at % 4]); demo.show(pages[at % 4]); }, 4200);
});
frame.src = '/demo.html?bare';
