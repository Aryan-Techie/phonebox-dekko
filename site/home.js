// The tour, /tour/: one real phone. Three photos of it, the room of each and the phone cut out of it, and in its screen the panel that works.
// Every picture hangs on the four corners of that screen. Where they go, the phone goes: so one photo turns into the next while the light is low.
// On a computer all of that follows the scrolling. A phone cannot draw so much for every step of a finger: there the text alone follows it, and at
// the change of an act the light goes out for a moment, the next photo is put up, and the light comes back ("hand").
import { APPS } from './apps.js';
import { calm } from './calm.js';
import { PLACES } from './places.js';
import { boxFor, css, finger, inverse, laid, square, times } from './screen.js';

const $ = (id) => document.getElementById(id), root = document.documentElement, body = document.body;
const el = (tag, props = {}, ...kids) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids); return node; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const hand = matchMedia('(pointer: coarse)').matches;      // home.css asks the same
const phone = $('phone'), stage = $('stage'), frame = $('demo'), glass = $('glass'), wall = $('wall'), title = document.querySelector('h1.sign'), words = $('words'), note = $('note'), after = $('after');

// ---- the acts: which photo, whether it is seen in a mirror, how much light is left in the room, and the sign on the wall
const ACTS = {
  top: { scene: 'side', light: .82 },
  shortcuts: { scene: 'clock', flip: true, light: .86, sign: 'Operator' },
  music: { scene: 'desk', light: .9, sign: 'DJ' },
  tasks: { scene: 'side', flip: true, light: .8, sign: 'Clerk' },
  agents: { scene: 'clock', flip: true, light: .8, sign: 'Foreman' },
  live: { scene: 'desk', light: .8, sign: 'Doorman' },
  themes: { scene: 'clock', flip: true, light: .8, sign: 'In uniform' },
  standby: { scene: 'clock', light: .27, sign: 'Night watch' },
  phones: { scene: 'side', flip: true, light: .82, sign: 'Yours' },
  end: { scene: 'side', light: .82, sign: 'देखो', lang: 'hi' },
};
const sections = [...document.querySelectorAll('[data-act]')], acts = sections.map((node) => ({ id: node.dataset.act, node, sheet: node.querySelector('.sheet'), ...ACTS[node.dataset.act] }));
const BONE = '#f1eee6';
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const swap = ([a, b, c, d]) => [b, a, d, c];

// ---- the pictures. Each is fetched when its act comes near
const looks = new Map();
function look({ scene, flip }) {
  const key = scene + (flip ? '-' : '');
  if (!looks.has(key) && hand) {      // as large as they are seen, not as large as the photo is: Safari keeps every pixel of a box, however small it is drawn
    const one = { room: el('img', { src: `/desk/${scene}-room-small.webp`, alt: '' }), body: el('img', { src: `/desk/${scene}-phone.webp`, alt: '' }) };
    one.ready = Promise.all([one.room.decode(), one.body.decode()]).catch(() => {});
    $('rooms').append(one.room); $('bodies').append(one.body);
    looks.set(key, one);
  }
  if (!looks.has(key)) {
    const { room, phone: [x, y, w, h], screen } = PLACES[scene];
    const one = { room: el('i'), body: el('i'), home: inverse(square(screen.map(([a, b]) => [a - x, b - y]))) };
    Object.assign(one.room.style, { width: room[0] + 'px', height: room[1] + 'px', backgroundImage: `url(/desk/${scene}-room.webp)` });
    Object.assign(one.body.style, { width: w + 'px', height: h + 'px', backgroundImage: `url(/desk/${scene}-phone.webp)` });
    $('rooms').append(one.room); $('bodies').append(one.body);
    looks.set(key, one);
  }
  return looks.get(key);
}

