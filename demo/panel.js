// A stand-in for the PhoneBox panel: its pages side by side, each in the same sandboxed frame and with the same
// bridge as on the phone (prelude.html is PhoneBox's own). It answers run, goto and swipe the way the panel does.

const KINDS = ['state', 'push', 'weather', 'work', 'quotas'];
const SLIDE = 'transform 420ms cubic-bezier(.25, .8, .3, 1)';
const names = Object.keys(PAGES);
const screen_ = document.getElementById('screen');
const query = new URLSearchParams(location.search);
for (const look of ['bare', 'stage']) document.body.classList.toggle(look, query.has(look));

document.fonts.add(new FontFace('Dekko Demo', `url(${FONT})`, { weight: '100 900' }));      // in this file once, and from here into every page

/** What PhoneBox shows behind its pages: a picture that keeps still while they slide, and one a page has for itself, which goes with it.
 *  It lays black over them, or white with its theme White. */
function behind({ theme, pictures }) {
  const drawn = (one) => {
    const shade = `rgba(${theme === 'white' ? '255, 255, 255' : '0, 0, 0'}, ${one.dim / 100})`;
    return `linear-gradient(${shade}, ${shade}), url("${one.picture}") ${one.place} / cover`;
  };
  screen_.style.background = pictures[''] ? drawn(pictures['']) : '';
  frames.forEach((frame) => { frame.style.background = pictures[frame.name] ? drawn(pictures[frame.name]) + (theme === 'white' ? ', #fff' : ', #000') : ''; });
}

let current = names.indexOf(query.get('page')), touched = performance.now();
if (current < 0) current = names.indexOf('shortcuts');

const frames = names.map((name, i) => {
  const frame = document.createElement('iframe');
  const token = Math.random().toString(16).slice(2);
  frame.name = name;
  frame.title = name;
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.style.transform = 'translateX(' + (i - current) * 100 + '%)';
  frame.srcdoc = PRELUDE.replace('__PB_FRAME__', token) + PAGES[name].replace(/dekko:once:(\d+);/g, (_, i) => ONCE[i]).replaceAll('dekko:font', FONT);
  frame.addEventListener('load', () => { frame.ready = true; KINDS.forEach((kind) => send(frame, kind)); });
  screen_.append(frame);
  return frame;
});

function send(frame, kind) {
  if (frame.ready && mac.data[kind]) frame.contentWindow.postMessage({ phonebox: 'data', kind, value: mac.data[kind] }, '*');
}
mac.onChange = (kind) => frames.forEach((frame) => send(frame, kind));

/** On a phone only the page that is seen is drawn. The others lie beside the screen, and a phone that shows a website with this in it would draw them all. */
let resting = 0;
function rest(ms) {
  if (!matchMedia('(pointer: coarse)').matches) return;
  clearTimeout(resting);
  resting = setTimeout(() => frames.forEach((frame, i) => { frame.style.visibility = i === current ? 'visible' : 'hidden'; }), ms);
}
rest(0);

/** `still`: at once, where nobody sees it slide. */
function show(name, direction, still) {
  const to = names.indexOf(name);
  if (to < 0 || to === current) return;
  const side = direction || (to > current ? 1 : -1), from = frames[current], next = frames[to];
  frames.forEach((frame) => { frame.style.transition = 'none'; });
  from.style.visibility = next.style.visibility = 'visible';
  next.style.transform = 'translateX(' + side * 100 + '%)';
  void next.offsetWidth;
  if (!still) from.style.transition = next.style.transition = SLIDE;
  from.style.transform = 'translateX(' + -side * 100 + '%)';
  next.style.transform = 'none';
  current = to;
  touched = performance.now();
  rest(450);
}
mac.openPage = (id) => show(id.replace('dekko-', ''));

/** PhoneBox goes to its first page when nobody has touched the phone for a while. Here only in a test that says for how many seconds. */
if (query.has('idle')) setInterval(() => { if (performance.now() - touched > query.get('idle') * 1000) show('shortcuts'); }, 250);

