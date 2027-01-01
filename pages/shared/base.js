// The small runtime every page starts with. The builder puts the shared files and a page's own script
// into one function, so these names never leave the page.

const PREFIX = 'dekko-';
const panel = window.phonebox;
const layer = window.dekkoLayer;   // set when this page is inside another one (Controls, Standby, the other half of a tablet)
const own = layer || {};           // what a page does with a finger itself: busy() and pull(node), for swipe.js

// ---- elements. Text from outside always goes in as text, never as HTML.

const $ = (id) => document.getElementById(id);

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const name in props) {
    const value = props[name];
    if (value == null || value === false) continue;
    if (name === 'style') for (const key in value) node.style.setProperty(key, value[key]);
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child != null && child !== false && child !== ''));
  return node;
}

/** One of the drawings in glyphs.js. */
function glyph(name) {
  const holder = document.createElement('template');
  holder.innerHTML = '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">' + (GLYPHS[name] || '') + '</svg>';
  return holder.content.firstChild;
}

/** Replaces a node's children only when `key` changed, and keeps its scroll position. */
function render(node, key, build) {
  const stamp = JSON.stringify(key);
  if (node.dekkoStamp === stamp) return;
  node.dekkoStamp = stamp;
  const top = node.scrollTop;
  node.textContent = '';
  node.append(...[build()].flat());
  node.scrollTop = top;
}

/** Writes text only when it changed: a clock that rewrites itself every second costs battery. */
function setText(node, text) {
  if (node.textContent !== String(text)) node.textContent = text;
}

/** PhoneBox sends every temperature in Celsius. In which unit it is shown was chosen there. */
const temperature = (celsius, fahrenheit) => Math.round(fahrenheit ? celsius * 9 / 5 + 32 : celsius) + '°';

/** Fills a bar up to `part`, from 0 to 1. In steps of a thousandth: a phone draws the screen anew for every move, also for one nobody can see. */
function fill(node, part) {
  const scale = 'scaleX(' + Math.round(clamp(part, 0, 1) * 1000) / 1000 + ')';
  if (node.dekkoScale !== scale) node.style.transform = node.dekkoScale = scale;
}

// ---- the shape of the screen

const fits = (query) => matchMedia(query).matches;
const stands = () => fits('(orientation: portrait)');
const isTablet = () => fits('(min-width: 900px) and (min-height: 620px), (min-width: 620px) and (min-height: 900px)');      // two pages fit beside each other (beside.js)

/** Calls fn now and whenever the page gets another size. A frame starts without one, and a media query does not always hear of its first. */
function onShape(fn) {
  fn();
  new ResizeObserver(fn).observe(document.documentElement);
}

/** x and y in px for a page that stands still for hours: other ones every other minute, so that no line stays on the same spot. */
const DRIFT = [[0, 0], [2, 1], [4, 0], [3, -2], [1, -4], [-1, -2], [-3, -3], [-4, 0], [-2, 2], [0, 4], [2, 3], [1, 1]];
const drift = () => DRIFT[Math.floor(Date.now() / 120e3) % DRIFT.length];

// ---- the panel

/** Runs one of Dekko's own PhoneBox shortcuts. Only its id and, at most, one number leave the page. */
const run = (id, value) => {
  if (value != null) valueAt[id] = performance.now();
  panel.run(PREFIX + id, value);
};
const valueAt = {};
const ARRIVED = 500;   // ms until a number has done its work for sure: PhoneBox may hold it for 300, and then a program has to start

/** Runs `id` once the last number sent to `earlier` has arrived. One that came later would undo it: a level ends the silence. */
const runAfter = (earlier, id) => {
  const wait = (valueAt[earlier] || -ARRIVED) + ARRIVED - performance.now();
  if (wait > 0) setTimeout(() => run(id), wait);
  else run(id);
};
const openPage = (name) => panel.goto(PREFIX + name);

let skew = 0;   // the Mac's clock minus the phone's
panel.on('state', (state) => { if (state && state.ts) skew = state.ts - Date.now(); });
const macNow = () => Date.now() + skew;

/**
 * Calls fn(value, fresh) when the value under one of Dekko's push keys changes. `fresh` is false for a value that was
 * already there when the page loaded or that is older than ten seconds: worth drawing, too late to act on.
 */
function onPush(key, fn) {
  let seen = null, first = true;
  panel.on('push', (all) => {
    if (!all) return;
    const item = all[PREFIX + key];
    const stamp = item ? item.at + JSON.stringify(item.data) : '';
    if (stamp === seen) return;
    const fresh = !first && !!item && macNow() - item.at < 10000;
    seen = stamp;
    first = false;
    if (item) fn(item.data, fresh);
  });
}

// ---- on screen or not. A page that cannot be seen stops all its timers.

let visible = false;
const visibleListeners = [];

function setVisible(now) {
  now = !!now;
  if (now === visible) return;
  visible = now;
  visibleListeners.forEach((fn) => fn(now));
}

const onVisible = (fn) => { visibleListeners.push(fn); };

/**
 * Runs fn now and every `ms`, only while the page is on screen, and at once when it comes back. If fn returns a number, the
 * next time is in so many ms. Returns a function that does not wait for the next time.
 */
function whileVisible(ms, fn) {
  let timer = 0;
  const again = () => {
    let next = 0;
    try { next = fn(); } finally { timer = setTimeout(again, next > 0 && next !== true ? next : ms); }      // a mistake in one round does not end the next ones
  };
  const update = (on) => {
    clearTimeout(timer);
    if (on) again();
  };
  onVisible(update);
  if (visible) update(true);
  return () => update(visible);
}

if (layer) {
  layer.onVisible(setVisible);
} else {
  let inView = true;
  const update = () => setVisible(inView && !document.hidden);
  new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].intersectionRatio > .05;
    update();
  }, { threshold: [0, .05, .6] }).observe(document.documentElement);
  document.addEventListener('visibilitychange', update);
}

// ---- words and times

/** A text of ours, with `values` in place of its {}s. The builder puts the words of the chosen language here (pages.py), so
 * what stands between the quotes is always a whole text, never a variable. A word after | tells two meanings apart. */
const say = (text, ...values) => text.replace(/{}/g, () => values.shift());

const HOUR = 3600e3, DAY = 24 * HOUR;
const LOCALE = CONFIG.locale || undefined;
/** How many days of its week are over on that day. In America a week starts on a Sunday. */
const inWeek = (date) => (date.getDay() - CONFIG.firstDay + 7) % 7;
const dayStart = (time) => { const d = new Date(time); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const daysBetween = (from, to) => Math.round((dayStart(to) - dayStart(from)) / DAY);
const clockTime = (time) => new Date(time).toLocaleTimeString(CONFIG.clock24 ? 'en-GB' : 'en-US', { hour: 'numeric', minute: '2-digit' });
const pad = (n) => String(n).padStart(2, '0');
const minSec = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + pad(s % 60); };

function shortTime(ms) {
  const minutes = Math.max(0, Math.round(ms / 60e3));
  if (minutes < 60) return minutes + 'm';
  return Math.floor(minutes / 60) + 'h' + (minutes % 60 ? ' ' + (minutes % 60) + 'm' : '');
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const buzz = (ms = 12) => { try { navigator.vibrate(ms); } catch (_) { /* no motor, or not allowed */ } };

document.addEventListener('contextmenu', (event) => event.preventDefault());
document.querySelectorAll('[data-glyph]').forEach((node) => node.prepend(glyph(node.dataset.glyph)));
