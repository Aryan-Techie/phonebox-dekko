// Runs in every demo page before the page's own script. It never exists on a real phone.
// 1. No request leaves the demo: lyrics come from here, anything else fails.
// 2. A mouse counts as a finger, so the swipes work on a computer too.
// 3. The phone it shows has a notch only if the demo says so, whatever the visitor's own has: Safari tells every frame.
(() => {
  const known = __LINES__;      // by title, for songs tools/pictures.py adds
  const own = [
    'Lights along the water', 'counting down to one', 'every boat is dreaming', 'till the day is done',
    'I left the window open', 'just enough to hear', 'the slow tide coming in', 'and my own heart come clear',
    'So let the hours wander', 'let the kettle sing', 'nothing here is asking', 'us for anything',
    'Slow tide, carry me over', 'slow tide, bring me home', 'the moon can keep the time tonight', 'I am not alone',
    'Paper maps and postcards', 'folded in my coat', 'every road I took from you', 'turned into a boat',
    'So let the hours wander', 'let the morning wait', 'the harbour keeps a light for us', 'and we are never late',
    'Slow tide, carry me over', 'slow tide, bring me home', 'the moon can keep the time tonight', 'I am not alone',
  ];
  const stamp = (seconds) => '[' + String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + (seconds % 60).toFixed(2).padStart(5, '0') + ']';
  window.fetch = async (address) => {
    if (!String(address).startsWith('https://lrclib.net/api/get?')) throw new Error('The demo makes no requests');
    const lines = known[new URL(address).searchParams.get('track_name')] || own;
    const synced = lines.map((line, i) => stamp(9 + i * 6.4) + ' ' + line).join('\n');
    return { ok: true, json: async () => ({ syncedLyrics: synced, plainLyrics: lines.join('\n') }) };
  };

  // a plain event with the same parts: Safari and Firefox on a computer let nobody make a TouchEvent
  let target = null;
  const send = (type, event) => {
    const touch = { identifier: 1, target, clientX: event.clientX, clientY: event.clientY, screenX: event.screenX, screenY: event.screenY };
    const down = type === 'touchend' ? [] : [touch];
    target.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: down, targetTouches: down, changedTouches: [touch] }));
  };
  addEventListener('pointerdown', (event) => { if (event.pointerType === 'mouse' && event.button === 0) { target = event.target; send('touchstart', event); } }, true);
  addEventListener('pointermove', (event) => { if (target && event.pointerType === 'mouse') send('touchmove', event); }, true);
  addEventListener('pointerup', (event) => { if (target && event.pointerType === 'mouse') { send('touchend', event); target = null; } }, true);
  addEventListener('pointercancel', (event) => { if (target && event.pointerType === 'mouse') { send('touchcancel', event); target = null; } }, true);

  // 4. A page around the demo may lay its own glass over the phone and pass the finger on (point() in panel.js): then that page still scrolls
  // under a finger and a wheel, and it can press a key by itself.
  const { setPointerCapture } = Element.prototype, { vibrate } = navigator;      // a finger that is only told of: nothing holds it, and it may not shake the phone
  Element.prototype.setPointerCapture = function (id) { try { setPointerCapture.call(this, id); } catch { /* as said */ } };
  if (vibrate) navigator.vibrate = (ms) => navigator.userActivation?.hasBeenActive === true && vibrate.call(navigator, ms);
  let pressed = null;
  addEventListener('message', ({ data, source }) => {
    if (data?.demo !== 'point' || source !== parent) return;
    const { type, x, y } = data;
    if (type === 'pointerdown') pressed = document.elementFromPoint(x, y);
    if (!pressed) return;
    if (pressed.tagName === 'IFRAME') pressed.contentWindow.postMessage(data, '*');      // Controls or Standby, in this page
    else pressed.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, screenX: x, screenY: y }));
    if (type === 'pointerup' || type === 'pointercancel') pressed = null;
  });
  addEventListener('dragstart', (event) => event.preventDefault());

  let edges = [0, 0, 0, 0];
  const keep = () => ['top', 'right', 'bottom', 'left'].forEach((side, i) => document.documentElement.style.setProperty('--' + side, Number(edges[i]) + 'px'));
  addEventListener('message', ({ data, source }) => {
    if (data?.demo === 'edges' && source === parent) { edges = data.sizes; keep(); for (const layer of document.querySelectorAll('iframe')) layer.contentWindow.postMessage(data, '*'); }
    if (data?.demo === 'which edges') source.postMessage({ demo: 'edges', sizes: edges }, '*');      // Controls or Standby, in this page
  });
  keep();
  parent.postMessage({ demo: 'which edges' }, '*');
})();
