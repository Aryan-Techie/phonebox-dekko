// The front page. The phone that works tells the crowd behind it what to do: a tap on it presses a key as large as a door.
import { calm } from './calm.js';
import { el, makeComputer } from './computer.js';
import { light } from './crowd.js';
import { ANYTHING, find, short, tooOld } from './find.js';
import { NAMES, PHONES, drawn, glass, phone as phoneOf } from './models.js';
import { JOBS, job, pictures } from './pictures.js';
import * as shapes from './shapes.js';
import { DAY, NIGHT, makeStage, onFloor } from './stage.js';
import { makeTurning } from './turning.js';

const { PAGES, THEMES, about, clamp, keyOf, mix, smooth, turned } = shapes;
const $ = (id) => document.getElementById(id), body = document.body, frame = $('demo'), phone = $('phone');
const ICONS = ['messages', 'mail', 'notes', 'terminal', 'editor', 'calendar', 'photos', 'files', 'sketches', 'publish', 'browser', 'team-chat', 'music', 'charts', 'settings'];
let mac = null, demo = null, themed = null, dnd = false, started = 0, picked = null, flip = null;

const sections = [...document.querySelectorAll('[data-scene]')], words = [...document.querySelectorAll('#story .words')];
let now = '';

// ---- where things stand. Wide: text and the phone on the left, the crowd on the right. Upright, on a phone: text, crowd, phone, one above the
// other. Short, on a phone that lies on its side: text on the left, the phone on the right, the crowd behind it
const probe = document.body.appendChild(Object.assign(document.createElement('i'), { id: 'probe' }));
const shape = { kind: 'wide', w: 1, h: 1, low: 1 };
const upright = () => shape.kind === 'upright';
function measure() {
  shape.w = innerWidth; shape.h = $('crowd').clientHeight || innerHeight; shape.low = probe.offsetHeight || innerHeight;
  shape.kind = shape.w < shape.low * .95 ? 'upright' : shape.low < 520 ? 'short' : 'wide';
  for (const kind of ['upright', 'short']) body.classList.toggle(kind, shape.kind === kind);
  for (const node of words) { const style = getComputedStyle(node); ends[node.parentNode.dataset.scene] = parseFloat(style.top) + node.offsetHeight - parseFloat(style.paddingBottom); }
}
const ends = {};      // where the text of every scene ends, on an upright page
/** The part of the page that belongs to the crowd, from its middle. */
function area(scene = now) {
  const { kind, w, h, low } = shape, up = (h - low) / 2;
  if (kind === 'upright') {      // what the text leaves free; too little of it, and the crowd stays out of the picture
    const top = Math.max(low * .3, (ends[scene] || low * .42) + (scene === 'top' ? 46 : 18)), bottom = low - phoneLong() * .5 - 30, free = bottom - top;
    return free > (scene === 'top' ? 130 : 78) ? { x: 0, y: h / 2 - (top + bottom) / 2, w: w * 1.02, h: free, tight: true, low: free < w * .74 } : { x: w * 3, y: 0, w, h: low * .3 };
  }
  if (kind === 'short') return { x: w * .24, y: up, w: w * .5, h: low * .9 };
  return { x: w * .255, y: up, w: w * .5, h: low * .8 };
}
const phoneLong = () => (shape.kind === 'upright' ? Math.min(shape.w * .94, shape.low * .6) : shape.kind === 'short' ? Math.min(shape.w * .47, shape.low * 1.2) : Math.min(shape.w * .43, shape.low * .74));
/** Beside the keyboard: where the phone that works stays while everything around it changes. */
function desk(o) {
  const { kind, w, h, low } = shape, room = low * .935 - (ends[now] || 0) - 26;
  const long = kind === 'wide' ? Math.min(phoneLong(), Math.max(phoneLong() * .6, room / .5)) : phoneLong(), high = long * .48, bottom = h / 2 - low;      // never over the text
  o.at[0] = kind === 'upright' ? 0 : kind === 'short' ? w * .245 : Math.max(24, w * .045) * 1.25 + long / 2 - w / 2;
  const down = kind === 'upright' ? Math.min(high * .8, Math.max(0, (ends[now] || 0) + 16 - (low - high - 22))) : 0;      // steps down where the text needs the room
  o.at[1] = bottom + high / 2 + (kind === 'wide' ? low * .065 : 22) - down; o.at[2] = 40;
  o.size = long / 144; o.turn = kind === 'wide' ? turned(-7, 6, 90) : turned(-5, 0, 90);
  o.page = PAGES.shortcuts; o.light = 0; o.plain = [0, 0, 0, 0]; o.lamp = 0; o.aside = 1; o.glow = 0;
}
/** Where the text needs the whole left side: the phone stands in front of the crowd. */
function aside(o) {
  desk(o);
  if (shape.kind !== 'wide') return;
  const { w, h, low } = shape, long = Math.min(w * .32, low * .56);
  o.at[0] = w / 2 - long / 2 - w * .085; o.at[1] = h / 2 - low + long * .24 + low * .09; o.at[2] = 170;
  o.size = long / 144; o.turn = turned(-8, -14, 90);
}
/** Stands up, in the middle of the others. `flip` is what somebody asked for with the button; else the way down the page says it. */
const rise = (c) => (flip ?? smooth((c.t - (upright() ? .3 : .34)) / .2));
function risen(o, c) {
  desk(o);
  const { kind, w, h, low } = shape, up = far('upright', rise(c)), a = uprightArea();
  const long = kind === 'wide' ? low * .8 : kind === 'short' ? low * .78 : Math.min(a.h * .8, w * 1.4), at = kind === 'upright' ? [0, a.y, 60] : [a.x, h / 2 - low * (kind === 'wide' ? .53 : .57), 60];
  for (const n of [0, 1, 2]) o.at[n] = mix(o.at[n], at[n], up);
  o.size = mix(o.size, long / 144, up);
  o.turn = kind === 'wide' ? turned(mix(-7, -5, up), mix(6, -13, up), 90 * (1 - up)) : turned(-5, -8 * up, 90 * (1 - up));
}
function front(o, c) {
  desk(o);
  if (shape.kind !== 'wide') return;
  const { w, h, low } = shape, up = c.time - started > .9 || calm;
  o.at[0] = w * .185; o.at[1] = h / 2 - low * .735 - (up ? 0 : low); o.at[2] = 90;
  o.size = Math.min(w * .47, low * .8) / 144; o.turn = turned(-12, -20, 90);
}
/** The queue of old phones: its floor, and the way it winds towards the one that works. */
function queue(c) {
  const { kind, w, h, low } = shape, u = w / 1440;
  if (kind === 'upright') { const a = area('top'); return { floor: { turn: about(1, 0, 0, 3 + Math.min(8, a.h / 32)), x: a.x, y: a.y - a.h / 2 - 8, z: 0 }, size: .62 * w / 390, points: [[w * 1.5, -1500], [w * .4, -1360], [-w * .62, -1050], [-w * .5, -760], [w * .3, -620], [w * .66, -420], [w * .1, -230], [-w * .42, -90], [-w * .3, 60]] }; }
  if (kind === 'short') return { floor: { turn: about(1, 0, 0, 20), x: 0, y: h / 2 - low * .8, z: 0 }, size: .62, points: [[w * .9, -1500], [w * .3, -1200], [w * .1, -900], [w * .4, -640], [w * .55, -380], [w * .1, -240], [w * .2, 0]] };
  return { floor: { turn: about(1, 0, 0, 20), x: 0, y: h / 2 - low * .8, z: 0 }, size: 1.35 * u,
    points: [[1500 * u, -3300], [560 * u, -2900], [330 * u, -2250], [900 * u, -1800], [1160 * u, -1330], [620 * u, -1010], [250 * u, -760], [470 * u, -440], [960 * u, -260], [1100 * u, 60], [700 * u, 200]] };
}