// ---- where everything is in this window
let W = 0, H = 0, tall = false, box = [780, 360], shown = scrollY, base = 0;
function place(act) {
  const { screen } = PLACES[act.scene], side = Math.max(22, W * .045), first = act.id === 'top' || act.id === 'end', low = !tall && H < 520, small = tall && H < 720;
  const middle = [0, 1].map((i) => screen.reduce((sum, p) => sum + p[i], 0) / 4), across = Math.max(...screen.map((p) => p[0])) - Math.min(...screen.map((p) => p[0]));
  const wide = tall ? Math.min(W * .98, H * (small ? .52 : .58)) : low ? Math.min(W * .56, H * 1.22) : Math.min(W * .6, H), s = wide / 1.1096 / across;
  let cx = tall ? W / 2 : W * .965 - wide / 2;
  if (!tall) cx = Math.min(cx, s * middle[0]);                                    // a very wide window: the room must reach its far end
  if (act.flip) cx = W - cx;
  const cy = tall ? H * (small ? (first ? .44 : .385) : first ? .47 : .415) : H * (first ? .69 : .635), f = act.flip ? -s : s, x = cx - f * middle[0], y = cy - s * middle[1];
  const corners = screen.map(([a, b]) => [x + f * a, y + s * b]);
  act.quad = act.flip ? swap(corners) : corners;
  act.room = `translate(${x}px,${y}px) scale(${f},${s})`;
  act.photo = { x, y, f, s };
  act.top = (at_) => { const [[x0, y0], [x1, y1]] = act.quad; return mix(y0, y1, clamp((at_ - x0) / (x1 - x0))) - wide * .034; };      // the upper edge of its case
  act.reach = [Math.min(...act.quad.map((p) => p[0])), Math.max(...act.quad.map((p) => p[0]))];
  act.wide = wide; act.side = side; act.middle = [cx, cy];
}

/** A sign stands behind the phone: as large as the wall allows, its feet hidden by the upper edge of the phone. */
function hang(sign, act) {
  sign.style.fontSize = '100px'; sign.style.transform = '';
  const em = sign.offsetWidth / 100, hindi = sign.lang === 'hi', cap = hindi ? .98 : .69, room = W - 2 * act.side, head = tall ? 74 : H < 520 ? 52 : 84;
  const feet = hindi ? .02 : .13, edge = act.top(clamp(act.middle[0], ...act.reach));
  const size = Math.min(room / em, (edge - head) / (cap * (1 - feet)), W * (tall ? .52 : .34)), wide = em * size;
  const x = clamp(act.middle[0] - wide / 2, act.side, W - act.side - wide), from = Math.max(x, act.reach[0]), to = Math.min(x + wide, act.reach[1]);
  const y = act.top((from + to) / 2) + cap * size * feet;
  sign.style.fontSize = size + 'px';
  sign.style.transform = `translate(${x - size * .03}px,${y - base * size}px)`;
}
const signs = new Map();
for (const act of acts) if (act.sign) { const sign = el('span', { className: 'sign', lang: act.lang || '' }, el('b', { textContent: act.sign })); if (!act.lang) sign.removeAttribute('lang'); words.append(sign); signs.set(act.id, sign); }
const told = el('span', { className: 'sign down' }, el('b')); words.append(told);

function measure() {
  const width = root.clientWidth, height = hand ? sections[0].firstElementChild.offsetHeight : Math.min(innerHeight, stage.getBoundingClientRect().height) || innerHeight;      // a sheet is 100svh high: that stays when a phone folds its address bar away
  W = width; H = height; tall = W / H <= 1.05;
  if (!base) { const line = el('span', { className: 'sign' }, el('b', { textContent: 'H' })), foot = el('i'); foot.style.cssText = 'display:inline-block;width:1px;height:0'; line.firstChild.append(foot); words.append(line); base = (foot.getBoundingClientRect().bottom - line.getBoundingClientRect().top) / 100; line.remove(); }
  for (const act of acts) { place(act); act.from = act.node.getBoundingClientRect().top + scrollY; if (signs.has(act.id)) hang(signs.get(act.id), act); }
  acts.forEach((act, i) => {      // the way to the next act: the last window's height before it. The last one is prepared while the table covers the room
    const next = acts[i + 1];
    if (!next) { act.start = act.stop = Infinity; return; }
    const covered = after.offsetTop > act.node.offsetTop && after.offsetTop < next.node.offsetTop;
    act.start = covered ? after.getBoundingClientRect().top + scrollY : next.from - H;
    act.stop = covered ? next.from - H : next.from;
  });
  const size = boxFor(acts[0].wide);
  if (size[0] !== box[0]) { box = size; phone.style.width = size[0] + 'px'; phone.style.height = size[1] + 'px'; }
  after.from = after.getBoundingClientRect().top + scrollY; after.to = after.from + after.offsetHeight;
  if (told.dataset.label) hang(told, now);
  if (hand) put();
  wake();
}

