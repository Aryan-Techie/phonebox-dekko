// Moves the crowd. A scene names a shape, a light and a place for the phone that works; the stage flies everybody there,
// keeps the real demo lying on the glass of that phone, and draws no more than it has to.
import { AT, BODY, BOX, FACE, FRONT, GLASS, LOOK, NEXT, PART, PLAIN, ROW, SHOWS, TURN, makeCrowd, light } from './crowd.js';
import { about, after, chance, clamp, empty, mix, model, smooth, spin } from './shapes.js';

export const DAY = { sky: [.95, .96, .98], floor: [.4, .4, .42], lamps: 1, shade: 1, glow: 0, background: '#e6e7e9', lens: 27, tint: [.3, .31, .36], near: 0, soft: .3, sun: [-.27, .52, .81], ground: [0, 0, 1, -90] };
export const NIGHT = { ...DAY, sky: [.05, .055, .08], floor: [.008, .008, .012], lamps: .22, shade: 0, glow: 1, background: '#000000', tint: [0, 0, 0] };
/** The light of a floor that lies `floor.turn` in the page, as the shape stands on it. */
export function onFloor(floor, sun = [-.5, 1, .25]) {
  const n = spin(floor.turn, [0, 1, 0]), s = spin(floor.turn, sun), l = Math.hypot(...s);
  return { ground: [...n, n[0] * floor.x + n[1] * floor.y + n[2] * floor.z], sun: s.map((v) => v / l) };
}
const NUMBERS = ['sky', 'floor', 'lamps', 'glow', 'lens', 'tint', 'soft', 'background'];
const between = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : mix(a, b, t));

