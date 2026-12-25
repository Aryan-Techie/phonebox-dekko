// What the crowd can stand together as. A shape says for one phone where it is, how it is turned and what it shows.
// All of it follows from numbers (how far one has scrolled, the time, the music), so it runs backwards as well as forwards.
import { MODELS } from './models.js';

// ---- turning things: quaternions as [x, y, z, w]
export const about = (x, y, z, degrees) => { const a = degrees * Math.PI / 360, s = Math.sin(a); return [x * s, y * s, z * s, Math.cos(a)]; };
export const after = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/** First turned in its own plane, then to the side, then back or forth. */
export const turned = (back, side, plane) => after(after(about(1, 0, 0, back), about(0, 1, 0, side)), about(0, 0, 1, plane));
export const spin = (q, [x, y, z]) => { const cx = q[1] * z - q[2] * y + q[3] * x, cy = q[2] * x - q[0] * z + q[3] * y, cz = q[0] * y - q[1] * x + q[3] * z; return [x + 2 * (q[1] * cz - q[2] * cy), y + 2 * (q[2] * cx - q[0] * cz), z + 2 * (q[0] * cy - q[1] * cx)]; };
export const between = (a, b, t) => { const k = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v * k * (1 - t) + b[i] * t), l = Math.hypot(...q); return q.map((v) => v / l); };
export const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** A number between 0 and 1 that is always the same for the same phone. */
export const chance = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return v - Math.floor(v); };

export const model = (i) => MODELS[i % MODELS.length];

// ---- a line of dominoes along a path on the floor
/** A smooth path through points [across, away], with places on it by length. */
export function path(points) {
  const at = [];
  let length = 0, last = null;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, p = [0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t));
      if (last) length += Math.hypot(p[0] - last[0], p[1] - last[1]);
      at.push([length, ...p]);
      last = p;
    }
  }
  return {
    length,
    spot(s) {
      let low = 0, high = at.length - 1;
      while (high - low > 1) { const half = (low + high) >> 1; if (at[half][0] <= s) low = half; else high = half; }
      const [a, b] = [at[low], at[high]], t = (s - a[0]) / (b[0] - a[0] || 1);
      const dx = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      return { x: a[1] + dx * t, z: a[2] + dz * t, dx: dx / l, dz: dz / l };
    },
  };
}

/** How far every phone of a line has fallen, in radians, when the wave has come to phone `front`. After J. M. J. van Leeuwen, "The domino effect". */
export function fallen(sizes, step, front) {
  const angles = new Array(sizes.length).fill(0), lead = Math.min(sizes.length - 1, Math.floor(front));
  if (front <= 0) return angles;
  const touch = (i) => Math.asin(clamp((step - (sizes[i + 1]?.d ?? 8)) / sizes[i].h, 0, 1));
  const beyond = front - lead;
  angles[lead] = lead === sizes.length - 1 ? Math.min(1, beyond) * Math.PI / 2 : touch(lead) * beyond;
  for (let i = lead - 1; i >= 0; i--) angles[i] = Math.min(Math.PI / 2, angles[i + 1] + Math.asin(clamp((step * Math.cos(angles[i + 1]) - sizes[i + 1].d) / sizes[i].h, -1, 1)));
  return angles;
}

// ---- the shapes. `o` is what a shape fills in for phone i; `c` is what it knows: area {x, y, w, h}, time, now, music, front and so on
export const PAGES = { shortcuts: 0, tide: 1, planets: 2, bus: 3, standby: 4, tasks: 5, controls: 6, lyrics: 7, themes: 8, icons: 17, jobs: 32, clock: 44 };
export const THEMES = ['dekko', 'tokyo-night', 'catppuccin', 'gruvbox', 'nord', 'rose-pine', 'everforest', 'kanagawa', 'latte'];
const VIVID = [PAGES.tide, PAGES.shortcuts, PAGES.themes + 1, PAGES.standby, PAGES.planets, PAGES.themes + 3, PAGES.tasks, PAGES.bus, PAGES.themes + 5, PAGES.controls, PAGES.themes + 8, PAGES.lyrics, PAGES.themes + 6];
const WHOLE = [0, 0, 1, 1], NOTHING = [0, 0, 0, 0];
export const sizes = () => MODELS.map(([, , w, h]) => ({ w, h }));
const sizeOf = (i) => { const [, , w, h, d] = model(i); return { w, h, d }; };

