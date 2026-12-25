// Mac controls (above) and Standby (below) are pages of their own in two frames that move with Shortcuts.
// Position 1 shows Mac controls, 0 Shortcuts, -1 Standby; everything between is a finger on its way.

const layers = [['controls', 1], ['standby', -1]].map(([name, at]) => {
  const item = Object.assign(inside(name, name), {
    at,
    goto: (page) => leaveFor(() => panel.goto(page)),
    side: (step) => leaveFor(() => openPage(step > 0 ? 'music' : PAGES[(PAGES.indexOf('shortcuts') + PAGES.length - 1) % PAGES.length])),
  });
  item.frame.className = 'layer';
  hosted.push(item);
  return item;
});
isSeen = (item) => item.shown && (layers.includes(item) || $('desk').style.visibility !== 'hidden');
const layerNamed = (name) => layers.find((item) => item.name === name);

let position = 0, resting = 0, frameRequest = 0, settling = 0, leaving = false;

function draw(ms) {
  const move = (node, at) => {
    node.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.2, .9, .25, 1)' : 'none';
    node.style.transform = at ? 'translateY(' + at * 100 + '%)' : 'none';
  };
  move($('desk'), position);
  layers.forEach((item) => move(item.frame, position - item.at));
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
  clearTimeout(settling);
  leaving = false;
  cancelAnimationFrame(frameRequest);
  const from = position;
  $('desk').style.visibility = '';
  showLayers((item) => item.at === to || (ms > 0 && from * item.at > 0));
  void $('desk').offsetHeight;   // the start of the move is on screen before its end is set
  position = resting = to;
  draw(ms);
  settling = setTimeout(() => {
    $('desk').style.visibility = position ? 'hidden' : '';
    showLayers((item) => item.at === position);
  }, ms + 30);
}

const swipe = {
  start() {
    clearTimeout(settling);
    resting = position;
    $('desk').style.visibility = '';
  },
  move(dy) {
    position = clamp(resting + dy / innerHeight, resting > 0 ? 0 : -1, resting < 0 ? 0 : 1);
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
verticalSwipe({ start: swipe.start, move: swipe.move, end: swipe.end });

/** To another page. Shortcuts itself is back in place once it is out of sight, unless something else moves it before. */
function leaveFor(open) {
  open();
  clearTimeout(settling);
  leaving = true;
  settling = setTimeout(() => settle(0, 0), 500);
}

Object.assign(asks, {
  start: () => swipe.start(),
  move: (item, { dy }) => swipe.move(dy),
  end: (item, { speed }) => swipe.end(speed),
});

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

// Hotkeys: a second press of the same one goes back to Shortcuts.
onPush('go', (value, fresh) => {
  if (!fresh || !value) return;
  const target = layerNamed(value.to);
  if (target) settle(visible && position === target.at ? 0 : target.at, visible ? 380 : 0);
  else if (position) leaveFor(() => {});
});

layers.forEach((item) => document.body.append(item.frame));
draw(0);
