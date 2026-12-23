// One way to press things on every page: a tap, or a hold for a second action.

const PRESS_DELAY = 70;    // ms before a key looks pressed, so a flick to another page never lights one up
const HOLD_DELAY = 480;    // ms until a hold counts
const MOVE_LIMIT = 12;     // px a finger may wander and still mean the same key

/**
 * Listens on `root` for presses on elements that match `selector`.
 *   tap(node, event)   a short press
 *   hold(node, event)  a press held for HOLD_DELAY; no tap follows
 * `down` is the class a pressed element gets.
 */
function pressable(root, selector, { tap, hold, down = 'down' }) {
  let press = null;

  const cancel = () => {
    if (!press) return;
    clearTimeout(press.show);
    clearTimeout(press.wait);
    press.node.classList.remove(down);
    press = null;
  };

  root.addEventListener('pointerdown', (event) => {
    cancel();
    const node = event.target.closest(selector);
    if (!node || !root.contains(node) || !event.isPrimary) return;
    const mine = press = { node, x: event.clientX, y: event.clientY, held: false };
    mine.show = setTimeout(() => node.classList.add(down), PRESS_DELAY);
    if (hold) mine.wait = setTimeout(() => {
      mine.held = true;
      node.classList.remove(down);
      if (hold(node, event) !== false) buzz();
    }, HOLD_DELAY);
  });

  root.addEventListener('pointermove', (event) => {
    if (press && !press.held && Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_LIMIT) cancel();
  });

  root.addEventListener('pointerup', (event) => {
    if (!press) return;
    const { node, held } = press;
    cancel();
    if (held || !tap) return;
    node.classList.add(down);   // a quick tap still shows that it landed
    setTimeout(() => node.classList.remove(down), 120);
    tap(node, event);
  });

  root.addEventListener('pointercancel', cancel);
  onVisible((on) => { if (!on) cancel(); });
}