export function empty() { return { at: [0, 0, 0], size: 0, turn: [0, 0, 0, 1], page: 0, part: WHOLE, light: 0, plain: NOTHING, lamp: 0, aside: 1, glow: 0 }; }
function put(o, x, y, z, size, turn) { o.at[0] = x; o.at[1] = y; o.at[2] = z; o.size = size; o.turn = turn; o.page = 0; o.part = WHOLE; o.light = 0; o.plain = NOTHING; o.lamp = 0; o.aside = 1; o.glow = 0; return o; }

/** A place on a tilted floor or wall, seen on the page. */
function stand(o, frame, [x, y, z], turn, size) {
  const p = spin(frame.turn, [x, y, z]);
  return put(o, p[0] + frame.x, p[1] + frame.y, p[2] + frame.z, size, after(frame.turn, turn));
}

let line = null;
/** Dominoes that stand with their backs to you and fall your way. */
export function chain(o, i, c) {
  const key = c.points.length + '|' + c.w + '|' + c.h;
  if (line?.key !== key) line = { key, way: path(c.points), sizes: Array.from({ length: c.count }, (_, k) => sizeOf(k)) };
  if (line.front !== c.front) { line.front = c.front; line.angles = fallen(line.sizes, c.step, c.front); }
  const s = c.size, g = line.way.spot(i * c.step * s + (c.along || 0)), { h, d } = line.sizes[i], a = line.angles[i], yaw = Math.atan2(-g.dx, -g.dz) * 180 / Math.PI;
  const along = d / 2 - d / 2 * Math.cos(a) + h / 2 * Math.sin(a), high = d / 2 * Math.sin(a) + h / 2 * Math.cos(a);
  stand(o, c.floor, [g.x + g.dx * along * s, high * s, g.z + g.dz * along * s], after(about(0, 1, 0, yaw), about(1, 0, 0, -a * 180 / Math.PI)), s);
  o.page = VIVID[i % VIVID.length];
  o.light = smooth((a - 1.05) / .28);
  return o;
}

const COLUMNS = 6, ROWS = 8;      // 48 phones
/** A wall of phones on their sides. `lean` turns the whole wall. */
function wall(o, i, c, lean, deep = 0) {
  const column = i % COLUMNS, row = Math.floor(i / COLUMNS) % ROWS, cell = Math.max(c.area.w * 1.16 / COLUMNS, c.area.h * .9 / ROWS * 2.02), { h } = sizeOf(i);
  const x = (column - (COLUMNS - 1) / 2) * cell, y = ((ROWS - 1) / 2 - row - (c.area.low ? .5 : 0)) * cell / 2.02, fits = !c.area.low || Math.abs(y) < c.area.h / 2 - cell * .1;      // where there is little room, only the rows that have some
  return stand(o, { turn: lean, x: c.area.x, y: c.area.y, z: c.area.z || 0 }, [x, y, deep], about(0, 0, 1, 90), fits ? cell * .94 / h : 0);
}
/** Which of the fifteen icons of the phone's own page a phone of the wall wears: five across, three down, in the middle. */
export const keyOf = (i) => { const column = i % COLUMNS, row = Math.floor(i / COLUMNS) - 2; return column >= 0 && column < 5 && row >= 0 && row < 3 ? row * 5 + column : -1; };
export function keys(o, i, c) {
  const key = keyOf(i), down = key >= 0 ? c.pressed?.[key] || 0 : 0;
  wall(o, i, c, turned(-13, -24, 0), (key >= 0 ? 40 : 0) - 58 * down + 5 * Math.sin(c.time * 1.1 + i));
  o.page = PAGES.icons + (key >= 0 ? key : (i * 4 + 3) % 15); o.light = key >= 0 ? 1 + .5 * down : .34;
  return o;
}

