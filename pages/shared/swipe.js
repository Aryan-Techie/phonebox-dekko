// Vertical swipes between a page and its two layers. Runs in the page and, as text, in every page inside it, so it may
// not use anything from outside itself. Touch events, not pointer events: only a touchmove can still be
// taken from a list that has reached its end.

/**
 * on.start(), on.move(dy), on.end(speed in px per ms) follow a vertical swipe; on.side(1 or -1) is a quick sideways one.
 * A list that can still scroll in that direction, or that was scrolling a moment ago, and anything marked data-drag keep
 * their own movement. So does all of the page while on.busy() says that it has the finger. A pull downward may be the
 * page's: on.pull(node) gives { move(dy), end(lifted) } for one it wants, null for one that does nothing, and undefined where it is a swipe like any other.
 */
function verticalSwipe(on) {
  let touch = null, scrolled = 0;
  addEventListener('scroll', () => { scrolled = Date.now(); }, { passive: true, capture: true });

  function keepsVertical(node, direction) {
    for (; node && node.nodeType === 1; node = node.parentElement) {
      if (node.hasAttribute('data-drag')) return true;
      if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 2) {
        const atEnd = direction > 0 ? node.scrollTop <= 0 : node.scrollTop + node.clientHeight >= node.scrollHeight - 2;
        if (!atEnd || touch.at - scrolled < 400) return true;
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
    if (touch && touch.pull) touch.pull.end(false);
    else if (touch && touch.active) on.end(0);
    touch = null;
    if (event.touches.length !== 1) return;
    const { screenX, screenY } = event.touches[0];
    touch = { x: screenX, y: screenY, at: Date.now(), target: event.target, active: false, track: [] };
  }, { passive: true, capture: true });

  addEventListener('touchmove', (event) => {
    if (!touch) return;
    const { screenX, screenY } = event.touches[0];
    const dx = screenX - touch.x, dy = screenY - touch.y;
    if (touch.pull) {
      if (event.cancelable) event.preventDefault();
      touch.pull.move(dy);
      return;
    }
    if (!touch.active) {
      if (on.busy && on.busy()) { touch = null; return; }
      if (Math.abs(dy) < 10 || Math.abs(dy) < Math.abs(dx) * 1.3) return;   // not yet clear, or sideways
      if (Math.abs(dx) > 24 || event.defaultPrevented || keepsVertical(touch.target, Math.sign(dy))) { touch = null; return; }
      if (event.cancelable) event.preventDefault();
      const pull = dy > 0 && on.pull ? on.pull(touch.target) : undefined;
      if (pull) (touch.pull = pull).move(dy);
      else if (pull === null) touch = null;
      else { touch.active = true; touch.y = screenY; on.start(); }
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
    if (done.pull) {
      if (event.cancelable) event.preventDefault();
      done.pull.end(lifted);
      return;
    }
    if (done.active) {
      if (event.cancelable) event.preventDefault();
      const first = done.track[0], last = done.track[done.track.length - 1];
      on.end(lifted && first && last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0);
      return;
    }
    const { screenX, screenY } = event.changedTouches[0];
    const dx = screenX - done.x, dy = screenY - done.y;
    const quick = lifted && Date.now() - done.at < 700 && Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3;
    if (quick && on.side && !(on.busy && on.busy()) && !keepsSideways(done.target)) on.side(dx < 0 ? 1 : -1);
  }
  addEventListener('touchend', (event) => finish(event, true), { passive: false, capture: true });
  addEventListener('touchcancel', (event) => finish(event, false), { capture: true });
}
