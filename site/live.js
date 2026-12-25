// The phone of the opening, working: the panel lies in the screen of the photo. The pages for features and for each phone use it.
import { PLACES } from './places.js';
import { boxFor, css, finger, laid } from './screen.js';

const stand = document.querySelector('.stand'), panel = document.getElementById('phone'), frame = document.getElementById('demo'), scene = stand.dataset.scene;
const { screen } = PLACES[scene], middle = [0, 1].map((i) => screen.reduce((sum, p) => sum + p[i], 0) / 4), across = Math.max(...screen.map((p) => p[0])) - Math.min(...screen.map((p) => p[0]));
let demo = null, matrix = null, box = [780, 360];

function lay() {
  const w = stand.offsetWidth, k = w / 1.1096 / across;
  box = boxFor(w);
  panel.style.width = box[0] + 'px'; panel.style.height = box[1] + 'px';
  matrix = laid(screen.map(([x, y]) => [(x - middle[0]) * k + w / 2, (y - middle[1]) * k + stand.offsetHeight / 2]), box);
  panel.style.transform = css(matrix);
}
finger(document.getElementById('glass'), () => { const { left, top } = stand.getBoundingClientRect(); return { demo, matrix, box, left, top }; });

/** Starts it and says when it works. Nothing plays, nothing is open. */
export const working = new Promise((resolve) => {
  new ResizeObserver(lay).observe(stand);
  frame.addEventListener('load', async () => {
    demo = frame.contentWindow.demo;
    if (!demo?.mac) return;      // the empty frame loads, too
    const { mac } = demo, body = stand.querySelector('.body'), open = new Image();
    if (mac.playing) mac.run('play');
    mac.position = 0; mac.running.clear(); mac.push('running', []); mac.tick();
    open.src = `/desk/${scene}-phone.webp`;
    await open.decode().catch(() => {});
    body.src = open.src;      // the same phone, with a hole where its screen is
    document.body.classList.add('ready');
    resolve(demo);
  });
  const begin = () => { frame.src = '/demo.html?bare'; };
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin);
});
/** The light that the screen throws on the wall. */
export function shine(light, much = 0, lamp = .74) { stand.style.cssText = `--light:${light};--much:${much};--lamp:${lamp}`; }