export function makeStage(canvas, { count = 48, layers = 44, calm = false }) {
  const all = count + 1, LIVE = count;
  let crowd = makeCrowd(canvas, { count: all, layers }), table = crowd.table;
  const first = new Float32Array(all * 8), second = new Float32Array(all * 8);      // each phone chases a chaser: it starts softly and lands softly, wherever it was sent from
  const follows = new Array(all).fill(null), since = new Float32Array(all).fill(-9), o = empty(), pages = new Int16Array(all).fill(-2);
  const context = { count, time: 0, now: new Date(), w: 1, h: 1, area: null, music: null, t: 0 };
  let scene = null, before = null, changed = -9, seen = null, density = 1, best = 1, slow = 0, pace = 16, tried = false, born = 0, moments = 9, running = true, dirty = 9, pointer = null, last = 0, view = null;

  /** Gives phone i the body of a model. */
  function dress(i, made) {
    const k = i * ROW, [, , w, h, d, r, sw, sh, sr, my, kind, a, b, body, back, rough, face] = made;
    table.set([w / 2, h / 2, d / 2, r], k + BOX); table.set([0, my, sw / 2, sh / 2], k + GLASS); table.set([sr, kind, a, b], k + FRONT);
    table.set([...light(body), back], k + BODY); table[k + LOOK + 3] = rough; table.set([...light(face), 0], k + FACE);
  }
  for (let i = 0; i < all; i++) { dress(i, model(i)); table.set([0, 0, 1, 1], i * ROW + PART); table.set([0, 0, 1, 1], i * ROW + NEXT); second[i * 8 + 7] = first[i * 8 + 7] = 1; }

  const viewOf = (which) => { const v = typeof which.view === 'function' ? which.view(context) : which.view; return { ...v, background: light(v.background) }; };
  function mixView(time) {
    const to = viewOf(scene), u = calm ? 1 : clamp((time - changed) / .95);
    if (u >= 1 || !seen) return seen = { ...to, shade: to.shade };
    const from = before ? viewOf(before) : to, e = smooth(u), v = { ...(u < .5 ? from : to) };
    for (const name of NUMBERS) v[name] = between(from[name], to[name], e);
    v.shade = (u < .5 ? from.shade * (1 - smooth(u * 2.4)) : to.shade * smooth(u * 2.4 - 1.4));
    return seen = v;
  }

  const knows = new Map();
  const known = (which) => { let all_ = knows.get(which); if (!all_) knows.set(which, all_ = which.with ? { ...context, ...which.with(context) } : context); return all_; };
  /** Sends one phone where its shape wants it. */
  function move(i, time, step) {
    const k = i * 8, r = i * ROW, live = i === LIVE, wanted = scene;
    if (follows[i] !== wanted && time - changed >= (calm || live ? 0 : (scene.delay ? scene.delay(i, count) : .3 * chance(i, 5) + .12 * i / count))) { follows[i] = wanted; since[i] = time; }
    const mine = follows[i] || scene, age = time - since[i], part = calm ? 1 : clamp(age / 1.05);
    if (live) mine.live(o, context); else mine.shape(o, i, known(mine));
    let [x, y, z] = o.at, q = o.turn;
    if (!live && part < 1) {      // on its way: out of the plane and once around itself
      const bend = Math.sin(part * Math.PI), wild = chance(i, 1) - .5, way = 1 - smooth(part);
      z += bend * (120 + 420 * chance(i, 2)) * (mine.near ?? 1);
      x += bend * wild * 240; y += bend * (chance(i, 3) - .35) * 200;
      q = after(q, about(...[[1, 0, 0], [0, 1, 0], [.6, .8, 0]][i % 3], way * 300 * (wild > 0 ? 1 : -1)));
    }
    if (pointer && !live && mine.shy) {      // leans away from the pointer
      const dx = x - pointer.x, dy = y - pointer.y, near = Math.exp(-(dx * dx + dy * dy) / (2 * mine.shy * mine.shy)) * pointer.part;
      if (near > .01) { q = after(about(dy / (Math.hypot(dx, dy) + 20), -dx / (Math.hypot(dx, dy) + 20), 0, -13 * near), q); z -= 46 * near; }
    }
    const fast = calm || seen === null ? 1 : 1 - Math.exp(-step * mix(live ? 8 : 9, live ? 30 : 46, smooth((age - .75) / .7)));
    const goal = [x, y, z, o.size, ...q];
    for (const [to, from] of [[first, goal], [second, null]]) {
      const get = (n) => (from ? from[n] : first[k + n]), sign = to[k + 4] * get(4) + to[k + 5] * get(5) + to[k + 6] * get(6) + to[k + 7] * get(7) < 0 ? -1 : 1;
      for (let n = 0; n < 8; n++) to[k + n] += (get(n) * (n > 3 ? sign : 1) - to[k + n]) * fast;
      const l = Math.hypot(to[k + 4], to[k + 5], to[k + 6], to[k + 7]) || 1;
      for (let n = 4; n < 8; n++) to[k + n] /= l;
    }
    if (seen === null) for (let n = 0; n < 8; n++) first[k + n] = second[k + n] = goal[n];
    table.set(second.subarray(k, k + 8), r + AT);
    // what it shows: the new page comes up while the old one is still there
    const unseen = pages[i] === -2 || table[r + SHOWS + 3] < .05 || table[r + PLAIN + 3] > .9;      // a dark phone has nothing to fade from
    if (pages[i] !== o.page && (part > .3 || unseen)) {
      if (unseen) { table.set(o.part, r + PART); table[r + SHOWS] = table[r + SHOWS + 1] = o.page; table[r + SHOWS + 2] = 1; }
      else { table[r + SHOWS] = table[r + SHOWS + 1]; table.copyWithin(r + PART, r + NEXT, r + NEXT + 4); table[r + SHOWS + 1] = o.page; table[r + SHOWS + 2] = 0; }
      pages[i] = o.page;
    }
    if (part > .3 || pages[i] === o.page) table.set(o.part, r + NEXT);
    table[r + SHOWS + 2] = Math.min(1, table[r + SHOWS + 2] + step * 3.2);
    if (table[r + SHOWS + 2] >= 1) { table[r + SHOWS] = table[r + SHOWS + 1]; table.copyWithin(r + PART, r + NEXT, r + NEXT + 4); }
    const ease = seen === null || calm ? 1 : 1 - Math.exp(-step * 9), to = part < .25 && !live && seen ? null : o;
    if (to) {
      table[r + SHOWS + 3] += (to.light - table[r + SHOWS + 3]) * (mine.quick ? 1 : ease);
      if (to.plain[3]) for (let n = 0; n < 3; n++) table[r + PLAIN + n] = to.plain[n];
      table[r + PLAIN + 3] += (to.plain[3] - table[r + PLAIN + 3]) * ease;
      table[r + LOOK] += (to.lamp - table[r + LOOK]) * ease;
      table[r + LOOK + 2] += (to.glow - table[r + LOOK + 2]) * ease;
    } else if (part < .25) { table[r + LOOK + 2] *= 1 - ease; }
    table[r + LOOK + 1] = o.aside;
  }

  function fit() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight;
    if (w === context.w && h === context.h) return;      // a browser that hides its bars says so on every scroll
    context.w = w; context.h = h;
    best = Math.min(devicePixelRatio || 1, w * h > 2.4e6 ? 1.5 : 2);
    density = Math.min(density === 1 ? best : density, best);
    crowd.size(w, h, density);
    dirty = 9;
  }

  /** Slower than the screen for a while: fewer pixels, fewer moments. If nothing helped, the browser is saving power and it was not the drawing. */
  const LIGHTER = [() => density > 1.2 && (density = Math.max(1, density - .35)), () => !crowd.flat && moments > 5 && (moments = 5), () => density > .8 && (density = .75), () => !crowd.flat && moments > 1 && (moments = 1), () => density > .5 && (density = .5)];
  function watch(ms) {
    if (tried) return;
    slow = ms > 21 ? slow + (ms > 60 ? 4 : 1) : Math.max(0, slow - .5);
    pace += (ms - pace) * .1;
    if (slow < 26) return;
    slow = 0;
    if (!LIGHTER.some((step) => step())) {
      tried = true;
      if (pace > 30 && pace < 37) { density = best; moments = 9; }
    }
    crowd.size(context.w, context.h, density);
  }

  function frame(stamp) {
    if (!running) return;
    requestAnimationFrame(frame);
    const time = stamp / 1000, gone = time - last || .016, step = Math.min(.05, gone);
    born ||= time;
    if (last && gone < 1 && time - born > 1) watch(gone * 1000);      // longer than a second: it was away
    last = time;
    if (!scene || document.hidden) return;
    context.time = time; context.now = new Date();
    api.onFrame?.(context, step);
    const flying = time - changed < 2.6;
    if (!flying && scene.still && !scene.still(context) && dirty <= 0) return;
    dirty--;
    knows.clear();
    for (let i = 0; i < all; i++) move(i, time, step);
    view = mixView(time);
    view.time = time; view.moments = calm ? 1 : moments; view.music = context.loud || [0, 0];
    crowd.draw(view, step * 60);
    api.onDraw?.(view);
  }

  // a browser may take the graphics card away from a page that waits in the background, and give it back later
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); running = false; });
  canvas.addEventListener('webglcontextrestored', () => {
    const had = table;
    crowd = makeCrowd(canvas, { count: all, layers }); table = crowd.table;
    table.set(had);
    crowd.size(context.w, context.h, density);
    running = true; last = 0; dirty = 9;
    api.onRestored?.();
    requestAnimationFrame(frame);
  });

  const api = {
    context, LIVE, dress,
    get crowd() { return crowd; },
    get scene() { return scene; }, get density() { return density; }, get moments() { return moments; },
    /** Everybody flies to another scene. */
    go(next) {
      if (next === scene) return;
      before = scene; scene = next; changed = last || performance.now() / 1000; dirty = 9;
    },
    touch() { dirty = Math.max(dirty, 40); },
    point(x, y) { if (x === null) { if (pointer) pointer.part = 0; } else { pointer = { x: x - context.w / 2, y: context.h / 2 - y, part: 1 }; } dirty = Math.max(dirty, 40); },
    /** Which phone of the crowd lies under a point of the page. */
    under(x, y) {
      let found = -1, best_ = 1;
      for (let i = 0; i < count; i++) {
        if (table[i * ROW + AT + 3] <= 0) continue;
        const [cx, cy] = crowd.spot(i, 0, 0, 0), [ex, ey] = crowd.spot(i, 0, table[i * ROW + BOX + 1], 0), long = Math.hypot(ex - cx, ey - cy), d = Math.hypot(x - cx, y - cy) / Math.max(18, long * .72);
        if (d < best_) { best_ = d; found = i; }
      }
      return found;
    },
    start() { fit(); new ResizeObserver(fit).observe(canvas); addEventListener('resize', fit); requestAnimationFrame(frame); },
    /** Nothing is drawn while nobody can see it. */
    rest(on) { if (running === !on) return; running = !on; last = 0; if (running) requestAnimationFrame(frame); },
    fit,
  };
  return api;
}

/** The CSS transform that lays a box of w times h on four points of the page: upper left, upper right, lower right, lower left. */
export function lay(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((v) => +v.toFixed(7)).join(',')})`;
}