/** One picture over all of them: the sea of the song, which the card draws itself (page -1). */
export function screen(o, i, c) {
  const column = i % COLUMNS, row = Math.floor(i / COLUMNS), loud = c.music ? c.music[Math.abs(column * 2 - COLUMNS + 1) + Math.floor(Math.abs(row * 2 - ROWS + 1) / 2)] || 0 : 0;
  const bend = (column - (COLUMNS - 1) / 2) * 4;
  wall(o, i, c, turned(-4, -14, 0), 60 * loud - Math.abs(bend) * 2.2);
  o.turn = after(o.turn, about(1, 0, 0, bend));
  o.page = -1;
  o.part = [column / COLUMNS, row / ROWS, 1 / COLUMNS, 1 / ROWS];
  o.light = 1;
  return o;
}

/** The shutter of a camera. `open` from 0 to 1. */
export function iris(o, i, c) {
  const ring = i < 14 ? 0 : i < 30 ? 1 : 2, many = [14, 16, 18][ring], k = i - [0, 14, 30][ring], { h } = sizeOf(i);
  const reach = Math.min(c.area.w, c.area.h) / 2, a = k / many * 360 + ring * 9 + c.time * [4, -2.5, 1.6][ring], r = reach * ([.4, .66, .9][ring] + (ring ? 0 : .13 * c.open)), way = about(0, 0, 1, a);
  const out = spin(way, [0, r, 0]), size = reach * [.46, .4, .34][ring] / h;
  stand(o, { turn: turned(-8, 18, 0), x: c.area.x, y: c.area.y, z: 0 }, [out[0], out[1], [40, 0, -50][ring]], after(way, turned(0, 0, 90 - 34 + 24 * c.open)), size);
  o.turn = after(o.turn, about(0, 1, 0, 14));
  o.lamp = c.red * [1, .7, .45][ring];
  o.light = 1;
  o.plain = [.004, .004, .006, 1];
  return o;
}

/** Three drums side by side, like the board of a small station. */
export function drums(o, i, c) {
  const drum = i % 3, k = Math.floor(i / 3), many = c.count / 3, { h, w } = sizeOf(i), size = c.area.w / 3 * .93 / h, round = many * 72 * 1.12 / (2 * Math.PI) * c.area.w / 3 * .93 / 150;
  const part = Math.min(1, c.area.h * .5 / round), seats = Math.max(6, Math.floor(many * part)), radius = many * w * size * 1.12 / (2 * Math.PI) * seats / many;      // a small drum has fewer seats
  const a = k / seats * 360 + (c.roll?.[drum] ?? c.time * [7, -5, 6][drum]);
  const p = spin(about(1, 0, 0, a), [0, 0, radius]);
  stand(o, { turn: turned(-9, -20, 0), x: c.area.x, y: c.area.y, z: -radius * .82 }, [(drum - 1) * c.area.w / 3, p[1], p[2]], after(about(1, 0, 0, a), about(0, 0, 1, 90)), k < seats ? size : 0);
  o.page = PAGES.jobs + (k * 5 + drum * 4) % 12;
  o.light = 1;
  return o;
}

/** A wheel of colours: every phone points outwards and wears a theme. */
export function wheel(o, i, c) {
  const reach = Math.min(c.area.w, c.area.h) / 2, inner = i % 2, a = i / c.count * 360 + (c.wheel ?? c.time * 5), way = about(0, 0, 1, -a), { h } = sizeOf(i);
  const r = reach * (inner ? .5 : .74), out = spin(way, [0, r, 0]);
  stand(o, { turn: turned(-22, 24, 0), x: c.area.x, y: c.area.y, z: 0 }, [out[0], out[1], (inner ? 34 : 0) + 8 * Math.sin(i * .9)], after(after(way, about(0, 1, 0, 24)), about(1, 0, 0, 8)), reach * (inner ? .42 : .5) / h);
  o.page = PAGES.themes + Math.floor(i / c.count * 9) % 9;
  o.light = 1;
  return o;
}

