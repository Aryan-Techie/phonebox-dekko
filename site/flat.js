// The crowd for a browser without WebGL 2: the same table and the same places, drawn with the pencil that every browser has.
// No studio light and no rainbow, but everybody stands where they should.
import { BODY, BOX, FACE, GLASS, LOOK, PART, PLAIN, ROW, SHOWS, viewed } from './crowd.js';

const tone = (r, g, b) => `rgb(${[r, g, b].map((v) => Math.round(255 * Math.min(1, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055))).join()})`;
/** The outline around a handful of points. */
function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const out = []; for (const p of list) { while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } return out.slice(0, -1); };
  return [...half(sorted), ...half(sorted.reverse())];
}

export function makeFlat(canvas, { count, pageWidth, pageHeight }) {
  const pen = canvas.getContext('2d'), table = new Float32Array(count * ROW), { eye, spot, corners } = viewed(table), pages = [];
  let density = 1;
  const picture = (paint) => { const made = Object.assign(document.createElement('canvas'), { width: pageWidth / 2, height: pageHeight / 2 }); paint(made.getContext('2d'), made.width, made.height); return made; };
  const sea = picture((ink, w, h) => {      // stands in for the sea that the graphics card draws
    const fall = (stops, from, to) => { const g = ink.createLinearGradient(0, from, 0, to); stops.forEach((colour, i) => g.addColorStop(i / (stops.length - 1), colour)); return g; };
    ink.fillStyle = fall(['#f7803e', '#c44654'], 0, h * .57); ink.fillRect(0, 0, w, h * .57);
    ink.fillStyle = '#ffc97a'; ink.beginPath(); ink.arc(w / 2, h * .4, h * .19, 0, 7); ink.fill();
    ink.fillStyle = fall(['#a04a62', '#26143a'], h * .57, h); ink.fillRect(0, h * .57, w, h);
  });
  const trace = (points) => { pen.beginPath(); points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath(); };

  function phone(i, view) {
    const o = i * ROW, [hw, hh, hd, r] = table.subarray(o + BOX, o + BOX + 4), ring = [];
    const steps = table[o + 3] * hh > 130 ? 9 : 3;      // round corners, rounder where one sees them
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], corner) => { for (let k = 0; k <= steps; k++) { const a = (corner + k / steps) * Math.PI / 2; ring.push([x * (hw - r) + r * Math.cos(a), y * (hh - r) + r * Math.sin(a)]); } });
    const front = ring.map(([x, y]) => spot(i, x, y, hd)), back = ring.map(([x, y]) => spot(i, x, y, -hd));
    const turned = front.reduce((sum, [x, y], k) => { const [a, b] = front[(k + 1) % front.length]; return sum + x * b - a * y; }, 0);      // which way round it looks tells which side one sees
    const body = table.subarray(o + BODY, o + BODY + 3), light = table[o + SHOWS + 3], glow = table[o + LOOK + 2], night = view.lamps < .5 ? .16 : 1;
    trace(hull([...front, ...back]));
    if (glow > .1) { pen.shadowColor = '#ffb84a'; pen.shadowBlur = 34 * density * glow; }
    pen.fillStyle = tone(...[...body].map((v) => (v * .6 + .05) * night)); pen.fill();
    pen.shadowBlur = 0;
    if (turned > 0) {      // its back
      trace(back); pen.fillStyle = tone(...[...body].map((v) => (v * .95 + .02) * night)); pen.fill();
      trace([0, 1, 2, 3, 4, 5, 6, 7].map((k) => spot(i, hw * .5 + 5 * Math.cos(k * Math.PI / 4), hh * .82 + 5 * Math.sin(k * Math.PI / 4), -hd))); pen.fillStyle = '#0a0b10'; pen.fill();
      return;
    }
    trace(front); pen.fillStyle = tone(...[...table.subarray(o + FACE, o + FACE + 3)].map((v) => v * .7 * night)); pen.fill();
    const [x, y, w, h] = table.subarray(o + GLASS, o + GLASS + 4), aside = table[o + LOOK + 1] > .5;
    const [a, b, , d] = aside ? corners(i) : [[-w, h], [w, h], [w, -h], [-w, -h]].map(([p, q]) => spot(i, x + p, y + q, hd)), all = aside ? corners(i) : [a, b, spot(i, x + w, y - h, hd), d];
    trace(all); pen.fillStyle = '#000'; pen.fill();
    if (light < .02) return;
    const plain = table[o + PLAIN + 3], shown = table[o + SHOWS + 1], [px, py, pw, ph] = table.subarray(o + PART, o + PART + 4), image = shown < 0 ? sea : pages[Math.round(shown)];
    pen.save();
    trace(all); pen.clip();
    pen.globalAlpha = Math.min(1, light);
    if (plain > .5) { pen.fillStyle = tone(...table.subarray(o + PLAIN, o + PLAIN + 3)); pen.fillRect(0, 0, eye.width, eye.height); } else if (image) {
      const wide = aside ? h / w : w / h, own = image.width * pw / (image.height * ph), part = own > wide ? [wide / own, 1] : [1, own / wide], sw = image.width * pw * part[0], sh = image.height * ph * part[1];
      pen.transform((b[0] - a[0]) / 100, (b[1] - a[1]) / 100, (d[0] - a[0]) / 100, (d[1] - a[1]) / 100, a[0], a[1]);
      pen.drawImage(image, image.width * (px + pw / 2) - sw / 2, image.height * (py + ph / 2) - sh / 2, sw, sh, -2, -2, 104, 104);
    }
    if (table[o + LOOK] > .05) { pen.restore(); pen.save(); pen.globalAlpha = table[o + LOOK]; pen.strokeStyle = '#ff2a1e'; pen.lineWidth = 3; pen.beginPath(); pen.moveTo(...a); pen.lineTo(...b); pen.stroke(); }
    pen.restore();
  }

  return {
    table, count, spot, corners, eye, flat: true,
    size(w, h, d) { eye.width = w; eye.height = h; density = d; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); },
    put(layer, from) { pages[layer] = picture((ink, w, h) => ink.drawImage(from, 0, 0, w, h)); },
    draw(view) {
      eye.distance = eye.height / 2 / Math.tan(view.lens * Math.PI / 360);
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, eye.width, eye.height);
      const order = Array.from({ length: count }, (_, i) => i).filter((i) => table[i * ROW + 3] > 0).sort((a, b) => table[a * ROW + 2] - table[b * ROW + 2]);
      for (const i of order) phone(i, view);
      return 1;
    },
  };
}