const wall = (deep) => ({ ground: [0, 0, 1, deep] });
const reached = {};
/** How far a chapter has come. Once left, it stays where it was: the phones that still wait for their flight must not stand up again. */
const far = (scene, value) => (now === scene ? reached[scene] = value : reached[scene] ?? value);
const SCENES = {
  top: { shape: shapes.chain, live: front, page: 'shortcuts', near: .5, delay: (i, n) => .25 * i / n, still: (c) => c.t > .6 || c.t < .24,
    with: (c) => ({ ...queue(c), step: 82, front: far('top', clamp((c.t - .4) / .34)) * (c.count + 1) }),
    view: () => ({ ...DAY, lens: 38, soft: .16, near: 3, ...onFloor(queue().floor) }) },
  shortcuts: { shape: shapes.keys, live: desk, page: 'shortcuts', shy: 130, view: { ...DAY, ...wall(-90) } },
  music: { shape: shapes.screen, live: desk, page: 'music', shy: 120, with: () => (shape.kind === 'wide' ? { area: { ...area('music'), x: shape.w * .3 } } : {}), view: { ...DAY, background: '#ecdcd2', ...wall(-150) } },
  live: { shape: shapes.iris, live: desk, page: 'shortcuts', view: { ...DAY, ...wall(-160) } },
  tasks: { shape: shapes.drums, live: desk, page: 'tasks', view: { ...DAY, shade: .6, background: '#dfe4dd', ...wall(-560) } },
  themes: { shape: shapes.wheel, live: desk, page: 'shortcuts', view: { ...DAY, ...wall(-70) } },
  upright: { shape: shapes.rising, live: risen, page: 'shortcuts', near: .5, with: (c) => ({ up: far('upright', rise(c)), area: uprightArea() }), view: { ...DAY, ...wall(-420) } },
  standby: { shape: shapes.clock, live: desk, page: 'shortcuts', dark: true, view: NIGHT, with: () => ({ area: shape.kind === 'wide' ? { ...area('standby'), x: shape.w * .24, w: shape.w * .485 } : area('standby') }) },
  phones: { shape: shapes.facedown, live: desk, page: 'shortcuts', shy: 150, with: () => ({ area: upright() ? area('phones') : { ...area('phones'), x: shape.w * (shape.kind === 'wide' ? .29 : .35), w: shape.w * .48 } }), view: { ...DAY, ...wall(-8) } },
  privacy: { shape: shapes.circle, live: desk, page: 'shortcuts', near: .4, with: () => ({ floor: circleFloor() }), view: () => ({ ...DAY, lens: 34, soft: .2, ...onFloor(circleFloor()) }) },
  install: { shape: shapes.stairs, live: aside, page: 'shortcuts', near: .4, with: (c) => ({ lit: calm ? 1 : far('install', c.t * 1.3), area: shape.kind === 'wide' ? { ...area('install'), x: shape.w * .285 } : area('install') }), view: { ...DAY, background: '#e6e7e9', shade: .4, ...wall(-420) } },
  read: { shape: shapes.stacks, live: desk, page: 'shortcuts', near: .4, with: () => ({ floor: pileFloor() }), view: () => ({ ...DAY, lens: 30, soft: .22, ...onFloor(pileFloor()) }) },
  end: { shape: shapes.letter, live: desk, page: 'standby', dark: true, view: NIGHT },
};
/** Around a phone that stands: on a phone all that the text leaves free, not only what lies above the one that works. */
function uprightArea() {
  const { kind, w, h, low } = shape;
  if (kind !== 'upright') return { x: w * (kind === 'wide' ? .235 : .25), y: h / 2 - low * .53, w: w * .56, h: low * .98 };
  const top = (ends.upright || low * .4) + 14, bottom = low - 16;
  return { x: 0, y: h / 2 - (top + bottom) / 2, w: w * 1.06, h: bottom - top, tight: true };
}
const pileFloor = () => { const a = area('read'); return { turn: about(1, 0, 0, 25), x: a.x, y: a.y - a.h * .36, z: 0 }; };
const circleFloor = () => { const a = area('privacy'); return { turn: about(1, 0, 0, 30), x: a.x, y: a.y - a.h * .14, z: 0 }; };