const SEGMENTS = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f];      // which of the seven parts a figure lights: top, upper left, upper right, middle, lower left, lower right, bottom
const PLACES = [[0, 1, 1], [-.5, .5, 0], [.5, .5, 0], [0, 0, 1], [-.5, -.5, 0], [.5, -.5, 0], [0, -1, 1]];
/** The time, in figures of seven phones each, two phones for the colon, and a row for how much of the day has gone. */
export function clock(o, i, c) {
  const long = Math.min(c.area.w / (c.area.tight ? 7.8 : 7.5), c.area.h / 3.1), { h } = sizeOf(i), frame = { turn: turned(-3, 8, 0), x: c.area.x, y: c.area.y + long * .25, z: 0 }, warm = c.warm || [1, .62, .22];
  if (i < 28) {
    const figure = Math.floor(i / 7), [x, y, flat] = PLACES[i % 7], on = SEGMENTS[c.figures[figure]] >> [0, 1, 2, 3, 4, 5, 6][i % 7] & 1, cx = [-2.72, -1.12, 1.12, 2.72][figure];
    stand(o, frame, [(cx + x * 1.08) * long, y * 1.08 * long, on ? 0 : -long * .3], after(turned(on ? 0 : 16, on ? 0 : -20, 0), about(0, 0, 1, flat ? 90 : 0)), long * (on ? .93 : .84) / h);      // a dark one steps back and turns away, so that it does not shine
    o.plain = [...warm, 1]; o.light = on ? 1 : .012; o.glow = on ? .9 : 0;
  } else if (i < 30) {
    stand(o, frame, [0, (i - 28.5) * long * .8, 0], about(0, 0, 1, 90), long * .3 / h);
    o.plain = [...warm, 1]; o.light = .25 + .75 * c.blink; o.glow = .7 * c.blink;
  } else {
    const k = i - 30, on = k < 18 * c.day;
    stand(o, frame, [(k - 8.5) * long * .385, -long * 1.78, 0], about(0, 0, 1, 0), long * .36 / h);
    o.plain = [...warm, 1]; o.light = on ? .5 : .012; o.glow = on ? .3 : 0;
  }
  return o;
}

/** Face down on the table, in rows: nobody looks, nobody listens. Who is meant turns over and lights up. */
export function facedown(o, i, c) {
  const meant = c.meant?.[i] || 0;
  const columns = c.area.w > c.area.h ? 12 : 10, rows = Math.ceil(c.count / columns), column = i % columns, row = Math.floor(i / columns), across = c.area.w * 1.2 / columns, { h } = sizeOf(i);
  const cell = c.area.tight && rows === 4 ? Math.min(across, c.area.h / 3.06) : Math.max(across, c.area.h * 1.16 / rows / 2.05), y = ((rows - 1) / 2 - row) * cell * 2.05;      // two rows always have room
  const fits = !c.area.tight || Math.abs(y) < c.area.h / 2 - cell * .5;      // where there is little room, only the rows that have some
  stand(o, { turn: turned(-24, 10, -7), x: c.area.x, y: c.area.y, z: 0 }, [(column - (columns - 1) / 2) * cell, y, 0], after(about(0, 0, 1, (chance(i, 3) - .5) * 5), about(0, 1, 0, 180 * (1 - meant))), fits ? cell * 1.86 / h * (1 + .16 * Math.sin(meant * Math.PI / 2)) : 0);
  o.at[2] += 26 * Math.sin(meant * Math.PI) + 34 * meant;
  o.page = VIVID[(i * 5) % VIVID.length]; o.light = meant;
  return o;
}

/** A closed circle on the table: everybody looks inwards, and from outside one sees backs. */
export function circle(o, i, c) {
  const { h } = sizeOf(i), a = i / c.count * 360 + c.time * 1.6, reach = Math.min(c.area.w / 2, c.area.h * .95) * .92, size = reach * .36 / h, way = about(0, 1, 0, a), out = spin(way, [0, h / 2 * size, reach]);
  stand(o, c.floor, out, after(way, after(about(0, 1, 0, 180), about(1, 0, 0, -9))), size);
  o.page = VIVID[i % VIVID.length];
  o.light = 1;
  return o;
}

