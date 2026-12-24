// The phone beside the text shows what the text is about, until somebody touches it. The crowd around it shows the same page.
import { calm } from './calm.js';
import { drawn, phone } from './models.js';
import { pictures } from './pictures.js';
import { PAGES, halo, turned } from './shapes.js';
import { DAY, NIGHT, lay, makeStage } from './stage.js';

const $ = (id) => document.getElementById(id), canvas = $('crowd'), frame = $('demo'), sections = [...document.querySelectorAll('.tour section, .tour header')];
let mac = null, demo = null, now = null, waiting = 0, themes = 0, wide = 780, shown = null, dark = false;

const narrow = () => innerWidth < 900;
const area = () => (narrow() ? { x: 0, y: -innerHeight * 2, w: innerWidth, h: innerHeight * .4 } : { x: innerWidth * .245, y: 0, w: innerWidth * .5, h: innerHeight * .82 });
function live(o) {
  const w = innerWidth, h = canvas.clientHeight, long = narrow() ? Math.min(w * .94, h * .6) : Math.min(w * .43, h * .82);
  o.at = narrow() ? [0, -h / 2 + long * .24 + 22, 40] : [w * .245, 0, 60]; o.size = long / 144; o.turn = narrow() ? turned(-5, 0, 90) : turned(-6, -11, 90);
  o.page = 0; o.light = 0; o.plain = [0, 0, 0, 0]; o.lamp = 0; o.aside = 1; o.glow = 0;
}
const scene = { shape: halo, live, shy: 130, with: () => ({ area: area(), shown }), view: () => ({ ...(dark ? NIGHT : DAY), ground: [0, 0, 1, -330] }) };
const stage = window.stage = makeStage(canvas, { count: 48, layers: 45, calm });
stage.dress(stage.LIVE, drawn(phone('pixel-4a')));
let ground = '';
stage.onDraw = (view) => {
  const colour = '#' + view.background.map((v) => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0')).join('');
  if (colour !== ground) { ground = colour; document.documentElement.style.setProperty('--ground', colour); }
  $('phone').style.transform = lay(wide, 360, stage.crowd.corners(stage.LIVE));
};

/** The pages do not hear it while they still load, so the phone is told, too. */
function turn(page) { mac.go(page); demo.show(page); }
const WALL = { shortcuts: PAGES.shortcuts, commands: PAGES.shortcuts, live: PAGES.shortcuts, music: PAGES.tide, tasks: PAGES.tasks, controls: PAGES.controls, standby: PAGES.standby, popups: PAGES.shortcuts };
const SHOW = {
  shortcuts() { turn('shortcuts'); },
  commands() { turn('shortcuts'); mac.run('open-publish'); },
  live() { turn('shortcuts'); mac.call(true); },
  music() { turn('music'); mac.run('lyrics', 1); },
  tasks() { turn('tasks'); },
  controls() { mac.go('controls'); },
  standby() { mac.lock(true); },
  popups() { turn('shortcuts'); mac.announceMeeting(); },
  themes() {
    const all = Object.values(demo.themes);
    let i = 0;
    const next = () => mac.push('theme', all[i++ % all.length]);
    turn('shortcuts');
    next();
    themes = setInterval(next, 1700);
  },
};
const TIDY = {
  live() { mac.call(false); },
  music() { mac.run('lyrics', 0); },
  standby() { mac.lock(false); },
  themes() { clearInterval(themes); mac.push('theme', false); },
};
function show(name) {
  if (!mac || name === now) return;
  TIDY[now]?.();
  now = name;
  SHOW[name]?.();
  shown = WALL[name] ?? null;
  stage.touch();
}
function follow() {
  const line = innerHeight * .5, current = sections.findLast((section) => section.getBoundingClientRect().top < line) || sections[0];
  clearTimeout(waiting);
  waiting = setTimeout(show, 220, current.id || 'top');
}
addEventListener('scroll', follow, { passive: true });
addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') stage.point(event.clientX, event.clientY); }, { passive: true });

function start() {
  demo = frame.contentWindow.demo;
  mac = demo.mac;
  if (mac.playing) mac.run('play');      // nothing plays before somebody asks for it
  const act = mac.run.bind(mac);
  mac.run = (id, value) => { act(id, value); if (['play', 'next', 'previous', 'seek', 'song', 'volume', 'mute', 'output'].includes(id)) sound.follow(mac); };
  addEventListener('pointerdown', () => sound.resume());
  document.body.classList.add('ready');
  follow();
}
new IntersectionObserver(([seen]) => stage.rest(!seen.isIntersecting)).observe(canvas);
stage.go(scene);
stage.start();
pictures(stage, true);
frame.addEventListener('load', () => { if (frame.contentWindow.demo) start(); });
frame.src = '/demo.html?bare';