// ---- the stage
for (const [name, scene] of Object.entries(SCENES)) { const more = scene.with; scene.with = (c) => { const own = { area: area(name) }; return more ? { ...own, ...more({ ...c, ...own }) } : own; }; }
const stage = window.stage = makeStage($('crowd'), { count: 48, layers: 45, calm }), { context } = stage;
const FIRST = phoneOf('pixel-4a'), turning = makeTurning(stage, phone, frame);
stage.dress(stage.LIVE, drawn(FIRST));
context.meant = new Float32Array(48); context.pressed = new Array(15).fill(0); context.music = new Array(16).fill(0); context.loud = [0, 0];
context.open = 0; context.red = 0; context.roll = [0, 0, 0]; context.wheel = 0; context.blink = 1; context.day = 0; context.figures = [0, 0, 0, 0]; context.tip = [0, 0];
context.warm = light('#ffb84a').map((v) => v * 1.02);
const wanted = { open: 0, red: 0, roll: 0, wheel: 0, tip: [0, 0] }, touched = new Array(15).fill(-9);

measure();
addEventListener('resize', measure);
document.fonts.ready.then(measure);

/** Which part of the page one looks at, and how far into it. */
function look() {
  const line = shape.low * (upright() ? .5 : .56);
  let section = sections[0];
  for (const one of sections) if (one.getBoundingClientRect().top < line) section = one;
  const box = section.getBoundingClientRect();
  context.t = clamp((line - box.top) / box.height);
  if (section.dataset.scene !== now) arrive(section.dataset.scene);
  if (upright()) for (const { style, parentNode } of words) {      // there the text would have to pass behind the crowd, so it fades on the way
    const top = parentNode.getBoundingClientRect().top;
    style.opacity = clamp(1.25 - (top - 60) / (shape.low * .22));
  }
}