/** Stairs that wind upwards. `lit`: how many steps have been taken, from 0 to 1. */
export function stairs(o, i, c) {
  const { h, d } = sizeOf(i), reach = Math.min(c.area.w * .27, c.area.h * .52), size = reach * 1.25 / h, a = i * 24 - c.time * 5, way = about(0, 1, 0, a), rise = Math.max(d * size * 1.5, c.area.h / c.count * .94);
  const out = spin(way, [0, 0, reach * .92]), y = (i - c.count / 2 + .5) * rise, fits = !c.area.tight || Math.abs(y) < c.area.h / 2 - reach * .3;
  stand(o, { turn: turned(21, 0, 0), x: c.area.x, y: c.area.y, z: 0 }, [out[0], y, out[2]], after(way, about(1, 0, 0, -90)), fits ? size : 0);
  o.page = VIVID[(i * 5) % VIVID.length];
  o.light = smooth((c.lit * (c.count + 6) - i) / 4);
  return o;
}

/** The letter of the logo: a D, two phones thick. */
export function letter(o, i, c) {
  const outer = i < 28, many = outer ? 28 : 20, k = outer ? i : i - 28, r = Math.min(c.area.h / 2, c.area.w / 1.75) * (outer ? .87 : .56), side = r * (outer ? .5 : .56), arc = Math.PI * r, all = 2 * r + 2 * side + arc;
  let s = (k + .5) / many * all, x, y, a;      // up the straight back, along the top, around, and home along the bottom
  if (s < 2 * r) { x = -side; y = s - r; a = 90; }
  else if ((s -= 2 * r) < side) { x = s - side; y = r; a = 0; }
  else if ((s -= side) < arc) { a = -s / r * 180 / Math.PI; x = Math.sin(s / r) * r; y = Math.cos(s / r) * r; }
  else { s -= arc; x = -s; y = -r; a = 180; }
  const { h } = sizeOf(i);
  stand(o, { turn: turned(-5 + (c.tip?.[1] || 0), -13 + (c.tip?.[0] || 0), 0), x: c.area.x - r * .25, y: c.area.y, z: 0 }, [x, y, outer ? 0 : 10], about(0, 0, 1, a), r * (outer ? .3 : .47) / h);
  o.plain = [1, .56, .16, 1];
  o.light = .55 + .45 * Math.sin(c.time * 1.4 - i * .35) ** 2;
  o.glow = .5;
  return o;
}

/** Phones in piles, like books beside a chair. */
export function stacks(o, i, c) {
  const piles = c.area.w > c.area.h ? 4 : 3, most = Math.ceil(c.count / piles), pile = i % piles, { d } = sizeOf(i), size = Math.min(c.area.w / piles / 158, c.area.h / (most * 8.6 + 60));
  let under = 0;
  for (let k = pile; k < i; k += piles) under += sizeOf(k).d + .6;
  const x = (pile - (piles - 1) / 2) * 156 * size, z = [40, -70, 30, -50][pile] * size;
  stand(o, c.floor, [x + (chance(i, 7) - .5) * 9 * size, (under + d / 2) * size, z + (chance(i, 8) - .5) * 9 * size], after(about(0, 1, 0, 90 + [12, -8, 20, -14][pile] + (chance(i, 9) - .5) * 13), about(1, 0, 0, -90)), size);
  o.page = VIVID[(i * 3) % VIVID.length];
  o.light = i + piles >= c.count ? 1 : 0;
  return o;
}