/** The sign of this act, and none of the others. */
function raise() {
  title.classList.toggle('gone', now.id !== 'top');      // not hidden: it stays the page's heading for a screen reader
  for (const [id, sign] of signs) sign.style.visibility = id === now.id ? 'visible' : 'hidden';
  told.style.visibility = told.dataset.label ? 'visible' : 'hidden';
}

// ---- one picture of it
const glow = { colour: [255, 255, 255], strength: 0, to: { colour: [255, 255, 255], strength: 0 }, room: 1, dim: 1 }, lean = { x: 0, y: 0, toX: 0, toY: 0 };
let now = acts[0], matrix = null, asked = 0, before = 0, settle = 0;
function draw(time) {
  asked = 0;
  const passed = Math.min(60, time - before || 16), ease = 1 - Math.exp(-passed / 70), slow = 1 - Math.exp(-passed / 190);
  before = time;
  const goal = scrollY;
  shown = calm || Math.abs(goal - shown) < .4 || Math.abs(goal - shown) > H * 3 ? goal : mix(shown, goal, ease);
  let i = acts.findIndex((act) => shown < act.stop);
  if (i < 0) i = acts.length - 1;
  const a = acts[i], b = acts[i + 1], t = b ? clamp((shown - a.start) / (a.stop - a.start)) : 0;
  const here = t > .5 ? b : a;
  if (here !== now) { now = here; clearTimeout(settle); settle = setTimeout(arrive, 130); }

  // the light goes down, the phone turns, the light comes back
  const low = .025, light = t < .5 ? mix(a.light, low, soft(t / .32)) : mix(low, b.light, soft((t - .68) / .32));
  glow.dim = mix(glow.dim, glow.room, slow);
  const lit = light * glow.dim;
  $('dusk').style.opacity = 1 - lit;
  const turn = calm ? +(t > .5) : soft((t - .22) / .56), quad = b && t ? a.quad.map((p, k) => [mix(p[0], b.quad[k][0], turn), mix(p[1], b.quad[k][1], turn)]) : a.quad;
  const cx = quad.reduce((sum, p) => sum + p[0], 0) / 4, cy = quad.reduce((sum, p) => sum + p[1], 0) / 4;
  matrix = laid(quad, box);
  phone.style.transform = css(matrix);
  const over = b ? soft((turn - .35) / .3) : 0, first = look(a), second = b && t > 0 ? look(b) : null;
  for (const one of looks.values()) if (one !== first && one !== second) one.room.style.visibility = one.body.style.visibility = 'hidden';
  const put = (one, act, room, solid) => {
    one.room.style.visibility = room ? 'visible' : 'hidden'; one.room.style.opacity = room; one.room.style.transform = act.room;
    one.body.style.visibility = solid ? 'visible' : 'hidden'; one.body.style.opacity = solid;
    one.body.style.transform = css(times(square(act.flip ? swap(quad) : quad), one.home));
  };
  put(first, a, clamp((.58 - t) / .16), over < 1 ? 1 : 0);
  if (second) { put(second, b, clamp((t - .42) / .16), over); $('bodies').append(second.body === $('bodies').lastChild ? '' : second.body); }
  $('bodies').style.filter = `brightness(${clamp(.34 + lit * .82, .3, 1.05).toFixed(3)})`;

  // what is on the screen falls on the wall
  let strength = glow.to.strength;
  if (now.id === 'music' && window.sound?.state.heard) { const beat = sound.spectrum(8); if (beat) strength *= .72 + .7 * (beat[0] + beat[1]) / 2; }
  glow.strength = mix(glow.strength, strength * (1 - soft(t < .5 ? t / .45 : (1 - t) / .45)), now.id === 'music' ? .3 : slow);
  glow.colour = glow.colour.map((v, k) => mix(v, glow.to.colour[k], slow));
  const colour = glow.colour.map(Math.round).join(',');
  $('tint').style.cssText = `opacity:${(glow.strength * .95).toFixed(3)};background:radial-gradient(circle at ${cx | 0}px ${cy | 0}px,rgb(${colour}),rgba(${colour},.75) ${a.wide * .7 | 0}px,rgba(${colour},.2) ${a.wide * 1.5 | 0}px)`;
  $('shine').style.cssText = `opacity:${(glow.strength * .5).toFixed(3)};background:radial-gradient(circle at ${cx | 0}px ${cy - a.wide * .1 | 0}px,rgb(${colour}) ${a.wide * .2 | 0}px,rgba(${colour},0) ${a.wide * .95 | 0}px)`;

  // the sign: it changes while it is dark
  raise();
  lean.x = mix(lean.x, lean.toX, slow); lean.y = mix(lean.y, lean.toY, slow);
  wall.style.transform = lean.x || lean.y ? `translate(${(lean.x * -13).toFixed(2)}px,${(lean.y * -5).toFixed(2)}px)` : '';

  // the text beside it
  acts.forEach((act) => {
    const seen = act === a ? (b === acts.at(-1) ? 1 : 1 - soft(t / .3)) : act === b ? soft((t - .7) / .28) : 0;
    if (act.seen !== seen) { act.seen = seen; act.sheet.style.opacity = seen; act.sheet.style.visibility = seen ? '' : 'hidden'; act.sheet.classList.toggle('now', seen > .5); }
  });
  body.classList.toggle('past', scrollY > after.from - 60 && scrollY < after.to - 60);
  body.dataset.now = now.id;
  body.classList.add('placed');

  const moving = shown !== goal || Math.abs(glow.strength - strength) > .004 && t < .02 || Math.abs(glow.dim - glow.room) > .004 || Math.abs(lean.x - lean.toX) + Math.abs(lean.y - lean.toY) > .004
    || glow.colour.some((v, k) => Math.abs(v - glow.to.colour[k]) > 1) || (now.id === 'music' && window.sound?.state.heard);
  if (moving && !document.hidden) wake();
}
function wake() { if (!asked) asked = requestAnimationFrame(hand ? step : draw); }
function shine(hex, strength, room = 1) { if (hand) cast(hex, strength, room); else { if (hex) glow.to.colour = rgb(hex); glow.to.strength = strength; glow.room = room; wake(); } }

