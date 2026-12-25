// The phone that works can stand up. The stage turns its body; when it is halfway, the pages lay themselves out anew, as on a
// real one, and for that moment the glass is dark.
import { glass } from './models.js';
import { lay } from './stage.js';

/** `phone` is the box that lies on the glass, `frame` the demo in it. */
export function makeTurning(stage, phone, frame) {
  let long = 780, stands = false, notch = false, dim = false;
  const demo = () => frame.contentWindow?.demo;
  function fit() {
    phone.style.width = (stands ? 360 : long) + 'px';
    phone.style.height = (stands ? long : 360) + 'px';
    phone.classList.toggle('stands', stands);
    phone.classList.toggle('notch', notch);
    demo()?.edges(!notch ? [0, 0, 0, 0] : stands ? [44, 0, 32, 0] : [0, 45, 20, 45]);
  }
  return {
    get stands() { return stands; },
    fit,
    /** Another phone: its glass has another shape, and some have a notch. */
    wear(one) {
      const [sw, sh] = glass(one);
      long = Math.round(360 * sh / sw); notch = one.maker === 'Apple' && one.front === 'notch';
      phone.style.borderRadius = sh / sw > 1.95 ? '34px' : '3px';
      fit();
    },
    /** Lays the box on the glass, after every picture of the stage. */
    place() {
      const c = stage.crowd.corners(stage.LIVE), up = Math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]) / Math.PI * 2;
      if (up > .5 !== stands) { stands = !stands; fit(); }
      const clear = Math.min(1, Math.max(0, Math.abs(up - .5) - .06) / .2);
      if (clear < 1 || dim) { dim = clear < 1; phone.style.transition = dim ? 'none' : ''; phone.style.opacity = dim ? clear : ''; }
      phone.style.transform = stands ? lay(360, long, [c[3], c[0], c[1], c[2]]) : lay(long, 360, c);
    },
  };
}
