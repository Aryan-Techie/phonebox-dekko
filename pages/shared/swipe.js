// Vertical swipes between Shortcuts and its two layers. Runs in the Shortcuts page and, as text, inside both layers,
// so it may not use anything from outside itself. Touch events, not pointer events: only a touchmove can still be
// taken from a list that has reached its end.

/**
 * on.start(), on.move(dy), on.end(speed in px per ms) follow a vertical swipe; on.side(1 or -1) is a quick sideways one.
 * A list that can still scroll in that direction and anything marked data-drag keep their own movement.
 */
function verticalSwipe(on) {
  let touch = null;

  function keepsVertical(node, direction) {
    for (; node && node.nodeType === 1; node = node.parentElement) {
      if (node.hasAttribute('data-drag')) return true;
      if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 2) {
        const atEnd = direction > 0 ? node.scrollTop <= 0 : node.scrollTop + node.clientHeight >= node.scrollHeight - 2;
        if (!atEnd) return true;
      }
    }
    return false;
  }

  function keepsSideways(node) {
    for (; node && node.nodeType === 1; node = node.parentElement) {
      const action = getComputedStyle(node).touchAction;
      if (action !== 'auto' && action !== 'manipulation' && !/pan-(x|left|right)/.test(action)) return true;
    }
    return false;
  }

  addEventListener('touchstart', (event) => {
    if (touch && touch.active) on.end(0);
    touch = null;
    if (event.touches.length !== 1) return;
    const { screenX, screenY } = event.touches[0];
    touch = { x: screenX, y: screenY, at: Date.now(), target: event.target, active: false, track: [] };
  }, { passive: true, capture: true });

  addEventListener('touchmove', (event) => {
    if (!touch) return;
    const { screenX, screenY } = event.touches[0];
    const dx = screenX - touch.x, dy = screenY - touch.y;
    if (!touch.active) {
      if (Math.abs(dy) < 10 || Math.abs(dy) < Math.abs(dx) * 1.3) return;   // not yet clear, or sideways
      if (Math.abs(dx) > 24 || event.defaultPrevented || keepsVertical(touch.target, Math.sign(dy))) { touch = null; return; }
      touch.active = true;
      touch.y = screenY;
      on.start();
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (event.cancelable) event.preventDefault();
    const now = Date.now();
    touch.track.push([now, screenY]);
    while (touch.track.length > 2 && now - touch.track[0][0] > 90) touch.track.shift();
    on.move(dy);
  }, { passive: false, capture: true });

  function finish(event, lifted) {
    const done = touch;
    touch = null;
    if (!done) return;
    if (done.active) {
      if (event.cancelable) event.preventDefault();
      const first = done.track[0], last = done.track[done.track.length - 1];
      on.end(lifted && first && last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0);
      return;
    }
    const { screenX, screenY } = event.changedTouches[0];
    const dx = screenX - done.x, dy = screenY - done.y;
    const quick = lifted && Date.now() - done.at < 700 && Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3;
    if (quick && on.side && !keepsSideways(done.target)) on.side(dx < 0 ? 1 : -1);
  }
  addEventListener('touchend', (event) => finish(event, true), { passive: false, capture: true });
  addEventListener('touchcancel', (event) => finish(event, false), { capture: true });
}
