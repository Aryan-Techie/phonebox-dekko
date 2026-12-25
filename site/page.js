// The opening of every page but the first: the crowd stands beside the heading as a picture of what the page is about.
import { calm } from './calm.js';
import { light } from './crowd.js';
import { pictures } from './pictures.js';
import * as shapes from './shapes.js';
import { DAY, NIGHT, makeStage, onFloor } from './stage.js';

const { about, clamp } = shapes, canvas = document.getElementById('crowd');

/** What the text of the opening leaves free: the right half, or on a narrow page the space under it. */
export function area() {
  const w = innerWidth, h = canvas.clientHeight, opening = canvas.closest('.opening'), text = [...opening.children].reduce((low, node) => (node.className === 'scene' ? low : Math.max(low, node.offsetTop + node.offsetHeight)), 0);
  if (w < 900) { const top = text + 24, free = h - top - 20; return { x: 0, y: h / 2 - top - free / 2, w: w * .94, h: free, tight: true, low: free < w * .74 }; }
  return { x: w * .25, y: -h * .02, w: w * .46, h: h * .76 };
}
const floor = (tilt, drop) => () => { const a = area(); return { turn: about(1, 0, 0, tilt), x: a.x, y: a.y - a.h * drop, z: 0 }; };
const standing = (shape, ground, view = {}, more) => ({ shape, near: .4, with: () => ({ floor: ground(), ...more?.() }), view: () => ({ ...DAY, lens: 30, soft: .22, ...onFloor(ground()), ...view }) });
const hanging = (shape, deep, view = {}, more) => ({ shape, with: () => ({ ...more?.() }), view: { ...DAY, ground: [0, 0, 1, deep], ...view } });
/** Further to the right than usual, for what is wider than its room. */
const aside = (x, w) => (innerWidth < 900 ? {} : { area: { ...area(), x: innerWidth * x, w: innerWidth * w } });
const queue = (c) => {
  const { x, y, w, h, tight } = area(), u = w / 660, front = clamp(c.time * .045 % 1.5 - .2) * (c.count + 1);
  if (tight) return { floor: { turn: about(1, 0, 0, 4 + Math.min(9, h / 26)), x, y: y - h * .47, z: 0 }, size: .62 * w / 366, step: 80, front, points: [[w * 1.5, -1500], [w * .4, -1360], [-w * .62, -1050], [-w * .5, -760], [w * .3, -620], [w * .66, -420], [w * .1, -230], [-w * .42, -90], [-w * .3, 60]] };
  return { floor: { turn: about(1, 0, 0, 17), x, y: y - h * .4, z: 0 }, size: 1.02 * u, step: 80, front, points: [[420 * u, -2300], [-200 * u, -1900], [-330 * u, -1450], [240 * u, -1130], [340 * u, -760], [-160 * u, -500], [-300 * u, -240], [120 * u, -20], [330 * u, 130]] };
};

const sizes = shapes.sizes(), stepping = new Float32Array(48);
/** One after the other steps forward, as for a photo. */
const photo = (c) => { const { x, y, w, h } = area(), across = innerWidth < 900 ? 9 : 10, step = w / across; stepping.fill(0); stepping[Math.floor(c.time / 2.6) * 17 % 48] = Math.sin(clamp(c.time / 2.6 % 1) * Math.PI) ** .6; return { across, step, size: step / 83, deep: step * 1.7, sizes, meant: stepping, others: 0, floor: { turn: about(1, 0, 0, 22), x, y: y - h * .42, z: 0 } }; };