// ---- the same on a phone. While a finger scrolls, nothing here is written until another act is reached
const lamps = [$('tint'), $('shine')].map((node) => ({ node, act: '', hex: '' }));
let read = null, lamp = 0, covered = false, past = false;
function step() {
  asked = 0;
  const y = scrollY;
  let i = acts.findIndex((act) => y < act.stop);
  if (i < 0) i = acts.length - 1;
  const a = acts[i], b = acts[i + 1], t = b ? clamp((y - a.start) / (a.stop - a.start)) : 0, last = b === acts.at(-1);
  const text = t < (last ? .5 : .16) ? a : t > (last ? .5 : .62) ? b : null, here = t > .5 ? b : a;
  if (text !== read) { read?.sheet.classList.remove('now'); text?.sheet.classList.add('now'); read = text; }
  if (covered !== (y > after.from + 8 && y < after.to - H - 200)) { covered = !covered; stage.style.visibility = covered ? 'hidden' : ''; }      // the table lies over all of it
  if (past !== (y > after.from - 60 && y < after.to - 60)) { past = !past; body.classList.toggle('past', past); }
  if (here !== now) { now = here; change(); }
}
/** The light goes out, the next photo is put up, the light comes back. Whoever goes on scrolling meets the light where they stop. */
function change() {
  const wanted = now, dark = new Promise((done) => setTimeout(done, calm || covered ? 0 : 190));
  if (!calm) stage.classList.add('dark');
  Promise.all([dark, Promise.race([look(wanted).ready, new Promise((done) => setTimeout(done, 900))])]).then(() => {
    if (wanted !== now) return;      // another act was reached meanwhile, and brings the light back itself
    arrive(); put();
    let left = 5;      // a browser holds pictures back while something fades over what is not painted yet: paint in the dark, then the light
    const light = () => { if (wanted === now) { if (left--) requestAnimationFrame(light); else stage.classList.remove('dark'); } };
    light();
  });
}
/** Everything of an act where it belongs. */
function put() {
  const { x, y, f, s } = now.photo, one = look(now), { room, phone: [left, top, wide, high] } = PLACES[now.scene];
  matrix = laid(now.quad, box);
  phone.style.transform = css(matrix);
  for (const other of looks.values()) other.room.style.visibility = other.body.style.visibility = other === one ? 'visible' : 'hidden';
  Object.assign(one.room.style, { width: `${room[0] * s}px`, height: `${room[1] * s}px`, transform: `translate(${x}px,${y}px) scale(${Math.sign(f)},1)` });
  Object.assign(one.body.style, { width: `${wide * s}px`, height: `${high * s}px`, transform: `translate(${x + left * f}px,${y + top * s}px) scale(${Math.sign(f)},1)` });
  for (const each of lamps) if (each.act !== now.id) { each.act = ''; Object.assign(each.node.style, { visibility: 'hidden', opacity: 0, background: 'none' }); }      // the wall of another photo
  raise();
  body.dataset.now = now.id;
  one.ready.then(() => body.classList.add('placed'));      // until then home.css shows the first room
}
/** The light of the screen on the wall. It is mixed into a second picture of the room, once, and that one fades in over the first: two of them, so that one colour can follow another. */
function cast(hex, strength, room) {
  if (hex && (lamps[lamp].hex !== hex || lamps[lamp].act !== now.id)) {
    lamps[lamp].node.style.opacity = 0;
    lamp = 1 - lamp;
    Object.assign(lamps[lamp], { hex, act: now.id });
    const { x, y, f, s } = now.photo, turned = f < 0, [width, height] = PLACES[now.scene].room, colour = rgb(hex).join(), w = now.wide, low = y + height * s, at = (up) => `circle at ${turned ? W - now.middle[0] : now.middle[0]}px ${now.middle[1] - w * up}px`;
    Object.assign(lamps[lamp].node.style, {      // as large as the window, and turned around in it: a layer of its own should not be larger than what is seen
      visibility: 'visible', transform: turned ? 'scale(-1,1)' : '',
      background: `linear-gradient(#0b0b0b00 ${low - w * .5}px,#0b0b0b ${low - w * .06}px),radial-gradient(${at(.1)},rgba(${colour},.5) ${w * .2}px,rgba(${colour},0) ${w * .95}px),radial-gradient(${at(0)},rgba(${colour},.95),rgba(${colour},.71) ${w * .7}px,rgba(${colour},.19) ${w * 1.5}px),`
        + `url(/desk/${now.scene}-room-small.webp) ${turned ? W - x : x}px ${y}px / ${width * s}px ${height * s}px no-repeat`,
      backgroundBlendMode: 'normal, screen, color, normal',
    });
  }
  lamps[lamp].node.style.opacity = strength;
  const lit = Math.min(1, now.light * room);
  $('dusk').style.opacity = 1 - lit;
  look(now).body.style.filter = lit < .7 ? `brightness(${(.34 + lit * .82).toFixed(2)})` : '';
}