/** A battery that is charged as far as is good for it. `charge` from 0 to 1. */
export function battery(o, i, c) {
  const { h } = sizeOf(i), frame = { turn: turned(-7, -16, 0), x: c.area.x, y: c.area.y, z: 0 }, wide = Math.min(c.area.w * .9, c.area.h * 1.75), tall = wide * .46;
  if (i < 22) {      // the case: nine along the top and the bottom, two at each end
    const side = i < 9 ? 0 : i < 18 ? 1 : i < 20 ? 2 : 3, long = wide / 9, x = side < 2 ? (i % 9 - 4) * long : (side === 2 ? -1 : 1) * (wide / 2 + long * .06), y = side < 2 ? (side ? -1 : 1) * tall / 2 : (i % 2 - .5) * tall * .47;
    stand(o, frame, [x, y, 0], about(0, 0, 1, side < 2 ? 90 : 0), (side < 2 ? long : tall * .47) * .95 / h);
    return o;
  }
  if (i < 24) return stand(o, frame, [wide / 2 + wide * (.05 + .035 * (i - 22)), 0, 0], about(0, 0, 1, 0), tall * .4 / h);      // its pole
  const k = i - 24, on = k < 24 * c.charge;      // and what is in it, in two rows of twelve
  stand(o, frame, [(Math.floor(k / 2) - 5.5) * wide / 13.1, (k % 2 - .5) * -tall * .42, 10], about(0, 0, 1, 0), Math.min(tall * .39, wide * .145) / h);
  o.plain = on ? [.05, .62, .2, 1] : [.004, .004, .006, 1]; o.light = on ? .8 + .2 * Math.sin(c.time * 2.2 - Math.floor(k / 2) * .5) : 1;
  return o;
}

/** Everybody around the one that works, and all of them show the page that it shows. */
export function halo(o, i, c) {
  const ring = i < 20 ? 0 : 1, many = ring ? c.count - 20 : 20, k = ring ? i - 20 : i, a = k / many * 360 + c.time * (ring ? -2.4 : 3) + (c.wheel || 0), way = about(0, 0, 1, a), { h } = sizeOf(i);
  const rx = c.area.w * (ring ? .62 : .43), ry = c.area.h * (ring ? .56 : .39), x = Math.sin(a * Math.PI / 180) * rx, y = Math.cos(a * Math.PI / 180) * ry;
  void way;
  stand(o, { turn: turned(-6, -10, 0), x: c.area.x, y: c.area.y, z: 0 }, [x, y, -160 - 130 * ring + 14 * Math.sin(c.time + i)], after(turned(y / ry * 12, x / rx * -16, 0), about(0, 0, 1, 90)), c.area.w * (ring ? .155 : .14) / h);
  o.page = c.shown ?? VIVID[i % VIVID.length];
  o.light = ring ? .6 : .85;
  return o;
}

/** Everybody around the one that works, and they stand up as it does, the nearest first. `up` from 0 to 1. */
export function rising(o, i, c) {
  const ring = i < 20 ? 0 : 1, many = ring ? c.count - 20 : 20, k = ring ? i - 20 : i, a = (k / many * 360 + c.time * (ring ? -2 : 2.6)) * Math.PI / 180, { h } = sizeOf(i);
  const x = Math.sin(a), y = Math.cos(a), e = smooth((c.up * 1.62 - ring * .3 - .32 * chance(i, 4)) / 1), long = Math.min(c.area.w * .17, c.area.h * .2) * (ring ? 1.05 : 1);
  stand(o, { turn: turned(-6, -10, 0), x: c.area.x, y: c.area.y, z: 0 }, [x * c.area.w * (ring ? .6 : .42), y * c.area.h * (ring ? .56 : .41), -170 - 120 * ring + 60 * Math.sin(e * Math.PI) + 12 * Math.sin(c.time + i)], turned(y * 10, x * -15, 90 * (1 - e)), long / h);
  o.page = VIVID[(i * 5) % VIVID.length];
  o.aside = e < .5 ? 1 : 0;
  o.light = (ring ? .62 : .9) * clamp((Math.abs(e - .5) - .06) / .2);
  return o;
}

/** A wall of them, and a wave goes through it: they stand up, and lie down again. */
export function turns(o, i, c) {
  const across = c.area.w > c.area.h * .9 ? 8 : 6, down = Math.ceil(c.count / across), cell = Math.min(c.area.w / across, c.area.h / down), k = i % across, row = Math.floor(i / across), { h } = sizeOf(i);
  const beat = ((c.time * .13 - (k + row) * .03) % 1 + 1) % 1, e = smooth(beat / .17) - smooth((beat - .5) / .17);
  stand(o, { turn: turned(-6 + (c.tip?.[1] || 0), -14 + (c.tip?.[0] || 0), 0), x: c.area.x, y: c.area.y, z: 0 }, [(k - (across - 1) / 2) * cell, ((down - 1) / 2 - row) * cell, 34 * Math.sin(e * Math.PI)], about(0, 0, 1, 90 * (1 - e)), cell * .9 / h);
  o.page = VIVID[(i * 5) % VIVID.length];
  o.aside = e < .5 ? 1 : 0;
  o.light = .95 * clamp((Math.abs(e - .5) - .06) / .2);
  return o;
}

