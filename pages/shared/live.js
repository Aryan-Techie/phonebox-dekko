// The red light in the island while a microphone or camera is in use. A tap mutes the microphone for every app at
// once, and a second one gives it back. It says what it is for a moment, then keeps to a few letters. A hold puts the
// microphone on the whole screen, for a call: red as long as it is live, black once it is muted, and a tap anywhere does either.

const LIVE_WORDS = 5000;   // ms the long text stays
const DOUBT = 3000;        // ms a tap counts without a word from the computer. It says nothing where nothing has changed: muting did not work, or was taken back at once

const light = el('div', { id: 'live', role: 'status' });
island.add(light, 2);
let live = null, liveTimer = 0, saidMuted = false, doubt = 0;

const inUse = (now) => !!now && (now.camera === true || (Array.isArray(now.microphone) && now.microphone.length > 0));

// ---- on the whole screen

const call = (() => {
  const FAR = .25, QUICK = .5;      // how far a finger pulls it away, of the screen's height, or how quickly, in px per ms
  const node = el('div', { id: 'call', class: 'hang', 'data-drag': true }), inner = el('div', {});
  node.append(inner);
  document.body.append(node);
  let isOpen = false, from = null;

  function paint() {
    if (!isOpen) return;
    const muted = live.muted === true, [x, y] = drift();
    node.classList.toggle('muted', muted);
    inner.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    render(inner, [muted, live, clockTime(macNow())], () => [
      el('p', { class: 'top' }, live.camera && glyph('video'), el('span', { class: 'clip' }, live.microphone.join(', ')), el('span', {}, clockTime(macNow()))),
      el('div', { class: 'large' }, glyph(muted ? 'micoff' : 'mic'), el('div', {}, el('h1', {}, muted ? say('Muted') : say('Live')), el('p', {}, muted ? say('Microphone is muted') : say('Microphone is live')))),
      el('p', { class: 'hint' }, !live.canMute ? '' : muted ? say('Tap anywhere to speak') : say('Tap anywhere to mute')),
    ]);
  }

  /** `way`: where a finger has thrown it, 1 for down. */
  function put(on, way = -1) {
    if (on === isOpen) return;
    isOpen = on;
    from = null;
    node.classList.remove('drag');
    node.style.transform = on || way < 0 ? '' : 'translateY(100%)';
    if (on) paint();
    node.classList.toggle('show', on);
  }

  node.addEventListener('pointerdown', (event) => { if (event.isPrimary && isOpen) from = { y: event.clientY, x: event.clientX, at: event.timeStamp, pulls: false, far: 0 }; });
  node.addEventListener('pointermove', (event) => {
    if (!from) return;
    const dy = event.clientY - from.y;
    from.far = Math.max(from.far, Math.abs(dy), Math.abs(event.clientX - from.x));
    if (!from.pulls && Math.abs(dy) < 8) return;
    from.pulls = true;
    node.classList.add('drag');
    node.style.transform = 'translateY(' + dy + 'px)';
  });
  node.addEventListener('pointerup', (event) => {
    if (!from) return;
    const { y, at, pulls, far } = from, dy = event.clientY - y;
    from = null;
    node.classList.remove('drag');
    if (pulls && (Math.abs(dy) > innerHeight * FAR || (Math.abs(dy) > 30 && Math.abs(dy) / (event.timeStamp - at) > QUICK))) return put(false, Math.sign(dy));
    node.style.transform = '';
    if (far <= MOVE_LIMIT) toggleMute();
  });
  node.addEventListener('pointercancel', () => { from = null; node.classList.remove('drag'); node.style.transform = ''; });      // a finger to the side turns the page
  onVisible((on) => { if (!on) put(false); });
  whileVisible(5000, () => {
    paint();
    if (isOpen) parent.postMessage({ phonebox: 'touch' }, '*');      // as the stopwatch does it: PhoneBox stays on the page during the call
  });
  return { paint, put };
})();

function paintLive() {
  const listens = live.microphone.length > 0, muted = listens && live.muted === true;
  const what = !listens ? say('Camera is on') : muted ? say('Microphone is muted') : live.camera ? say('Microphone and camera are live') : say('Microphone is live');
  const apps = live.microphone.slice(0, 2).join(', ');
  const hint = !listens || !live.canMute ? '' : muted ? say('Tap to speak') : say('Tap to mute');
  light.classList.toggle('muted', muted);
  render(light, [what, apps, hint], () => [
    listens ? glyph(muted ? 'micoff' : 'mic') : null,
    live.camera ? el('i', {}, glyph('video')) : null,
    el('b', { class: 'short' }, !listens ? say('On|camera') : muted ? say('Muted') : say('Live')),
    el('span', { class: 'long' }, el('b', {}, what), el('small', { class: 'clip' }, [apps, hint].filter(Boolean).join(' · '))),
  ].filter(Boolean));
  island.arrange();
  call.paint();
}

/** Mutes, or gives the sound back. */
function toggleMute() {
  if (!live.canMute) return;
  live.muted = !live.muted;   // the computer says the same in a moment. If not, what it said last is so: nobody may take a live microphone for a muted one
  clearTimeout(doubt);
  doubt = setTimeout(() => { if (live) { live.muted = saidMuted; paintLive(); } }, DOUBT);
  paintLive();
  run('microphone');
}

function sayLive() {
  light.classList.add('open');
  island.arrange();
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => { light.classList.remove('open'); island.arrange(); }, LIVE_WORDS);
}

onPush('live', (now, fresh) => {
  const before = live;
  live = inUse(now) ? Object.assign({}, now, { microphone: Array.isArray(now.microphone) ? now.microphone : [] }) : null;
  clearTimeout(doubt);
  saidMuted = !!live && live.muted === true;
  light.classList.toggle('show', !!live);
  if (!live || !live.microphone.length) call.put(false);
  if (!live) {
    light.classList.remove('open');
    return island.arrange();
  }
  paintLive();
  if (fresh && (!before || before.muted !== live.muted || (live.camera && !before.camera))) sayLive();
});

pressable(document.body, '#live', { tap() {
  if (!live) return;
  if (live.microphone.length) toggleMute();
  sayLive();
}, hold() {
  if (!live || !live.microphone.length) return false;
  call.put(true);
} });