// ---- what a tap on the phone does to the wall
let telling = 0;
/** Another sign for a while. The one of the act steps down behind the phone. */
function tell(label, colour = BONE, ms = 2600) {
  clearTimeout(telling);
  told.act = now; told.dataset.label = label; told.firstChild.textContent = label; told.style.color = `color-mix(in srgb, ${colour} 14%, ${BONE})`;
  hang(told, now);
  told.classList.add('down'); void told.offsetWidth; told.classList.remove('down');
  title.classList.add('down'); signs.get(now.id)?.classList.add('down');
  telling = setTimeout(quiet, ms);
  raise(); wake();
}
function quiet() {
  clearTimeout(telling);
  told.classList.add('down'); title.classList.remove('down'); for (const sign of signs.values()) sign.classList.remove('down');
  telling = setTimeout(() => { told.dataset.label = ''; raise(); }, 300);
  usual(); wake();
}
const COVERS = ['#ff7a45', '#35b8a4', '#7a63ff'];
let theme = '';
/** The AI session with a question. */
const asking = () => mac?.data.work.sessions.find((one) => one.status === 'waiting');
/** The light an act has when nobody touches anything. */
function usual() {
  if (now.id === 'music') shine(COVERS[mac?.song ?? 0], .85);
  else if (now.id === 'agents') shine(asking() ? '#ff9f0a' : '#0a84ff', .5);
  else if (now.id === 'live') { const muted = mac?.live.muted; shine(muted ? '#8a94a6' : '#ff1d12', muted ? .3 : 1, muted ? .8 : 1); }
  else if (now.id === 'themes' && theme) shine(demo.themes[theme]?.accent || '#ffffff', theme === 'dekko' ? 0 : .7);
  else if (now.id === 'standby') shine('#5b74ff', mac && !mac.locked ? 0 : .55, mac && !mac.locked ? 3.6 : 1);
  else shine(null, 0);
}