stage.onFrame = (c, step) => {
  look();
  const soft = (from, to, speed) => from + (to - from) * (calm ? 1 : 1 - Math.exp(-step * speed));
  for (let i = 0; i < 15; i++) context.pressed[i] = soft(context.pressed[i], c.time - touched[i] < .16 ? 1 : 0, c.time - touched[i] < .16 ? 40 : 7);
  const heard = window.sound?.spectrum(16), playing = mac?.playing;
  for (let i = 0; i < 16; i++) context.music[i] = soft(context.music[i], heard ? Math.max(0, heard[i] - .18) * 1.25 : playing ? .25 + .2 * Math.sin(c.time * (2 + i * .3) + i) : .03 + .03 * Math.sin(c.time * .8 + i * .7), heard ? 22 : 4);
  context.loud[0] = (context.music[0] + context.music[1]) / 2; context.loud[1] = (context.music[8] + context.music[11]) / 2;
  context.open = soft(context.open, wanted.open, 5); context.red = soft(context.red, wanted.red, 6);
  for (let i = 0; i < 3; i++) context.roll[i] = soft(context.roll[i], wanted.roll * 22.5 + (c.t - .4) * [70, -52, 60][i], 3.4 - i * .5);
  context.wheel = soft(context.wheel, wanted.wheel + c.t * 26, 3.2);
  for (let i = 0; i < 48; i++) context.meant[i] = soft(context.meant[i], fits.has(NAMES[i]) ? 1 : 0, 6);
  for (const i of [0, 1]) context.tip[i] = soft(context.tip[i], wanted.tip[i], 4);
  const time = c.now, hour = time.getHours();
  context.figures = [Math.floor(hour / 10), hour % 10, Math.floor(time.getMinutes() / 10), time.getMinutes() % 10];
  context.blink = time.getMilliseconds() < 500 ? 1 : .12; context.day = (hour * 60 + time.getMinutes()) / 1440;
};
let ground = '';
stage.onDraw = (view) => {
  const colour = '#' + view.background.map((v) => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0')).join('');
  if (colour !== ground) { ground = colour; document.documentElement.style.setProperty('--ground', colour); }
  turning.place();
};

// ---- the jobs on the board come from the list on the phone
const COLOURS = { 4: '#ff453a', 3: '#ff9f0a', 2: '#0a84ff' };
let finished = [];
function jobs() {
  if (!mac) return;
  const open = mac.tasks.today.concat(mac.tasks.inbox), list = [...finished.slice(-4).map((text) => [text, true]), ...open.map((task) => [task.text || task.title || task.content, false, COLOURS[task.priority]])];
  for (let i = 0; i < JOBS; i++) job(stage.crowd, i, ...list[i % list.length]);
  stage.touch();
}

// ---- what the phone runs, the page does
const note = $('note');
let quiet = 0;
function say(text, ms = 5000) { clearTimeout(quiet); note.textContent = text; note.classList.toggle('told', !!text); if (ms) quiet = setTimeout(() => say('', 0), ms); }
function press(name) { const key = ICONS.indexOf(name); if (key >= 0) touched[key] = context.time; stage.touch(); }

function followed(id, value) {
  if (id.startsWith('open-')) {
    const name = id.slice(5);
    if (!computer.labels[name]) return;
    press(name);
    if (name === 'publish' && computer.isShown('publish')) computer.quit('publish');
    const shown = computer.toggle(name);
    say(name === 'publish' ? 'That tile runs a command. The phone ticks when it went well.' : shown ? `${computer.labels[name]} is open. Tap its tile again to put it away.` : `${computer.labels[name]} is out of the way. Its dot says that it still runs.`);
    return;
  }
  if (id.startsWith('close-')) { const name = id.slice(6); press(name); if (computer.labels[name]) { computer.quit(name); say(`${computer.labels[name]} has quit.`); } return; }
  switch (id) {
    case 'play': case 'next': case 'previous': case 'seek': case 'song': sound.follow(mac); computer.refresh(); break;
    case 'volume': case 'mute': sound.follow(mac); if (!mac.muted) sound.tick(); say(mac.muted ? 'Muted' : `Volume ${Math.round(mac.volume)}%`, 2000); break;
    case 'output': sound.follow(mac); say(['', 'Laptop speakers', 'Headphones, with more bass', 'The monitor’s small speakers'][value] || '', 3000); break;
    case 'dnd': dnd = mac.data.push['dekko-dnd'].data.on; say(dnd ? 'Do Not Disturb is on' : 'Do Not Disturb is off', 3000); break;
    case 'screenshot': sound.puff(.09, 7000, 900, .7); body.append(el('div', { className: 'flash', onanimationend() { this.remove(); } })); say('Screenshot taken. On your computer this opens its own screenshot tool.'); break;
    case 'microphone': say(mac.live.muted ? 'Muted for every app at once' : 'The microphone is on again', 3500); break;
    case 'sleep': if (mac.playing) mac.run('play'); mac.lock(true); break;
    case 'join': if (!computer.isShown('team-chat')) mac.run('open-team-chat'); break;
    case 'task-done': { const task = tasksBefore.find((item) => String(item.n) === String(value)); if (task) finished.push(task.text || task.title || task.content); wanted.roll++; setTimeout(jobs, 350); setTimeout(() => computer.refresh(), 700); break; }
  }
  lamps();
}
let tasksBefore = [];
function lamps() {
  const on = !!mac?.live.microphone.length;
  wanted.red = on && !mac.live.muted ? 1 : 0; wanted.open = on ? (mac.live.muted ? .25 : 1) : .55;
  stage.touch();
}

const computer = window.computer = makeComputer({
  onQuit(name) {
    if (mac.running.delete(name)) mac.push('running', [...mac.running]);
    if (name === 'team-chat' && mac.live.microphone.length) mac.call(false);
  },
  onTheme({ background, accent }) { const b = [1, 3, 5].map((at) => parseInt(background.slice(at, at + 2), 16)); wear({ background, accent, foreground: b[0] * .299 + b[1] * .587 + b[2] * .114 > 128 ? '#1b1b22' : '#f2f2f6' }); chosen = true; },
});
let chosen = false;
function wear(theme) {
  themed = theme;
  mac.push('theme', theme || false);
  [...$('dots').children].forEach((dot, i) => { dot.setAttribute('aria-pressed', String(dot.theme === theme)); if (dot.theme === theme) wanted.wheel = i * 40 + 90 + 20; });
  stage.touch();
}

/** Turns the phone to a page. The pages do not hear it while they still load, so the phone is told, too. */
function turn(page) { if (mac) { mac.go(page); demo.show(page); } }
const dressAs = (one) => { stage.dress(stage.LIVE, drawn(one)); turning.wear(one); stage.touch(); };
const ARRIVE = {
  upright() { if (!picked) dressAs(phoneOf('iphone-x')); },
  live() { setTimeout(() => { if (now === 'live' && !mac.live.microphone.length) mac.call(true); }, 700); },
  music() { sound.prepare(); },
  themes() { if (!themed) wear($('dots').children[1].theme); },
  standby() { if (mac.playing) mac.run('play'); mac.lock(true); },
};
const LEAVE = {
  upright() { flip = null; if (!picked) dressAs(FIRST); },
  live() { if (mac.live.microphone.length) mac.call(false); },
  themes() { if (!chosen) wear(null); },
  standby() { mac.lock(false); },
};
let told = '';
function tell() {      // the phone follows a little later, when it is clear that one stays
  if (!mac || told === now) return;
  LEAVE[told]?.();
  told = now;
  turn(SCENES[now].page);
  ARRIVE[now]?.();
  lamps();
}
let settle = 0;
function arrive(scene) {
  now = scene;
  stage.go(SCENES[scene]);
  body.dataset.now = scene; $('tag').textContent = '';
  body.classList.toggle('dark', !!SCENES[scene].dark);
  clearTimeout(settle);
  settle = setTimeout(tell, 260);
}

// ---- the phone starts
function start() {
  demo = frame.contentWindow.demo;
  mac = demo.mac;
  const act = mac.run.bind(mac), next = mac.change.bind(mac), call = mac.call.bind(mac);
  if (mac.playing) act('play');      // nothing plays before somebody asks for it, and nothing is open
  mac.position = 0;
  mac.running.clear();
  mac.push('running', []);
  mac.push('theme', false);
  mac.tick();
  const label = () => { songButton.textContent = mac.playing ? 'Pause' : 'Play the song'; callButton.textContent = mac.live.microphone.length ? 'End the call' : 'Start a call'; muteButton.hidden = !mac.live.microphone.length; muteButton.textContent = mac.live.muted ? 'Unmute' : 'Mute'; };
  mac.run = (id, value) => { tasksBefore = mac.tasks.today.concat(mac.tasks.inbox); act(id, value); followed(id, value); label(); };
  mac.change = (step) => { next(step); if (mac.playing) setTimeout(() => followed('song')); };      // the next song by itself, too
  mac.call = (on, camera) => { call(on, camera); if (!on && computer.isShown('team-chat')) computer.quit('team-chat'); lamps(); label(); };
  mac.onLock = (on) => { lockButton.textContent = on ? 'Unlock the computer' : 'Lock the computer'; };
  computer.start(mac);

  const button = (where, text, action) => $('acts-' + where).appendChild(el('button', { type: 'button', textContent: text, onclick: action }));
  const onPhone = (id) => () => { mac.go('shortcuts'); mac.run(id); };
  button('shortcuts', 'Open Notes', onPhone('open-notes'));
  button('shortcuts', 'Run a command', onPhone('open-publish'));
  const songButton = button('music', 'Play the song', () => { mac.go('music'); mac.run('play'); });
  button('music', 'Next song', () => mac.run('next'));
  button('upright', 'Turn it', () => { flip = turning.stands ? 0 : 1; stage.touch(); });
  const callButton = button('live', 'Start a call', () => mac.call(!mac.live.microphone.length)), muteButton = button('live', 'Mute', () => mac.run('microphone'));
  const lockButton = button('standby', 'Lock the computer', () => mac.lock(!mac.locked));
  label();

  for (const [id, theme] of [['dekko', null], ...Object.entries(demo.themes)]) {
    const dot = $('dots').appendChild(el('button', { type: 'button', title: theme ? theme.name : 'Dekko', 'aria-label': theme ? theme.name : 'Dekko', 'aria-pressed': String(!theme), onclick() { chosen = true; wear(theme); } }));
    dot.theme = theme;
    dot.dataset.id = id;
    dot.style.background = theme ? `linear-gradient(135deg, ${theme.background} 50%, ${theme.accent} 50%)` : 'linear-gradient(135deg, #000 50%, #ffb84a 50%)';
  }

  sound.onBlocked = (blocked) => { if (blocked && mac.playing) say('Your browser holds the sound back. Tap anywhere to hear it.'); };
  addEventListener('pointerdown', () => sound.resume());
  phone.addEventListener('pointerenter', sound.prepare, { once: true });
  body.classList.add('ready');
  measure();      // there are more buttons now
  jobs();
  tell();
}

// ---- which phone is yours? The drawer turns over what fits, and the phone that works becomes the one you pick
const finder = $('finder').elements.q, found = $('fits'), nothing = found.innerHTML;
const fits = new Set();
function become(id) {
  const one = picked = phoneOf(id), [sw, sh] = glass(one), across = Math.round(sh / 5), down = Math.round(sw / 3);
  dressAs(one);
  fits.clear(); fits.add(id);
  finder.value = one.name;
  found.replaceChildren(`Yours has keys of ${across} by ${down} mm and an ${one.panel === 'LCD' ? 'LCD' : 'OLED'} screen. `, el('a', { href: `/phones/${id}/`, textContent: `More about the ${one.name}` }), ', or ', el('a', { href: `/cv/?phone=${id}`, textContent: 'write its CV' }), '.');
  measure();
  stage.touch();
}
finder.addEventListener('input', () => {
  const list = find(finder.value);
  fits.clear();
  for (const i of list) fits.add(PHONES[i].id);
  if (!finder.value.trim()) found.innerHTML = nothing;
  else if (tooOld(finder.value)) found.replaceChildren(tooOld(finder.value));
  else if (!list.length) found.replaceChildren('Not in our list, which does not mean no. ' + ANYTHING);
  else found.replaceChildren(...list.slice(0, 4).map((i) => el('button', { type: 'button', textContent: short(PHONES[i].name), onclick: () => become(PHONES[i].id) })));
  measure();
  stage.touch();
});
$('finder').addEventListener('submit', (event) => { event.preventDefault(); const [first] = find(finder.value); if (first !== undefined) become(PHONES[first].id); });
const tag = $('tag'), NAMED = new Set(['top', 'phones', 'privacy', 'install', 'read']);
let over = 0;
/** Says which phone it is that one points at. */
function name(event) {
  const i = NAMED.has(now) && event.target.closest && !event.target.closest('a, button, input, .window, #phone, header') ? stage.under(event.clientX, event.clientY) : -1;
  tag.textContent = i >= 0 ? `${phoneOf(NAMES[i]).name}, ${phoneOf(NAMES[i]).year}` : '';
  if (i >= 0) tag.style.transform = `translate(${event.clientX}px, ${event.clientY - 22}px) translate(-50%, -100%)`;
  document.body.style.cursor = i >= 0 && now === 'phones' ? 'pointer' : '';
}

// ---- pointer: the crowd leans away from it, and a key of the wall can be pressed itself
addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  stage.point(event.clientX, event.clientY);
  cancelAnimationFrame(over); over = requestAnimationFrame(() => name(event));
  wanted.tip = [(event.clientX / innerWidth - .5) * 18, (event.clientY / innerHeight - .5) * -12];
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => stage.point(null));
addEventListener('click', (event) => {
  if (now === 'phones' && !event.target.closest('a, button, input, .window, #phone, header')) { const i = stage.under(event.clientX, event.clientY); if (i >= 0) become(NAMES[i]); return; }
  if (now !== 'shortcuts' || !mac || event.target.closest('a, button, input, .window, #phone, header')) return;
  const key = keyOf(stage.under(event.clientX, event.clientY));
  if (key >= 0) mac.run('open-' + ICONS[key]);
});

