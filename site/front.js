// The front page: the panel works in the screen of the cut-out phone, and the field behind it has the colour of what it shows.
import { calm } from './calm.js';
import { PLACES } from './places.js';
import { boxFor, css, finger, laid } from './screen.js';

const $ = (id) => document.getElementById(id), body = document.body, all = (what) => [...document.querySelectorAll(what)];
const top = $('top'), set = $('set'), phone = $('phone'), frame = $('demo'), pick = $('pick'), note = $('note'), colour = document.querySelector('meta[name="theme-color"]');
const PHOTO = 1448, corners = PLACES.desk.screen.map(([x, y]) => [x - 700, y - 780]);      // tools/desk.py puts that much wall around the photo, tools/front.py does not

let demo = null, mac = null, matrix = null, box = [780, 360];
function lay() {
  const k = set.offsetWidth / PHOTO;
  box = boxFor((corners[1][0] - corners[0][0]) * k * 1.1);
  phone.style.width = box[0] + 'px'; phone.style.height = box[1] + 'px';
  matrix = laid(corners.map(([x, y]) => [x * k, y * k]), box);
  phone.style.transform = css(matrix);
}
finger($('glass'), () => { const { left, top } = set.getBoundingClientRect(); return { demo, matrix, box, left, top }; });
new ResizeObserver(lay).observe(set);

const say = (text) => { note.textContent = text; note.classList.add('told'); clearTimeout(say.timer); say.timer = setTimeout(() => note.classList.remove('told'), 2600); };

// ---- what the phone can show
const turn = (page) => { mac.go(page); demo.show(page); };
const SHOW = {
  apps: ['#ffb84a', () => turn('shortcuts')],
  music: ['#ff8a5c', () => turn('music')],
  tasks: ['#8fd3a4', () => turn('tasks')],
  agents: ['#c4b1f5', () => turn('agents')],
  live: ['#ff5d50', () => { turn('shortcuts'); mac.call(true); }, () => mac.call(false)],
  controls: ['#c9ced6', () => { turn('shortcuts'); mac.go('controls'); }],
  clock: ['#9fb0ff', () => mac.lock(true), () => mac.lock(false)],
};
const buttons = [...pick.children];
let now = 'apps';
function show(name) {
  if (!mac || name === now) return;
  SHOW[now][2]?.();
  now = name;
  SHOW[name][1]();
  body.style.setProperty('--lit', SHOW[name][0]);      // the field, and the bar over it
  if (!body.classList.contains('past')) colour.content = SHOW[name][0];
  for (const button of buttons) button.setAttribute('aria-pressed', button.dataset.show === name);
}
let round = 0;
const stop = () => clearInterval(round);
for (const button of buttons) button.addEventListener('click', () => { stop(); show(button.dataset.show); });
$('glass').addEventListener('pointerdown', stop);
/** Once through all of it, so that one sees there is more. Then it rests. */
function goRound() {
  if (calm) return;
  let at = 0;
  round = setInterval(() => {
    if (document.hidden || scrollY > innerHeight * .7) return;
    at = (at + 1) % buttons.length;
    show(buttons[at].dataset.show);
    if (!at) stop();
  }, 3400);
}

frame.addEventListener('load', async () => {
  demo = frame.contentWindow.demo; mac = demo?.mac;
  if (!mac) return;      // the empty frame loads, too
  if (mac.playing) mac.run('play');
  mac.position = 0; mac.running = new Set(['whatsapp', 'claude', 'vs-code', 'todoist']); mac.push('running', [...mac.running]); mac.tick();      // as in the picture that was there first
  const run = mac.run.bind(mac), name = (id) => all('.keys button').find((one) => one.dataset.app.toLowerCase().replaceAll(' ', '-') === id)?.dataset.app;
  mac.run = (id, value) => {
    run(id, value);
    const [, did, what] = /^(open|close)-(.+)$/.exec(id) || [];
    if (did) say(what === 'publish' ? 'Your command runs on your computer' : `${name(what) || what} ${did === 'open' ? 'opens' : 'closes'} on your computer`);
    if (/^(play|next|previous|seek|song|volume|mute|output)$/.test(id)) window.sound?.follow(mac);
  };
  addEventListener('pointerdown', () => window.sound?.resume());
  const closed = set.querySelector('img.body'), open = new Image();
  open.src = closed.currentSrc.includes('-hand') ? '/front/phone-hand.webp' : '/front/phone.webp';
  open.alt = closed.alt; open.className = 'body';
  await Promise.all([open.decode().catch(() => {}), new Promise((done) => setTimeout(done, 500))]);      // the pages in the panel want a moment to draw
  body.classList.add('ready');
  closed.parentNode.replaceWith(open);      // the same phone, with a hole where its screen is
  pick.hidden = false;
  goRound();
});
const begin = () => { frame.src = '/demo.html?bare'; };
if (document.readyState === 'complete') begin(); else addEventListener('load', begin);

new IntersectionObserver(([{ isIntersecting }]) => { body.classList.toggle('past', !isIntersecting); colour.content = isIntersecting ? SHOW[now][0] : '#ffffff'; }, { rootMargin: '-76px 0px 0px' }).observe(top);

// ---- the keys on the page
for (const key of all('.keys button')) key.addEventListener('click', () => {
  const on = key.getAttribute('aria-pressed') !== 'true';
  key.setAttribute('aria-pressed', on);
  say(key.dataset.app === 'Publish' ? on ? 'Your command runs on your computer' : 'Your command stops' : `${key.dataset.app} ${on ? 'opens' : 'closes'} on your computer`);
});

const mute = $('mute');
mute.hidden = false;
mute.addEventListener('click', () => {
  const off = mute.getAttribute('aria-pressed') !== 'true', live = $('live');
  mute.setAttribute('aria-pressed', off);
  mute.textContent = off ? 'Muted' : 'Mute';
  live.classList.toggle('off', off);
  const [on, muted] = live.querySelectorAll('.edge img');
  on.hidden = off; muted.hidden = !off;
  live.querySelector('h2').textContent = off ? 'Now it cannot.' : 'Meet can hear you.';
});

// ---- the line for the terminal
const systems = all('[data-system]'), parts = all('[data-for]');
function system(name) { for (const one of systems) one.setAttribute('aria-pressed', one.dataset.system === name); for (const part of parts) part.hidden = !part.dataset.for.split(' ').includes(name); }
for (const one of systems) one.addEventListener('click', () => system(one.dataset.system));
systems[0].parentNode.hidden = false;
system(/win/i.test(navigator.userAgentData?.platform || navigator.platform) ? 'windows' : /linux/i.test(navigator.platform) && !/android/i.test(navigator.userAgent) ? 'linux' : 'mac');
if (navigator.clipboard) for (const button of all('.line button')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(button.previousElementSibling.textContent);
    button.textContent = 'Copied';
    $('starred').innerHTML = 'If you like it, <a href="https://github.com/Aryan-Techie/phonebox-dekko">a star on GitHub</a> helps other people find it.';
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
}

// ---- from the phone to the computer. Without a menu for sharing the link is copied, and without that it is an empty mail
for (const link of all('.carry')) link.addEventListener('click', (event) => {
  const url = 'https://github.com/Aryan-Techie/phonebox-dekko#install';
  if (navigator.share) { event.preventDefault(); navigator.share({ title: 'Dekko', text: 'Your old phone as a touch panel. Install it on your computer:', url }).catch(() => {}); }      // they changed their mind
  else if (navigator.clipboard) { event.preventDefault(); navigator.clipboard.writeText(url).then(() => say('Link copied. Paste it where your computer finds it')); }
});