// ---- the phone that works
let demo, mac;
const say = (text) => { note.textContent = ''; note.textContent = text; note.classList.add('told'); clearTimeout(say.timer); say.timer = setTimeout(() => note.classList.remove('told'), 4200); };
const turn = (page) => { demo.show(page, 0, stage.classList.contains('dark')); mac.turn(page); };
const label = (id, text) => { const node = $(id).querySelector('b') || $(id).firstElementChild; if (node.textContent !== text) node.textContent = text; };
/** The act that is reached tells the phone what to show. */
function arrive() {
  if (told.dataset.label && told.act !== now) quiet(); else usual();      // one that was told here, a moment after the arrival, stays
  for (const act of [now, acts[acts.indexOf(now) + 1]]) if (act) look(act);
  if (!mac) return;
  const id = now.id;
  if (id !== 'standby' && mac.locked) mac.lock(false);
  if (id !== 'live' && mac.live.microphone.length) mac.call(false);
  if (id !== 'themes' && theme) { theme = ''; mac.push('theme', false); }
  if (id === 'music') { turn('music'); sound.prepare(); }
  else if (id === 'tasks' || id === 'agents') turn(id);
  else if (id === 'standby') { if (mac.playing) mac.run('play'); if (!mac.locked) mac.lock(true); }
  else { turn('shortcuts'); if (id === 'live') mac.call(true); if (id === 'themes') wear('tokyo-night'); }
  paint(); usual();
}
function paint() {
  if (!mac) return;
  label('do-open', mac.running.has('figma') ? 'Quit Figma' : 'Open Figma');
  label('do-play', mac.playing ? 'Pause' : 'Play the song');
  label('do-mute', mac.live.muted ? 'Muted' : 'Mute'); $('do-mute').setAttribute('aria-pressed', !!mac.live.muted);
  label('do-answer', asking() ? 'Show its window' : 'Let it ask again');
  label('do-lock', mac.locked ? 'Unlock' : 'Lock again');
  if (document.activeElement !== $('volume') || !$('volume').matches(':active')) $('volume').value = mac.volume;
  $('volume').style.setProperty('--at', mac.volume + '%');
  for (const dot of $('dots').children) dot.setAttribute('aria-pressed', dot.dataset.theme === (theme || 'dekko'));
}
function wear(name) { if (name === theme) name = 'dekko'; theme = name; mac.push('theme', name === 'dekko' ? false : demo.themes[name]); paint(); usual(); }