const ICONS = [[.03, .38, 1], [.1, .72, .25], [1, .5, .05], [.95, .16, .22], [.42, .2, .9], [0, .62, .68], [1, .72, .06], [.93, .2, .55]];
/** The way once around a box with round corners, from the upper left: the place after `s`, how it is turned there, and how long the way is. */
function border(s, w, h, r) {
  const flat = w - 2 * r, high = h - 2 * r, arc = Math.PI * r / 2;
  let side = 0;
  while (side < 3 && s > (side % 2 ? high : flat) + arc) { s -= (side % 2 ? high : flat) + arc; side++; }
  const run = side % 2 ? high : flat, bend = Math.max(0, s - run) / r, along = Math.min(s, run) - run / 2 + r * Math.sin(bend), out = (side % 2 ? w : h) / 2 - r + r * Math.cos(bend);
  const [x, y] = [[along, out], [out, -along], [-along, -out], [-out, along]][side];
  return { x, y, turn: -side * 90 - bend * 180 / Math.PI, all: 2 * flat + 2 * high + 4 * arc };
}
/** Around a sheet of paper, heads out and half under it. The queue moves on, and now and then one turns round. */
export function around(o, i, c) {
  const { x, y, w, h } = c.paper, { w: wide, h: tall } = sizeOf(i), r = Math.min(w, h) * .07, all = border(0, w, h, r).all, long = all / c.count, size = long * .9 / wide;
  const at = border((i + .5 + c.time * .14) % c.count * long, w, h, r), out = tall * size * .17, a = at.turn * Math.PI / 180, round = smooth(clamp(((c.time / 7 + i * .381) % 1) * 7)) * 360;
  return put(o, x + at.x - Math.sin(a) * out, y + at.y + Math.cos(a) * out, -8, size, after(about(0, 0, 1, at.turn), about(0, 1, 0, 180 + 12 * Math.sin(c.time * .7 + i * .8) + round)));
}
/** One as tall as the room, made of phones: its edge, its notch and the icons on it. `c.device` says how wide it is and how many icons stand side by side. */
export function device(o, i, c) {
  const { wide, notch, across, down } = c.device, dock = across, icons = across * down + dock, edge = c.count - icons - (notch ? 1 : 0), tall = Math.min(c.area.h, c.area.w * .94 / wide), w = tall * wide, r = Math.min(w, tall) * .2, { h } = sizeOf(i);
  const frame = { turn: turned(-7 + (c.tip?.[1] || 0), -17 + (c.tip?.[0] || 0), 0), x: c.area.x, y: c.area.y, z: 0 }, long = border(0, w, tall, r).all / edge;
  if (i < edge) {
    const { x, y, turn } = border((i + .5) * long, w, tall, r);
    return stand(o, frame, [x, y, 0], about(0, 0, 1, 90 + turn), long * .97 / h);
  }
  const k = i - edge;
  if (notch && k === icons) return stand(o, frame, [0, tall / 2 - long * .62, 4], about(0, 0, 1, 90), w * .4 / h);
  const at = k < across * down ? Math.floor(k / across) : down + .28, room = (tall - long * (notch ? 1.5 : 1) - r * .3) / (down + 1.28), cell = (w - long * .9) / across, press = Math.floor(c.time / 1.3) * 7 % icons === k ? Math.sin(c.time / 1.3 % 1 * Math.PI) ** 4 : 0;
  stand(o, frame, [((k % across) - (across - 1) / 2) * cell, tall / 2 - long * (notch ? .95 : .55) - r * .1 - (at + .5) * room, 8 + 26 * press], about(0, 0, 1, 0), Math.min(room * .84, cell * 1.36) / h);
  o.plain = [...ICONS[(k * 3 + Math.floor(k / across)) % ICONS.length], 1];
  o.light = .86 + .3 * press;
  o.glow = .25 * press;
  return o;
}

