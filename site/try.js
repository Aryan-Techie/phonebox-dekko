// The panel on the visitor's own phone: the demo over the whole screen, until they go back.
import { APPS } from './apps.js';

const $ = (id) => document.getElementById(id), panel = $('panel'), note = $('note');
let frame = null, awake = null, telling = 0;

const say = (text, ms = 2400) => { note.textContent = text; note.classList.add('told'); clearTimeout(telling); telling = setTimeout(() => note.classList.remove('told'), ms); };

/** What the notch and the bars of this phone take. The demo asks nobody but the page around it. */
function edges() {
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(panel);      // style.css sets them to the safe areas
  frame?.contentWindow.demo?.edges([paddingTop, paddingRight, paddingBottom, paddingLeft].map(parseFloat));
}

/** A tap opens nothing here, so the page says what it would do. */
function heard(mac, id, value) {
  const [, did, app] = /^(open|close)-(.+)$/.exec(id) || [];
  if (app === 'publish') say(did === 'open' ? 'Your computer runs a command' : 'The command is stopped');
  else if (APPS[app]) say(APPS[app][0] + (did === 'open' ? ' opens on your computer' : ' quits on your computer'));
  if (id === 'lock') say('Your computer is locked');
  if (/^(play|next|previous|seek|song|volume|mute|output)$/.test(id)) sound.follow(mac);
}

async function stayAwake() {
  try {
    awake = await navigator.wakeLock.request('screen');
    if (!frame) awake.release();      // they went back meanwhile
  } catch { /* an old browser, or a phone that saves its battery: it goes dark as always */ }
}

function start(event) {
  event.preventDefault();
  if (frame) return;
  frame = Object.assign(document.createElement('iframe'), { id: 'demo', title: 'Dekko, working on this phone' });
  frame.addEventListener('load', () => {
    const mac = frame?.contentWindow.demo?.mac;
    if (!mac) return;      // the empty frame loads, too
    if (mac.playing) mac.run('play');
    mac.position = 0; mac.running.clear(); mac.push('running', []); mac.tick();
    const run = mac.run.bind(mac), change = mac.change.bind(mac);
    mac.run = (id, value) => { run(id, value); heard(mac, id, value); };
    mac.change = (by) => { change(by); if (mac.playing) setTimeout(() => sound.follow(mac)); };
    sound.prepare();
    edges();
    panel.classList.add('on');
    say('Tap an app, or swipe sideways', 4200);
  });
  frame.src = '/demo.html?bare';
  panel.prepend(frame);
  panel.hidden = false;
  document.documentElement.classList.add('full');
  history.pushState({ panel: true }, '');      // so that "back" ends the panel and not the visit
  if (!('standalone' in navigator)) panel.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});      // not in Safari: an iPhone has none, and an iPad leaves it at a swipe down, which is how one gets to the controls
  stayAwake();
}

function stop() {
  if (!frame) return;
  const mac = frame.contentWindow.demo?.mac;
  if (mac?.playing) { mac.run('play'); sound.follow(mac); }
  frame.remove(); frame = null;
  awake?.release(); awake = null;
  panel.hidden = true; panel.classList.remove('on');
  document.documentElement.classList.remove('full');
  if (document.fullscreenElement) document.exitFullscreen();
  if (history.state?.panel) history.back();
}

$('start').addEventListener('click', start);
addEventListener('popstate', stop);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) stop(); });
document.addEventListener('visibilitychange', () => { if (frame && document.visibilityState === 'visible') stayAwake(); });      // the browser lets go of it whenever the page is out of sight
addEventListener('resize', () => setTimeout(edges, 60));

const carry = $('carry');
if (navigator.share && matchMedia('(hover: none) and (pointer: coarse)').matches) {
  carry.hidden = false;
  carry.addEventListener('click', () => navigator.share({ title: 'Dekko', text: 'Your old phone as a touch panel. Install it on your computer:', url: 'https://github.com/Aryan-Techie/phonebox-dekko#install' }).catch(() => {}));
}