const SCENES = {
  stacks: standing(shapes.stacks, floor(25, .36)),
  circle: standing(shapes.circle, floor(30, .14)),
  chain: { shape: shapes.chain, with: queue, view: (c) => ({ ...DAY, lens: 34, soft: .18, ...onFloor(queue(c).floor) }) },
  keys: hanging(shapes.keys, -90),
  screen: hanging(shapes.screen, -150, { background: '#ecdcd2' }),
  iris: hanging(shapes.iris, -160),
  drums: hanging(shapes.drums, -560, { shade: .6, background: '#dfe4dd' }, () => aside(.285, .4)),
  wheel: hanging(shapes.wheel, -70),
  battery: hanging(shapes.battery, -60, {}, () => ({ charge: .8 })),
  facedown: hanging(shapes.facedown, -8, {}, () => aside(.365, .46)),
  stairs: hanging(shapes.stairs, -420, { shade: .4 }, () => ({ lit: 1 })),
  letter: hanging(shapes.letter, -120),
  turns: hanging(shapes.turns, -120),
  tick: hanging(shapes.ticked, -110),
  iphone: hanging(shapes.device, -110, {}, () => ({ device: { wide: .5, notch: true, across: 3, down: 4 } })),
  ipad: hanging(shapes.device, -110, {}, () => ({ device: { wide: .76, notch: false, across: 4, down: 4 } })),
  family: { shape: shapes.family, with: photo, view: (c) => ({ ...DAY, lens: 28, soft: .2, ...onFloor(photo(c).floor) }) },
  clock: { shape: shapes.clock, view: NIGHT, dark: true },
  night: { shape: shapes.letter, view: NIGHT, dark: true },
};

/** Builds a stage for a page. `made` is a scene; without one it is what the opening names. */
export function open(made, { count = 48, live = hidden } = {}) {
  const scene = made || SCENES[canvas.closest('.scene').dataset.shape] || SCENES.stacks, more = scene.with;
  scene.live = live;
  if (scene.shy === undefined) scene.shy = 130;
  scene.with = (c) => { const own = { area: area() }; return more ? { ...own, ...more({ ...c, ...own }) } : own; };
  document.body.classList.toggle('dark', !!scene.dark);
  const stage = window.stage = makeStage(canvas, { count, layers: 45, calm }), { context } = stage, tip = [0, 0], wanted = [0, 0];
  Object.assign(context, { music: new Array(16).fill(0), loud: [0, 0], open: 1, red: 1, tip, wheel: null, figures: [0, 0, 0, 0], blink: 1, day: 0, warm: light('#ffb84a').map((v) => v * 1.02) });
  delete context.wheel;
  stage.onFrame = (c, step) => {
    const now = c.now, hour = now.getHours();
    c.figures = [Math.floor(hour / 10), hour % 10, Math.floor(now.getMinutes() / 10), now.getMinutes() % 10];
    c.blink = now.getMilliseconds() < 500 ? 1 : .12; c.day = (hour * 60 + now.getMinutes()) / 1440;
    for (let i = 0; i < 16; i++) c.music[i] = .16 + .14 * Math.sin(c.time * (1.3 + i * .21) + i);
    c.loud[0] = c.music[0]; c.loud[1] = c.music[8];
    c.open = .6 + .4 * Math.sin(c.time * .8);
    for (const i of [0, 1]) tip[i] += (wanted[i] - tip[i]) * (1 - Math.exp(-step * 4));
    stage.onStep?.(c, step);
  };
  let ground = '';
  stage.onDraw = (view) => {
    const colour = '#' + view.background.map((v) => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0')).join('');
    if (colour !== ground) { ground = colour; document.documentElement.style.setProperty('--ground', colour); }
    stage.onLaid?.(view);
  };
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    stage.point(event.clientX - box.left, event.clientY - box.top);
    wanted[0] = (event.clientX / innerWidth - .5) * 18; wanted[1] = (event.clientY / innerHeight - .5) * -12;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => stage.point(null));
  new IntersectionObserver(([seen]) => stage.rest(!seen.isIntersecting)).observe(canvas);
  stage.go(scene);
  stage.start();
  pictures(stage, true);
  stage.onRestored = () => pictures(stage, true);
  return stage;
}
function hidden(o) { o.at = [0, 0, -900]; o.size = 0; o.turn = [0, 0, 0, 1]; o.light = 0; o.plain = [0, 0, 0, 0]; o.lamp = 0; o.glow = 0; o.aside = 1; o.page = 0; }

if (canvas?.closest('.scene')?.dataset.shape) { try { open(); } catch (error) { console.warn(error); document.body.classList.add('still'); } }
