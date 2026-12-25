// Mac controls (above) and Standby (below) are pages of their own in two frames that move with Shortcuts.
// Position 1 shows Mac controls, 0 Shortcuts, -1 Standby; everything between is a finger on its way.

// What a layer gets in place of PhoneBox's bridge: the same phonebox.on, run and goto, passed on by this page.
// This function runs inside the layer, so like verticalSwipe it uses nothing from outside.
function layerBridge(verticalSwipe) {
  const listeners = {}, data = {}, visibility = [];
  const tell = (type, more) => parent.postMessage(Object.assign({ dekko: type }, more), '*');
  window.phonebox = {
    data,
    on(kind, fn) { (listeners[kind] = listeners[kind] || []).push(fn); if (kind in data) fn(data[kind]); },
    run(id, value) { tell('run', { id, value }); },
    goto(page) { tell('goto', { page }); },
  };
  window.dekkoLayer = { onVisible(fn) { visibility.push(fn); } };
  addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== parent || !message || !message.dekko) return;
    if (message.dekko === 'visible') visibility.forEach((fn) => fn(message.on === true));
    if (message.dekko !== 'data') return;
    data[message.kind] = message.value;
    (listeners[message.kind] || []).forEach((fn) => { try { fn(message.value); } catch (error) { console.error(error); } });
  });
  verticalSwipe({
    start() { tell('start'); },
    move(dy) { tell('move', { dy }); },
    end(speed) { tell('end', { speed }); },
    side(step) { tell('side', { step }); },
  });
  addEventListener('load', () => tell('ready'));
}

const LAYER_HEAD = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<meta name="color-scheme" content="dark"><script>(' + layerBridge + ')(' + verticalSwipe + ')</' + 'script>';
const KINDS = ['state', 'push', 'weather'];

const latest = {};
const layers = [['controls', 1], ['standby', -1]].map(([name, at]) => {
  const frame = el('iframe', { class: 'layer', title: name });
  frame.srcdoc = LAYER_HEAD + LAYERS[name];
  return { name, at, frame, shown: false, ready: false, told: false };
});
const layerNamed = (name) => layers.find((item) => item.name === name);

let position = 0, resting = 0, frameRequest = 0, settling = 0, leaving = false;

function send(item, message) {
  if (item.ready) item.frame.contentWindow.postMessage(message, '*');
}
const sendData = (item, kind) => { if (kind in latest) send(item, { dekko: 'data', kind, value: latest[kind] }); };

/** A layer hears a real true or false. While it is out of sight it gets no data and runs no timers. */
function tellVisible() {
  for (const item of layers) {
    const on = item.shown && visible;
    if (on === item.told || !item.ready) continue;
    item.told = on;
    if (on) KINDS.forEach((kind) => sendData(item, kind));
    send(item, { dekko: 'visible', on });
  }
}

function draw(ms) {
  const move = (node, at) => {
    node.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.2, .9, .25, 1)' : 'none';
    node.style.transform = at ? 'translateY(' + at * 100 + '%)' : 'none';
  };
  move($('deck'), position);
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
  $('deck').style.visibility = '';
  showLayers((item) => item.at === to || (ms > 0 && from * item.at > 0));
  void $('deck').offsetHeight;   // the start of the move is on screen before its end is set
  position = resting = to;
  draw(ms);
  settling = setTimeout(() => {
    showLayers((item) => item.at === position);
    $('deck').style.visibility = position ? 'hidden' : '';
  }, ms + 30);
}

const swipe = {
  start() {
    clearTimeout(settling);
    resting = position;
    $('deck').style.visibility = '';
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

addEventListener('message', (event) => {
  const message = event.data, item = layers.find(({ frame }) => frame.contentWindow === event.source);
  if (!item || !message) return;
  switch (message.dekko) {
    case 'ready': item.ready = true; item.told = false; sendData(item, 'push'); tellVisible(); break;
    case 'run': panel.run(message.id, message.value); break;
    case 'goto': leaveFor(() => panel.goto(message.page)); break;
    case 'side': leaveFor(() => openPage(message.step > 0 ? 'music' : PAGES[(PAGES.indexOf('shortcuts') + PAGES.length - 1) % PAGES.length])); break;
    case 'start': swipe.start(); break;
    case 'move': swipe.move(message.dy); break;
    case 'end': swipe.end(message.speed); break;
  }
});

KINDS.forEach((kind) => panel.on(kind, (value) => {
  latest[kind] = value;
  layers.forEach((item) => { if (item.told) sendData(item, kind); });
}));
onPush('theme', () => layers.forEach((item) => sendData(item, 'push')));   // also while out of sight, so that a layer never comes in in the wrong colours
onVisible(tellVisible);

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