function heard(id, value) {
  const [, did, what] = /^(open|close)-(.+)$/.exec(id) || [];
  if (did === 'open' && APPS[what]) {
    const [name, colour] = APPS[what];
    tell(what === 'publish' ? 'Publishing' : name, colour, now.id === 'shortcuts' ? 5200 : 2600);
    shine(colour, .8);
    if (what === 'publish') setTimeout(() => { if (told.dataset.label === 'Publishing') { tell('Published', colour, 2600); shine(colour, 1); } }, 2650);
  }
  if (did === 'close' && told.dataset.label) quiet();
  if (/^(play|next|previous|seek|song|volume|mute|output)$/.test(id)) { sound.follow(mac); if (now.id === 'music') usual(); }
  if (id === 'microphone') { if (now.id === 'live') usual(); say(mac.live.muted ? 'Muted, for every app at once' : 'They hear you again'); }
  if (id === 'task-done') setTimeout(() => { const left = mac.tasks.today.filter((one) => one.n !== value).length; tell(left ? `${left} left` : 'All done', BONE, 2400); }, 420);
  if (/^task-(tomorrow|weekend|next-week)$/.test(id)) tell(id === 'task-tomorrow' ? 'Tomorrow' : 'Later', BONE, 2200);
  if (id === 'session') { tell('Here it is', '#ff9f0a', 2600); setTimeout(() => { paint(); if (now.id === 'agents') usual(); }, 1600); }
  if (id === 'lock' || id === 'locked') usual();
  paint(); wake();
}

function start() {
  demo = frame.contentWindow.demo; mac = demo?.mac;
  if (!mac) return;                                   // the empty frame loads, too
  if (mac.playing) mac.run('play');                   // quiet, from the beginning, nothing open
  mac.position = 0; mac.running.clear(); mac.push('running', []); mac.tick();
  const run = mac.run.bind(mac), change = mac.change.bind(mac);
  mac.run = (id, value) => { run(id, value); heard(id, value); };
  mac.change = (by) => { change(by); if (mac.playing) setTimeout(() => heard('song')); };
  mac.onLock = () => heard('locked');
  mac.onCall = () => { paint(); if (now.id === 'live') usual(); };
  for (const [name, one] of Object.entries(demo.themes)) {
    const dot = el('button', { type: 'button', className: 'key', title: one.name || name, onclick: () => wear(name) }, el('span', {}, el('i')));
    dot.dataset.theme = name; dot.setAttribute('aria-label', one.name || name);
    dot.style.cssText = `--cap:${one.background};--foot:color-mix(in srgb, ${one.background} 60%, #000)`; dot.querySelector('i').style.background = one.accent;
    $('dots').append(dot);
  }
  sound.onBlocked = (blocked) => { if (blocked && mac.playing) say('Your browser holds the sound back. Tap anywhere to hear it.'); };
  addEventListener('pointerdown', () => sound.resume());
  body.classList.add('ready');
  arrive();
}
const DO = {
  'do-open': () => mac.run(mac.running.has('figma') ? 'close-figma' : 'open-figma'),
  'do-run': () => { if (!mac.running.has('publish')) mac.run('open-publish'); },
  'do-play': () => mac.run('play'), 'do-next': () => mac.run('next'),
  'do-tick': () => { const [one] = mac.tasks.today; if (one) mac.run('task-done', one.n); else say('Nothing left to do today'); },
  'do-answer': () => { const one = asking(); if (one) mac.run('session', one.pid); else { mac.asksAgain(); paint(); usual(); } },
  'do-mute': () => mac.run('microphone'), 'do-lock': () => { mac.lock(!mac.locked); },
};
for (const [id, act] of Object.entries(DO)) $(id).addEventListener('click', () => { if (mac) act(); });
$('volume').addEventListener('input', () => { if (mac) mac.run('volume', +$('volume').value); });

