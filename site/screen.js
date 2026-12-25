// The screen in a photo: laying a page on its four corners, and a finger on the way back.
// 3 by 3 matrices, row by row.
/** Lays the unit square on four corners: upper left, upper right, lower right, lower left. */
export function square([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k, 1];
}
export const times = (a, b) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]));
export const inverse = ([a, b, c, d, e, f, g, h, i]) => [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
export const css = (m) => { const n = m.map((v) => +(v / m[8]).toFixed(9)); return `matrix3d(${n[0]},${n[3]},0,${n[6]},${n[1]},${n[4]},0,${n[7]},0,0,1,0,${n[2]},${n[5]},0,1)`; };
/** The matrix that lays a box of w by h pixels on the corners, a little under the edge of the glass. */
export function laid(corners, [w, h]) {
  const cx = corners.reduce((sum, p) => sum + p[0], 0) / 4, cy = corners.reduce((sum, p) => sum + p[1], 0) / 4;
  return times(square(corners.map(([x, y]) => [x + Math.sign(x - cx) * 1.2, y + Math.sign(y - cy) * 1.2])), [1 / w, 0, 0, 0, 1 / h, 0, 0, 0, 1]);
}
/** The panel is drawn as large as it is seen, so that it stays sharp. */
export const boxFor = (wide) => { const steps = Math.min(2, Math.max(1, Math.ceil(wide * .9 / 780 * 2) / 2)); return [780 * steps, 360 * steps]; };

/** Passes a finger on the glass on to the panel, so that the page still scrolls under it. `now` gives the panel, the matrix, the box, and where its origin is. */
export function finger(glass, now) {
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) glass.addEventListener(type, (event) => {
    const { demo, matrix, box, left = 0, top = 0 } = now();
    if (!demo?.point || !matrix) return;
    if (type === 'pointerdown') { if (event.button) return; glass.setPointerCapture(event.pointerId); } else if (type === 'pointermove' && !event.buttons) return;
    const m = inverse(matrix), x = event.clientX - left, y = event.clientY - top, w = m[6] * x + m[7] * y + m[8], within = (v, most) => Math.min(most, Math.max(0, v));
    demo.point(type, within((m[0] * x + m[1] * y + m[2]) / w, box[0] - 1), within((m[3] * x + m[4] * y + m[5]) / w, box[1] - 1));
  });
}
