// Controls: volume, sound output, four rings and six buttons.

// ---- volume. A tap mutes.
let isMuted = false;

const volume = volumeSlider($('volume'), {
  travel: () => $('volume').clientHeight * .9,
  paint(level) {
    $('level').style.transform = 'scaleY(' + level / 100 + ')';
    setText($('percent'), isMuted ? say('Muted') : level + '%');
  },
  tap: () => runAfter('volume', 'mute'),
});

function paintMuted(muted) {
  isMuted = muted;
  $('volume').classList.toggle('muted', muted);
  render($('speaker'), muted, () => glyph(muted ? 'muted' : 'speaker'));
}
paintMuted(false);

// ---- rings
const RINGS = {
  battery: [say('Battery'), 'var(--green)'],
  cpu: [say('CPU'), 'var(--blue)'],
  memory: [say('Memory'), 'var(--purple)'],
  storage: [say('Storage'), 'var(--orange)'],
};
const SVG = 'http://www.w3.org/2000/svg';

function makeRing(name, [label, tint]) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 38 38');
  for (let i = 0; i < 2; i++) {
    const circle = document.createElementNS(SVG, 'circle');
    for (const [key, value] of [['cx', 19], ['cy', 19], ['r', 15.9], ['pathLength', 100]]) circle.setAttribute(key, value);
    svg.append(circle);
  }
  return el('div', { class: 'ring', id: 'ring-' + name, style: { '--tint': tint } }, svg, el('b', {}, '–'), el('span', {}, label));
}
for (const name in RINGS) $('rings').append(makeRing(name, RINGS[name]));

function setRing(name, percent, warn) {
  const node = $('ring-' + name);
  node.hidden = percent == null;
  if (!Number.isFinite(percent)) return;
  const value = clamp(Math.round(percent), 0, 100);
  node.style.setProperty('--tint', warn ? 'var(--red)' : RINGS[name][1]);
  setText(node.querySelector('b'), value);
  if (node.dekkoValue === value) return;
  // The load changes every second. A ring that glides each time keeps the phone drawing without a pause.
  node.classList.toggle('glide', Math.abs(value - (node.dekkoValue || 0)) >= 10);
  node.dekkoValue = value;
  node.querySelector('circle:last-child').style.strokeDashoffset = 100 - value;
}

function speed(bytes) {
  if (!(bytes >= 1e6)) return Math.round((bytes || 0) / 1e3) + ' KB/s';
  return (bytes / 1e6).toFixed(bytes >= 1e7 ? 0 : 1) + ' MB/s';
}

// ---- what PhoneBox knows about the computer
panel.on('state', (state) => {
  if (!state) return;
  const { audio, pc } = state;
  if (audio) {
    if (audio.muted !== isMuted) paintMuted(!!audio.muted);
    $('volume').classList.toggle('off', audio.canControl === false);
    volume.set(audio.volume);
    setText($('percent'), isMuted ? say('Muted') : $('percent').textContent.replace(say('Muted'), audio.volume + '%'));
  }
  if (!pc) return;
  if (pc.battery) setRing('battery', pc.battery.percent, pc.battery.percent <= 20 && pc.battery.status === 'battery');
  else $('ring-battery').hidden = true;   // a desktop computer
  setRing('cpu', pc.cpu);
  setText($('ring-cpu').querySelector('span'), say('CPU') + (Number.isFinite(pc.cpuTemp) ? ' ' + temperature(pc.cpuTemp, CONFIG.fahrenheit) : ''));   // not every computer tells
  setRing('memory', pc.ramUsedGb / pc.ramTotalGb * 100);
  const disk = (pc.disks || []).find((item) => item.isSystem) || (pc.disks || [])[0];
  if (disk) setRing('storage', disk.usedGb / disk.totalGb * 100, disk.usedGb / disk.totalGb > .92);
  setText($('down'), speed(pc.netDownBps));
  setText($('up'), speed(pc.netUpBps));
});

// ---- sound outputs: [{ n, name, kind, on }], sent by the Mac whenever one comes, goes or is picked
let outputs = [];

function paintOutputs() {
  render($('outputs'), outputs, () => outputs.map((output) => el('div', { class: 'output' + (output.on ? ' on' : ''), 'data-n': output.n },
    el('div', { class: 'round' }, glyph(GLYPHS[output.kind] ? output.kind : 'monitor')),
    el('div', { class: 'clip' }, output.name),
    el('div', { class: 'tick' }, glyph('check')))));
}
onPush('outputs', (list) => { outputs = list || []; paintOutputs(); });

pressable($('outputs'), '.output:not(.on)', {
  tap(node) {
    const n = Number(node.dataset.n);
    outputs = outputs.map((output) => Object.assign({}, output, { on: output.n === n }));
    paintOutputs();
    run('output', n);
    setTimeout(() => run('refresh'), 2500);   // puts the tick back if the Mac refused
  },
});

// ---- buttons
const note = (id) => $(id).querySelector('p');
const LOCK = say('Lock the {}', CONFIG.computer);
setText(note('lock'), LOCK);
setText(note('screens'), say('{} stays on', CONFIG.computer[0].toUpperCase() + CONFIG.computer.slice(1)));

/** Shows a word under a button for a moment. */
function flash(id, text, usual) {
  setText(note(id), text);
  setTimeout(() => setText(note(id), usual), 1500);
}

let sleepAsked = 0;
function askSleep(asking) {
  clearTimeout(sleepAsked);
  sleepAsked = asking ? setTimeout(askSleep, 3000) : 0;
  $('sleep').classList.toggle('ask', !!asking);
  setText(note('sleep'), asking ? say('Tap again') : say('Tap twice'));
}

const TAPS = {
  dnd: () => run('dnd'),
  screenshot: () => run('screenshot'),
  record: () => run('record'),
  lock: () => run('lock'),
  screens: () => run('screens-off'),
  sleep() {
    if (!sleepAsked) return askSleep(true);
    askSleep(false);
    run('sleep');
  },
};
const HOLDS = {
  screenshot() { flash('screenshot', say('Opening folder'), say('Pick an area')); run('screenshots-folder'); },
  lock() { flash('lock', say('Screen saver'), LOCK); run('screen-saver'); },
};
pressable($('buttons'), '.button', {
  tap: (node) => TAPS[node.id](),
  hold: (node) => (HOLDS[node.id] ? HOLDS[node.id]() : false),
});

for (const id of CONFIG.hiddenControls) $(id).hidden = true;

onPush('dnd', (value) => {
  $('dnd').classList.toggle('on', !!value.on);
  setText(note('dnd'), value.on ? say('On') : say('Off'));
});

// ---- recording: { on, since, microphone } while it runs, { on: false, saved, error } after
let recording = { on: false }, recordNoteUntil = 0;

function paintRecording() {
  const { on, since, microphone, saved, error } = recording;
  $('record').classList.toggle('on', !!on);
  setText($('record').querySelector('h2'), on ? say('Stop') : say('Record'));
  let text = say('Screen and sound');
  if (on) text = minSec(macNow() - since) + (microphone === false ? ' · ' + say('no mic') : '');
  else if (Date.now() < recordNoteUntil) text = error ? say('Not allowed') : saved ? say('Saved') : text;
  setText(note('record'), text);
}
onPush('recording', (value, fresh) => {
  recording = value || { on: false };
  if (fresh && !recording.on) recordNoteUntil = Date.now() + 5000;
  paintRecording();
});
whileVisible(1000, () => { if (recording.on || recordNoteUntil) paintRecording(); });