finger(glass, () => ({ demo, matrix, box }));
addEventListener('pointermove', (event) => { if (event.pointerType !== 'mouse' || calm) return; lean.toX = clamp(event.clientX / W * 2 - 1, -1, 1); lean.toY = clamp(event.clientY / H * 2 - 1, -1, 1); wake(); }, { passive: true });
root.addEventListener('pointerleave', () => { lean.toX = lean.toY = 0; wake(); });

// ---- which phone is yours?
const field = document.querySelector('#finder input'), fits = $('fits'), usualFits = [...fits.childNodes];
let finder = null;
const fetchFinder = () => (finder ||= Promise.all([import('./find.js'), import('./models.js')]).then(([f, m]) => ({ ...f, ...m })));
async function pick(i) {
  const m = await fetchFinder(), one = m.PHONES[i], keys = m.glass(one), short = m.short(one.name);
  field.value = one.name;
  fits.replaceChildren(el('span', { textContent: `Yours has keys of ${Math.round(keys[1] / 5)} by ${Math.round(keys[0] / 3)} mm and an ${one.panel === 'LCD' ? 'LCD' : 'OLED'} screen.` }), el('a', { href: `/phones/${one.id}/`, textContent: `More about the ${short}` }));
  tell(short, BONE, 6000);
}
async function search() {
  const m = await fetchFinder(), typed = field.value.trim(), list = typed ? m.find(typed) : [], old = typed && m.tooOld(typed);
  if (!typed) fits.replaceChildren(...usualFits);
  else if (old) fits.replaceChildren(old);
  else if (!list.length) fits.replaceChildren('Not in our list, which does not mean no. ' + m.ANYTHING);
  else fits.replaceChildren(...list.slice(0, 4).map((i) => el('button', { type: 'button', textContent: m.short(m.PHONES[i].name), onclick: () => pick(i) })));
}
field.addEventListener('focus', fetchFinder, { once: true });
field.addEventListener('input', search);
$('finder').addEventListener('submit', async (event) => { event.preventDefault(); const m = await fetchFinder(), [first] = m.tooOld(field.value) ? [] : m.find(field.value); if (first !== undefined) pick(first); else search(); });

// ---- the line for the terminal
const parts = [...document.querySelectorAll('[data-for]')], systems = [...document.querySelectorAll('[data-system]')];
function system(name) { for (const button of systems) button.setAttribute('aria-pressed', button.dataset.system === name); for (const part of parts) part.hidden = !part.dataset.for.split(' ').includes(name); }
for (const button of systems) button.addEventListener('click', () => system(button.dataset.system));
system(/win/i.test(navigator.userAgentData?.platform || navigator.platform) ? 'windows' : /linux/i.test(navigator.platform) && !/android/i.test(navigator.userAgent) ? 'linux' : 'mac');
for (const button of document.querySelectorAll('.command button')) button.addEventListener('click', async () => {
  await navigator.clipboard.writeText(button.previousElementSibling.textContent);
  button.firstElementChild.textContent = 'Copied';
  $('starred').innerHTML = 'If you like it, <a href="https://github.com/Aryan-Techie/phonebox-dekko">a star on GitHub</a> helps other people find it.';
  setTimeout(() => { button.firstElementChild.textContent = 'Copy'; }, 1600);
});
$('carry').addEventListener('click', async () => {      // on a phone: take the page along to the computer that will run it
  const url = 'https://github.com/Aryan-Techie/phonebox-dekko#install';
  try {
    if (navigator.share) { await navigator.share({ title: 'Dekko', text: 'Your old phone as a touch panel. Install it on your computer:', url }); return; }
    await navigator.clipboard.writeText(url);
    $('carry').firstElementChild.textContent = 'Link copied';
  } catch { /* they changed their mind */ }
});

addEventListener('scroll', wake, { passive: true });
addEventListener('resize', measure);
document.addEventListener('visibilitychange', wake);
new ResizeObserver(measure).observe(after);
measure(); if (hand) step(); else draw(performance.now());
document.fonts.ready.then(() => { base = 0; measure(); });
frame.addEventListener('load', start);
const begin = () => { frame.src = '/demo.html?bare'; };
if (document.readyState === 'complete') begin(); else addEventListener('load', begin);