// the tests read these: everything the pages ran, and what the installer makes no shortcut for
const runs = [], problems = [];
addEventListener('message', (event) => {
  const message = event.data, frame = frames.find((item) => item.contentWindow === event.source);
  if (!frame || !message) return;
  if (message.demo === 'which edges') frame.contentWindow.postMessage({ demo: 'edges', sizes }, '*');
  if (message.phonebox === 'run') {
    if (message.id !== 'dekko-shown') runs.push(message.value === undefined ? message.id : message.id + ' ' + message.value);      // that one is for the hotkeys, and nobody pressed anything
    if (!SHORTCUTS.includes(message.id)) problems.push(message.id);
    mac.run(message.id.replace('dekko-', ''), message.value);
  }
  if (message.phonebox === 'goto') show(String(message.page).replace('dekko-', ''));
  if (message.phonebox === 'touch' && frames[current] === frame) touched = performance.now();
  if (message.phonebox === 'swipe' && frames[current] === frame) show(names[(current + message.dir + names.length) % names.length], message.dir);
});

function button(parent, label, action) {
  const node = document.createElement('button');
  node.textContent = label;
  node.addEventListener('click', action);
  document.getElementById(parent).append(node);
}
if (names.includes('stopwatch')) button('pages', 'Stopwatch', () => mac.go('stopwatch'));
button('pages', 'Tasks', () => mac.go('tasks'));
button('pages', 'Shortcuts', () => mac.go('shortcuts'));
button('pages', 'Music', () => mac.go('music'));
button('pages', 'Agents', () => mac.go('agents'));
button('pages', 'Controls', () => mac.go('controls'));
button('pages', 'Standby', () => mac.go('standby'));
button('scenes', 'Finish an AI session', () => mac.finishSession());
button('scenes', 'Meeting in two minutes', () => mac.announceMeeting());
button('scenes', 'Start a call', () => mac.call(!mac.live.microphone.length));
const callButton = document.getElementById('scenes').lastChild;
mac.onCall = (on) => { callButton.textContent = on ? 'End the call' : 'Start a call'; };
button('scenes', 'Lock the computer', () => mac.lock(!mac.locked));
const lockButton = document.getElementById('scenes').lastChild;
mac.onLock = (on) => { lockButton.textContent = on ? 'Unlock the computer' : 'Lock the computer'; };

for (const [id, theme] of [['dekko', { name: 'Dekko', background: '#000000', accent: '#0a84ff', foreground: '#ffffff' }], ...Object.entries(THEMES)]) {
  button('themes', '', (event) => {
    mac.push('theme', id === 'dekko' ? false : theme);
    for (const node of event.target.parentNode.children) node.setAttribute('aria-pressed', String(node === event.target));
  });
  const dot = document.getElementById('themes').lastChild;
  dot.title = theme.name;
  dot.setAttribute('aria-label', theme.name);
  dot.setAttribute('aria-pressed', String(id === 'dekko'));
  dot.style.background = `linear-gradient(135deg, ${theme.background} 50%, ${theme.accent} 50%)`;
}

/** What a notch and the bars of a phone take: pixels at the top, right, bottom and left. */
let sizes = [0, 0, 0, 0];
function edges(of) { sizes = of; frames.forEach((frame) => frame.contentWindow?.postMessage({ demo: 'edges', sizes }, '*')); }

/** A finger told of by the page around the demo: 'pointerdown', 'pointermove', 'pointerup' or 'pointercancel' at x and y, in pixels of the screen. */
const point = (type, x, y) => frames[current].contentWindow.postMessage({ demo: 'point', type, x, y }, '*');

window.demo = { mac, themes: THEMES, show, behind, runs, problems, frames, edges, point, get page() { return names[current]; } };
if (BEHIND) behind(BEHIND);
mac.start();
if (['controls', 'standby'].includes(query.get('page'))) {      // the settings page shows them this way; a page that is not there yet would not hear it
  const waiting = setInterval(() => {
    if (!frames.every((frame) => frame.ready)) return;
    clearInterval(waiting);
    setTimeout(() => mac.turn(query.get('page')), 300);
  }, 100);
}