/** A box to tick. Every third phone waits behind the frame, comes out to make the tick, and goes home again. */
const TICK = [[-.4, .02], [-.1, -.3], [.5, .42]];
export function ticked(o, i, c) {
  const side = Math.min(c.area.h, c.area.w) * .8, { h } = sizeOf(i), r = side * .2, all = border(0, side, side, r).all, many = Math.round(c.count * 2 / 3), step = all / many;
  const frame = { turn: turned(-7 + (c.tip?.[1] || 0), -16 + (c.tip?.[0] || 0), 0), x: c.area.x, y: c.area.y, z: 0 }, cycle = c.time % 7.5, green = [.05, .6, .2];
  if (i % 3 !== 2) {
    const home = border((i - Math.floor(i / 3) + .5) * step, side, side, r), done = smooth((cycle - 2.1) / .5) * (1 - smooth((cycle - 5.6) / .5));
    stand(o, frame, [home.x, home.y, 0], about(0, 0, 1, 90 + home.turn), step * .97 / h);
    o.plain = [...green.map((part) => mix(.8, part, done)), 1];
    o.light = .75 + .25 * done; o.glow = .3 * done;
    return o;
  }
  const j = Math.floor(i / 3), lots = Math.floor(c.count / 3), out = smooth((cycle - .7 - j * .06) / .7) * (1 - smooth((cycle - 5.4 - j * .04) / .7)), home = border((j * 2 + 1) * step, side, side, r);
  const [a, b, d] = TICK, short = Math.hypot(b[0] - a[0], b[1] - a[1]), long = Math.hypot(d[0] - b[0], d[1] - b[1]), s = (j + .5) / lots * (short + long), first = s < short, [p, q, t] = first ? [a, b, s / short] : [b, d, (s - short) / long];
  const angle = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
  stand(o, frame, [mix(home.x, mix(p[0], q[0], t) * side, out), mix(home.y, mix(p[1], q[1], t) * side, out), mix(-12, 26 + j * .4, out) + 90 * Math.sin(Math.PI * out)],
    between(about(0, 0, 1, 90 + home.turn), after(about(0, 0, 1, angle), about(0, 1, 0, 0)), out), mix(step * .8, side * .185, out) / h);
  o.plain = [...green, 1]; o.light = out; o.glow = .5 * out;
  return o;
}

/** The same phone in all the colours it was sold in, one behind the other, seen from the back. */
export function colours(o, i, c) {
  if (i >= c.many) return stand(o, { turn: turned(0, 0, 0), x: 0, y: 0, z: 0 }, [c.area.x + c.area.w * 2, 0, -600], turned(0, 0, 0), 0);
  const long = c.long, step = Math.min(c.area.w * .8 / Math.max(1, c.many), long * .42), sway = Math.sin(c.time * .7 + i * .6) * 1.6;
  stand(o, { turn: turned(-8, 0, 0), x: c.area.x, y: c.area.y, z: -140 }, [(i - (c.many - 1) / 2) * step, 0, -i * 34], turned(0, 180 + 34 + sway, 0), long / c.tall);
  return o;
}

/** Everybody for one picture, in their true proportions: the old ones in front, the young ones behind. Who is meant steps forward. */
export function family(o, i, c) {
  const { across, size } = c, row = Math.floor(i / across), k = i % across, many = Math.min(across, c.count - row * across), { h } = c.sizes[i], meant = c.meant[i], others = c.others;
  const x = (k - (many - 1) / 2 + (row % 2 && many === across ? .5 : 0)) * c.step * (many < across ? Math.min(1.6, across / many) : 1);
  stand(o, c.floor, [x, h / 2 * size * (1 + meant * .22) + meant * size * 30, -row * c.deep + meant * size * 40], about(1, 0, 0, -9 + Math.sin(c.time * .8 + i * 1.7) * .6), size * (1 + meant * .22));
  o.page = VIVID[(i * 5) % VIVID.length];
  o.light = others * (1 - meant) * .1 + (1 - others) * .92 + meant * others;
  return o;
}
