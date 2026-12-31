// Pages of ours inside this one, each in a frame: Controls and Standby above and below it, and on a tablet the page in
// the other half. They get what PhoneBox tells this page, and what they ask for goes through this page.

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
    if (message.dekko === 'room') document.body.classList.toggle('room', message.on === true);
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
    busy() { return !!window.dekkoLayer.busy && window.dekkoLayer.busy(); },
    pull(node) { return window.dekkoLayer.pull ? window.dekkoLayer.pull(node) : undefined; },
  });
  addEventListener('load', () => tell('ready'));
}

const LAYER_HEAD = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<meta name="color-scheme" content="dark"><script>(' + layerBridge + ')(' + verticalSwipe + ')</' + 'script>';
const KINDS = ['state', 'push', 'weather', 'work', 'quotas'];

// The scripts every page starts with are in this one already, between two seams (pages.py). A second copy in each page would only make PhoneBox's settings larger.
const BASE = document.currentScript.textContent.split('\n//----\n')[1];

const latest = {};

/** A page of ours in a frame inside this one. The styles all of them share are in LAYERS once. */
function inside(name, title, more = '') {
  const { css, html, start, js } = LAYERS.pages[name], frame = el('iframe', { title });
  frame.srcdoc = LAYER_HEAD + LAYERS.head + '<style>' + LAYERS.css + css + more + '</style>' + html
    + '<script>(() => {\n"use strict";\n' + start + '\n' + BASE + '\n' + js + '\n})();</' + 'script>';
  return { name, frame, shown: false, ready: false, told: false };
}

const hosted = [];      // every page inside this one
let isSeen = (item) => item.shown;

function send(item, message) {
  if (item.ready) item.frame.contentWindow.postMessage(message, '*');
}
const sendData = (item, kind) => { if (kind in latest) send(item, { dekko: 'data', kind, value: latest[kind] }); };

/** Each hears a real true or false. While it is out of sight it gets no data and runs no timers. */
function tellVisible() {
  for (const item of hosted) {
    const on = visible && isSeen(item);
    if (on === item.told || !item.ready) continue;
    item.told = on;
    if (on) KINDS.forEach((kind) => sendData(item, kind));
    send(item, { dekko: 'visible', on });
  }
}

// what a page inside can ask for; layers.js and beside.js add to it
const asks = {
  __proto__: null,
  ready(item) { item.ready = true; item.told = false; sendData(item, 'push'); tellVisible(); },
  run(item, { id, value }) { panel.run(id, value); },
  goto(item, { page }) { item.goto(page); },
  side(item, { step }) { item.side(step); },
};
addEventListener('message', (event) => {
  const message = event.data, item = hosted.find(({ frame }) => frame.contentWindow === event.source);
  if (item && message && message.dekko in asks) asks[message.dekko](item, message);
});

KINDS.forEach((kind) => panel.on(kind, (value) => {
  latest[kind] = value;
  hosted.forEach((item) => { if (item.told) sendData(item, kind); });
}));
for (const look of ['theme', 'wallpaper']) onPush(look, () => hosted.forEach((item) => sendData(item, 'push')));   // also while out of sight, so that none comes in in the wrong colours
onVisible(tellVisible);
