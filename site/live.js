// The phone of the opening, working: the panel lies in the screen of the picture. The pages for features and for each phone use it.
import { boxFor, css, finger, laid } from './screen.js';

const stand = document.querySelector('.stand'), panel = document.getElementById('phone'), frame = document.getElementById('demo'), colour = document.querySelector('meta[name="theme-color"]');
const PHOTO = 1536, corners = [[251, 40], [1284, 40], [1284, 502], [251, 502]];      // the screen in the mirrored picture that tools/front.py makes
let demo = null, matrix = null, box = [805, 360];

function lay() {
  const k = stand.offsetWidth / PHOTO;
  box = boxFor((corners[1][0] - corners[0][0]) * k * 1.1);
  box[0] = Math.round(box[1] * 805 / 360);
  panel.style.width = box[0] + 'px'; panel.style.height = box[1] + 'px'; panel.style.borderRadius = box[1] * .052 + 'px';
  matrix = laid(corners.map(([x, y]) => [x * k, y * k]), box);
  panel.style.transform = css(matrix);
}
finger(document.getElementById('glass'), () => { const { left, top } = stand.getBoundingClientRect(); return { demo, matrix, box, left, top }; });

/** Starts it and says when it works. Nothing plays, nothing is open. */
export const working = new Promise((resolve) => {
  new ResizeObserver(lay).observe(stand);
  frame.addEventListener('load', async () => {
    demo = frame.contentWindow.demo;
    if (!demo?.mac) return;      // the empty frame loads, too
    const { mac } = demo;
    if (mac.playing) mac.run('play');
    mac.position = 0; mac.running.clear(); mac.push('running', []); mac.tick();
    await new Promise((done) => setTimeout(done, 500));      // the pages in the panel want a moment to draw
    document.body.classList.add('ready');
    resolve(demo);
  });
  const begin = () => { frame.src = '/demo.html?bare'; };
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin);
});
/** The colour of the field around the phone, and of the bar over it. */
export function shine(lit) { document.body.style.setProperty('--lit', lit); colour.content = lit; }
