// The red light in the island while a microphone or camera is in use. A tap mutes the microphone for every app at
// once, and a second one gives it back. It says what it is for a moment, then keeps to a few letters.

const LIVE_WORDS = 5000;   // ms the long text stays

const light = el('div', { id: 'live', role: 'status' });
island.add(light, 2);
let live = null, liveTimer = 0;

const inUse = (now) => !!now && (now.camera === true || (Array.isArray(now.microphone) && now.microphone.length > 0));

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
  light.classList.toggle('show', !!live);
  if (!live) {
    light.classList.remove('open');
    return island.arrange();
  }
  paintLive();
  if (fresh && (!before || before.muted !== live.muted || (live.camera && !before.camera))) sayLive();
});

pressable(document.body, '#live', { tap() {
  if (!live) return;
  if (live.microphone.length && live.canMute) {
    live.muted = !live.muted;   // the computer says the same in a moment, or that it did not work
    paintLive();
    run('microphone');
  }
  sayLive();
} });
