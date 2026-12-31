// Controls (above) and Standby (below) every page: pages of their own in two frames that move with the page they are on.
// Position 1 shows Controls, 0 the page itself, -1 Standby; everything between is a finger on its way.

/** { settle, toggle, leaveFor, isOpen }. In a room of its own, because it is part of every page and their names are many. */
const sheets = (() => {
  const HOME = PAGE === 'shortcuts';      // where PhoneBox turns to when the computer locks
  const layers = [];

  /** What moves: all of the page but the wallpaper, which keeps still, and what lies on top of everything. */
  const itself = () => [...document.body.children].filter((node) => !node.matches('script, style, .layer, #wall, #popup, .hang'));
  const layerNamed = (name) => layers.find((item) => item.name === name);

  let position = 0, resting = 0, frameRequest = 0, settling = 0, leaving = false, covered = false;
  isSeen = (item) => item.shown && (layers.includes(item) || !covered);

  /** Shortcuts has them from the start. The other pages wait until somebody looks at them: an old phone has little memory. */
  function makeLayers() {
    if (layers.length) return;
    for (const [name, at] of [['controls', 1], ['standby', -1]]) {
      const item = Object.assign(inside(name, name), {
        at,
        goto: (page) => (page === PREFIX + PAGE ? settle(0, 380) : leaveFor(() => panel.goto(page))),
        side: (step) => leaveFor(() => openPage(PAGES[(PAGES.indexOf(PAGE) + step + PAGES.length) % PAGES.length])),
      });
      item.frame.className = 'layer';
      hosted.push(item);
      layers.push(item);
      document.body.append(item.frame);
    }
    draw(0);
  }

  function draw(ms) {
    const move = (node, at) => {
      node.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.2, .9, .25, 1)' : at ? 'none' : '';
      node.style.transform = at ? 'translateY(' + at * 100 + 'vh)' : '';
    };
    itself().forEach((node) => move(node, position));
    layers.forEach((item) => move(item.frame, position - item.at));
  }

  /** Out of sight behind a layer the page is not drawn. */
  function cover(on) {
    covered = on;
    itself().forEach((node) => { node.style.visibility = on ? 'hidden' : ''; });
  }

  function showLayers(isShown) {
    for (const item of layers) {
      item.shown = isShown(item);
      item.frame.style.visibility = item.shown ? 'visible' : 'hidden';
    }
    tellVisible();
  }

  /** Comes to rest at 1, 0 or -1. With ms 0 it is simply there. */
  function settle(to, ms) {
    makeLayers();
    clearTimeout(settling);
    leaving = false;
    cancelAnimationFrame(frameRequest);
    const from = position;
    cover(false);
    showLayers((item) => item.at === to || (ms > 0 && from * item.at > 0));
    void document.body.offsetHeight;   // the start of the move is on screen before its end is set
    position = resting = to;
    draw(ms);
    settling = setTimeout(() => {
      draw(0);
      cover(position !== 0);
      showLayers((item) => item.at === position);
    }, ms + 30);
  }

  const swipe = {
    start() {
      makeLayers();
      clearTimeout(settling);
      resting = position;
      cover(false);
    },
    move(dy) {
      const above = resting > 0 || (!resting && !own.pull) ? 1 : 0;      // a page that wants the pulls has no Controls above it
      position = clamp(resting + dy / innerHeight, resting > 0 ? 0 : -1, above);
      cancelAnimationFrame(frameRequest);
      frameRequest = requestAnimationFrame(() => {
        showLayers((item) => position * item.at > 0 || resting === item.at);
        draw(0);
      });
    },
    end(speed) {
      const moved = position - resting;
      const far = Math.abs(speed) > .15 ? Math.sign(speed) === Math.sign(moved) : Math.abs(moved) > .25;
      const to = clamp(resting + (far ? Math.sign(moved) : 0), -1, 1);
      settle(to, Math.round(220 + 200 * Math.abs(to - position)));
    },
  };
  verticalSwipe({ start: swipe.start, move: swipe.move, end: swipe.end, busy: () => !!own.busy && own.busy(), pull: (node) => (own.pull ? own.pull(node) : undefined) });

  /** To another page. This one is back in place once it is out of sight, unless something else moves it before. */
  function leaveFor(open) {
    open();
    if (!position) return;
    clearTimeout(settling);
    leaving = true;
    settling = setTimeout(() => settle(0, 0), 500);
  }

  // the island stays above both, and what they have at the upper edge moves out from under it
  let hangs = false;
  const makeRoom = (item) => send(item, { dekko: 'room', on: hangs });
  island.onShow((on) => { hangs = on; layers.forEach(makeRoom); });

  const { ready } = asks;
  Object.assign(asks, {
    ready(item) { ready(item); if (layers.includes(item)) makeRoom(item); },
    start: () => swipe.start(),
    move: (item, { dy }) => swipe.move(dy),
    end: (item, { speed }) => swipe.end(speed),
  });

  /** Opens a layer, or closes it if it is what one sees. */
  function toggleLayer(name) {
    makeLayers();
    const { at } = layerNamed(name);
    settle(visible && position === at ? 0 : at, visible ? 380 : 0);
  }

  if (HOME) {
    // The computer locks: Standby until it is unlocked.
    let locked = false, away = false;
    if (CONFIG.standbyOnLock) onPush('locked', (value) => {
      if (value === locked) return;
      locked = value === true;
      away = false;
      settle(locked ? -1 : 0, visible ? 380 : 0);
    });

    // Nobody is there: Standby too, until somebody is. If it was open already, it stays.
    if (CONFIG.standbyWhenAway) onPush('away', (value) => {
      if (locked || (value === true) === away) return;
      if (value === true && position === -1 && !leaving) return;
      if (value !== true && position !== -1) { away = false; return; }   // someone went on from there with a finger
      away = value === true;
      settle(away ? -1 : 0, visible ? 380 : 0);
    });
    makeLayers();
  } else {
    let soon = 0;
    onVisible((on) => {
      clearTimeout(soon);
      if (on) soon = setTimeout(makeLayers, 900);
      else if (!document.hidden) leaveFor(() => {});      // PhoneBox turned to another page
    });
  }

  return { settle, toggle: toggleLayer, leaveFor, isOpen: () => position !== 0 };
})();