for (const button of document.querySelectorAll('.command button')) button.addEventListener('click', async () => {
  await navigator.clipboard.writeText(button.previousElementSibling.textContent);
  button.textContent = 'Copied';
  setTimeout(() => { button.textContent = 'Copy'; }, 1600);
});

// on a phone: take the page along to the computer that will run it
$('carry').addEventListener('click', async () => {
  const url = 'https://dekko.aroice.in/#install';
  try {
    if (navigator.share) { await navigator.share({ title: 'Dekko', text: 'Your old phone as a touch panel. Install it on your computer:', url }); return; }
    await navigator.clipboard.writeText(url);
    $('carry').textContent = 'Link copied';
  } catch { /* they changed their mind */ }
});

// on a phone one can see it as large as it will be
$('fill').addEventListener('click', async () => {
  demo?.edges([0, 0, 0, 0]);
  try { await frame.requestFullscreen({ navigationUI: 'hide' }); } catch { location.href = '/demo.html?bare'; }
});
addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) turning.fit(); });

started = performance.now() / 1000;
look();
stage.start();
const lit = pictures(stage, !mac);
stage.onRestored = () => { pictures(stage, !mac); jobs(); };
frame.addEventListener('load', () => { if (frame.contentWindow.demo) start(); });
lit.catch(() => {}).then(() => { frame.src = '/demo.html?bare'; });      // one after the other: on a slow connection both would come late
void mix; void smooth; void THEMES;
