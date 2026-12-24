// This page is the computer that the phone controls. Here: the eyes, the colours, and what every tap does to the page.
const $ = (id) => document.getElementById(id);
const eyes = $('eyes'), look = $('look'), phone = $('phone'), frame = $('demo'), note = $('note'), body = document.body;
let mac = null;

// ---- the phone is as large as the width and the first screen allow, with room for the line under it
function fit() {
  const stage = document.querySelector('.stage'), room = stage.clientWidth - 2 * parseFloat(getComputedStyle(stage).paddingLeft);
  look.style.setProperty('--s', Math.min(1.12, room / 804, Math.max(.6, (innerHeight - look.getBoundingClientRect().top - scrollY - 72) / 534)));
}
addEventListener('resize', fit);
document.fonts.ready.then(fit);
fit();

// ---- eyes: all of them, on the phone and on everything the phone opens
let pointer = null, watched = null;
function lookAt(x, y) {
  for (const item of document.querySelectorAll('.eye')) {
    const box = item.getBoundingClientRect();
    if (!box.width) continue;
    const half = item.parentNode === eyes ? .4 : .5, dx = x - (box.left + box.width / 2), dy = y - (box.top + box.height * half), far = Math.hypot(dx, dy) || 1, reach = Math.min(1, far / (box.width * 1.2));
    item.style.setProperty('--x', (dx / far * reach).toFixed(3));
    item.style.setProperty('--y', Math.max(half < .5 ? -.5 : -1, Math.min(half < .5 ? .62 : 1, dy / far * reach)).toFixed(3));
  }
}
let looking = 0;
function point(x, y) {
  pointer = [x, y];
  if (!watched && !looking) looking = requestAnimationFrame(() => { looking = 0; if (!watched) lookAt(...pointer); });
}
addEventListener('pointermove', (event) => point(event.clientX, event.clientY), { passive: true });
addEventListener('pointerdown', (event) => point(event.clientX, event.clientY), { passive: true });
// over the phone the page hears nothing, so they look where the pointer went in, and down
phone.addEventListener('pointerenter', (event) => point(event.clientX, phone.getBoundingClientRect().bottom));

/** All eyes on one thing for a while. */
function watch(node, ms) {
  const mine = watched = {}, until = performance.now() + ms;
  (function follow() {
    if (watched !== mine) return;
    if (performance.now() > until || !node.isConnected) { watched = null; if (pointer) lookAt(...pointer); return; }
    const box = node.getBoundingClientRect();
    lookAt(box.left + box.width / 2, box.top + box.height / 2);
    requestAnimationFrame(follow);
  })();
}

const shut = (ms) => { eyes.classList.add('blink'); setTimeout(() => eyes.classList.remove('blink'), ms); };
const smile = () => { eyes.classList.add('happy'); setTimeout(() => eyes.classList.remove('happy'), 1100); };
(function blink() {
  if (calm) return;
  setTimeout(() => {
    shut(150);
    const others = document.querySelectorAll('.eye:not(#eyes .eye)');      // the other pairs, one at a time
    const one = others[Math.floor(Math.random() * others.length)]?.parentNode;
    one?.classList.add('blink');
    setTimeout(() => one?.classList.remove('blink'), 170);
    blink();
  }, 2800 + Math.random() * 4200);
})();

// ---- one colour for the page: the theme's, else the song's, else the sky, and all of them darker at dusk
const SKY = getComputedStyle(document.documentElement).getPropertyValue('--sky').trim(), SONGS = ['#ff9a62', '#35c2a6', '#9a82ff'];
let theme = null, dusk = false;
const parts = (colour) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
function paint() {
  let colour = parts(theme ? theme.accent : mac?.playing ? SONGS[mac.song] : SKY);
  if (dusk) colour = colour.map((part, i) => Math.round(part * .34 + [12, 18, 58][i] * .66));
  const bright = (colour[0] * 299 + colour[1] * 587 + colour[2] * 114) / 1000 > 120, hex = '#' + colour.map((part) => part.toString(16).padStart(2, '0')).join('');
  document.documentElement.style.setProperty('--sky', hex);
  document.documentElement.style.setProperty('--ink', bright ? '#04121c' : '#ffffff');
  document.querySelector('meta[name="theme-color"]').content = hex;
}

// ---- the line under the phone says what just happened
const USUAL = note.textContent;
let sayAgain = 0;
function say(text, ms = 7000) {
  clearTimeout(sayAgain);
  note.textContent = text;
  if (ms) sayAgain = setTimeout(() => { note.textContent = USUAL; }, ms);
}

// ---- the music makes the page move
let frameAsked = 0, lastBeat = -1;
function dance() {
  frameAsked = 0;
  const beat = calm ? null : sound.beat(), loud = mac.muted ? 0 : mac.volume / 100;
  [...eyes.children].forEach((item, i) => {
    const lift = beat ? Math.abs(Math.sin(Math.PI * beat.part)) : 1, side = beat ? ((beat.count + i) % 2 ? 1 : -1) : 0;
    item.style.translate = beat ? `${(side * 2 * loud).toFixed(1)}px ${((1 - lift) * 20 * Math.sqrt(loud)).toFixed(1)}px` : '';
  });
  if (beat && beat.count !== lastBeat) {
    lastBeat = beat.count;
    if (loud > .02) {
      const ring = $('rings').appendChild(el('i'));
      ring.animate([{ transform: 'scale(.8)', opacity: .25 + .5 * loud }, { transform: 'scale(2.4)', opacity: 0 }], { duration: 3000, easing: 'cubic-bezier(.3, .4, .6, 1)' }).onfinish = () => ring.remove();
    }
  }
  const drawing = desk.chart(sound.spectrum(36));
  if (!calm && (beat || drawing || mac.playing)) keepMoving();      // playing without a beat: the song is still on its way
}
function keepMoving() { if (!frameAsked) frameAsked = requestAnimationFrame(dance); }

// ---- night: locked, asleep, or with its screens off
let night = null;
function goDark(kind) {
  if (night === kind) return;
  night = kind;
  body.classList.toggle('night', !!kind);
  body.dataset.night = kind || '';
  eyes.classList.toggle('asleep', !!kind);
  $('night').hidden = !kind;
  if (kind) {
    say({ locked: 'Locked. Tap anywhere to unlock.', asleep: 'Asleep. Tap anywhere to wake it.', off: 'The screens are off. Tap anywhere to turn them on.' }[kind], 0);
    const box = look.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) look.scrollIntoView({ block: 'center' });
  } else say(USUAL, 0);
}
function wakeUp() {
  if (mac.locked) mac.lock(false);
  goDark(null);
}
$('night').addEventListener('click', wakeUp);
addEventListener('keydown', (event) => { if (night && !['Tab', 'Shift', 'Meta', 'Alt', 'Control'].includes(event.key)) { event.preventDefault(); wakeUp(); } });

// ---- the screen saver: eyes in the dark
function startSaver() {
  const saver = el('div', { id: 'saver' }), wide = innerWidth, high = innerHeight, count = Math.min(26, Math.round(wide * high / 42000)), taken = [];
  for (let i = 0, tries = 0; i < count && tries < 600; tries++) {
    const size = 34 + Math.random() ** 2 * 96, x = Math.random() * (wide - size * 2.2), y = Math.random() * (high - size - 90);
    if (taken.some((other) => x < other.x + other.size * 2.3 && other.x < x + size * 2.3 && y < other.y + other.size * 1.2 && other.y < y + size * 1.2)) continue;
    taken.push({ x, y, size });
    const pair = el('span', {}, eye(size + 'px'), eye(size + 'px'));
    pair.style.left = x + 'px'; pair.style.top = y + 'px'; pair.style.animationDelay = (i * .12) + 's';
    saver.append(pair);
    i++;
  }
  saver.append(el('p', { textContent: 'Tap to go back.' }));
  const stop = () => { saver.remove(); removeEventListener('keydown', stop); };
  saver.addEventListener('click', stop);
  setTimeout(() => addEventListener('keydown', stop));
  body.append(saver);
  if (pointer) lookAt(...pointer);
}

// ---- a rocket, for as long as the command runs
let rocket = null;
function launch() {
  rocket?.remove();
  const box = phone.getBoundingClientRect(), base = $('desk').getBoundingClientRect(), wide = Math.max(44, box.width * .1), high = wide * 5 / 3;
  const node = rocket = el('div', { className: 'rocket' });
  node.innerHTML = '<svg viewBox="0 0 120 200" aria-hidden="true"><path class="flame" d="M40 146Q60 226 80 146Z" fill="#ffc21a"/><path d="M30 96C6 112 2 140 6 168L36 142ZM90 96c24 16 28 44 24 72L84 142Z" fill="#ff4d3d"/><path d="M60 4C94 38 100 92 88 148H32C20 92 26 38 60 4Z" fill="#fff"/><path d="M60 4c12 12 21 27 26 42H34C39 31 48 16 60 4Z" fill="#ff4d3d"/></svg>';
  node.append(eye(wide * .4 + 'px'));
  node.style.cssText = `width:${wide}px;left:${box.right - base.left - box.width * .14}px;top:${box.top - base.top - high * .96}px`;
  $('desk').append(node);
  watch(node, 2700);
  const quiet = sound.puff(2.6, 300, 2600, .5), up = -(box.top + high * 2);
  if (!calm) {
    for (let i = 0; i < 14; i++) setTimeout(() => {
      if (!node.isConnected || node.dropped) return;
      const puff = $('desk').appendChild(el('i', { className: 'puff' })), size = wide * (.4 + Math.random() * .7);
      puff.style.cssText = `width:${size}px;height:${size}px;left:${box.right - base.left - box.width * .14 + wide / 2 - size / 2}px;top:${box.top - base.top - size * .7}px`;
      puff.animate([{ transform: 'scale(.3)', opacity: .95 }, { transform: `translate(${(Math.random() - .5) * wide * 4}px, ${-Math.random() * wide * .5}px) scale(1.5)`, opacity: 0 }], { duration: 1100, easing: 'ease-out' }).onfinish = () => puff.remove();
    }, i * 75);
    node.flight = node.animate([{ transform: 'none' }, { transform: 'translate(-2px, -2px)', offset: .06 }, { transform: 'translate(2px, -5px)', offset: .12 }, { transform: 'translate(-2px, -9px)', offset: .18 }, { transform: 'translate(2px, -16px)', offset: .25 }, { transform: `translate(${wide * .7}px, ${up * .3}px) rotate(5deg)`, offset: .6 }, { transform: `translate(${wide * 2.6}px, ${up}px) rotate(15deg)` }], { duration: 2600, easing: 'ease-in', fill: 'forwards' });
  }
  setTimeout(() => { if (!node.dropped) node.remove(); }, 2700);
  node.drop = async () => {      // a hold on the tile ends the command
    node.dropped = true;
    quiet();
    node.flight?.pause();
    if (!calm) await node.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `40px ${innerHeight}px`, rotate: '200deg' }], { duration: 900, easing: 'ease-in' }).finished;
    node.remove();
  };
}

// ---- a picture of the page: its colour, its eyes and the time, to keep
async function photograph() {
  body.append(Object.assign(el('div', { className: 'flash' }), { onanimationend() { this.remove(); } }));
  sound.puff(.09, 7000, 900, .7);
  shut(260);
  const paper = el('canvas', { width: 2560, height: 1440 }), pen = paper.getContext('2d'), styles = getComputedStyle(document.documentElement), ink = styles.getPropertyValue('--ink').trim();
  const round = (x, y, w, h, r, colour) => { pen.fillStyle = colour; pen.beginPath(); pen.roundRect(x, y, w, h, r); pen.fill(); };
  const circle = (x, y, r, colour) => { pen.fillStyle = colour; pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill(); };
  pen.fillStyle = styles.getPropertyValue('--sky').trim();
  pen.fillRect(0, 0, 2560, 1440);
  const all = [...eyes.children], size = Math.min(210, 660 / all.length), left = 1280 - (all.length - 1) * size;
  all.forEach((item, i) => {
    const x = left + i * size * 2, y = 690 - size * .3, way = (name) => Number(item.style.getPropertyValue(name)) || 0, white = pen.createRadialGradient(x - size * .24, y - size * .4, 0, x, y, size);
    white.addColorStop(.3, '#ffffff'); white.addColorStop(1, '#d3dae1');
    circle(x, y, size, white);
    const px = x + way('--x') * size * .5, py = y - size * .2 + way('--y') * size * .5;
    circle(px, py, size * .34, '#060708');
    circle(px, py - size * .16, size * .09, '#ffffff');
  });
  round(560, 690, 1440, 690, 84, '#55575c');
  round(566, 696, 1428, 678, 78, '#050506');
  pen.fillStyle = '#ffffff'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  pen.font = '700 330px Anek, sans-serif';
  pen.fillText(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), 1280, 1064);
  pen.fillStyle = ink; pen.font = '800 54px Anek, sans-serif'; pen.textAlign = 'left';
  pen.fillText('Dekko', 90, 100);
  const blob = await new Promise((done) => paper.toBlob(done, 'image/png')), address = URL.createObjectURL(blob);
  document.querySelector('.shot')?.remove();
  const shot = el('a', { className: 'shot', href: address, download: 'dekko.png', 'aria-label': 'Save this picture' }, el('img', { src: address, alt: '' }));
  body.append(shot);
  setTimeout(() => { if (shot.matches(':hover, :focus')) { shot.onmouseleave = () => shot.remove(); return; } shot.remove(); setTimeout(() => URL.revokeObjectURL(address), 60000); }, 9000);
}

// ---- a recording of the pointer, played back by its ghost
let recording = null;
function record(on) {
  if (on) {
    const path = [], began = performance.now(), sign = el('div', { className: 'rec', role: 'status' }, 'Recording ', el('b', { textContent: '0:00' }));
    const keep = (event) => path.push([performance.now() - began, event.clientX, event.clientY]);
    addEventListener('pointermove', keep, { passive: true });
    const clock = setInterval(() => { const seconds = Math.floor((performance.now() - began) / 1000); sign.lastChild.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }, 500);
    body.append(sign);
    recording = () => { removeEventListener('pointermove', keep); clearInterval(clock); sign.remove(); return path; };
    return;
  }
  const path = recording ? recording() : [];
  recording = null;
  if (path.length < 12) return say('Nothing moved. Record again, move the pointer over the page, and stop.');
  say('There goes your pointer, as recorded.');
  const ghost = el('div', { className: 'ghost' }), length = path[path.length - 1][0] - path[0][0], speed = Math.max(1, length / 8000), began = performance.now();
  ghost.innerHTML = '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M2 2v24l6-5 4 9 4-2-4-9h8Z" fill="#fff" stroke="#04121c" stroke-width="2" stroke-linejoin="round"/></svg>';
  body.append(ghost);
  watch(ghost, length / speed + 200);
  let i = 0;
  (function play() {
    const now = (performance.now() - began) * speed + path[0][0];
    while (i < path.length - 1 && path[i + 1][0] <= now) i++;
    ghost.style.transform = `translate(${path[i][1]}px, ${path[i][2]}px)`;
    if (i < path.length - 1) requestAnimationFrame(play); else setTimeout(() => ghost.remove(), 500);
  })();
}

// ---- what the phone runs, the page does
function followed(id, value) {
  if (id.startsWith('open-')) {
    const name = id.slice(5), label = desk.labels[name];
    if (name === 'publish') { launch(); say('That tile runs a command: make publish. A tick says that it went well.'); return; }
    if (!label) return;
    if (desk.toggle(name)) say(name === 'photos' ? 'Six photos, and all of them look at you. Hold the tile to quit Photos.' : name === 'sketches' ? 'Draw on the page. A second tap on Sketches puts the pen away.' : `${label} is on the page. Tap its tile again to put it back, hold it to quit.`);
    else say(`Back in the phone. The dot says that ${label} still runs.`);
    keepMoving();
    return;
  }
  if (id.startsWith('close-')) {
    if (id === 'close-publish') { rocket?.drop?.(); say('A hold ends a command that still runs.'); return; }
    if (desk.labels[id.slice(6)]) { desk.quit(id.slice(6)); say(`${desk.labels[id.slice(6)]} has quit, and its dot is gone.`); }
    return;
  }
  switch (id) {
    case 'play': case 'next': case 'previous': case 'seek': case 'song':
      sound.follow(mac); paint(); keepMoving(); desk.refresh();
      body.classList.toggle('playing', mac.playing);
      if (id === 'play') say(mac.playing ? 'That is real sound. The volume on the phone is the volume of this page.' : 'Paused.');
      break;
    case 'volume': case 'mute':
      sound.follow(mac);
      if (!mac.muted) sound.tick();
      eyes.style.setProperty('--loud', mac.muted ? .72 : .8 + mac.volume / 100 * .6);
      say(mac.muted ? 'Muted.' : `Volume ${Math.round(mac.volume)}%`, 2500);
      break;
    case 'output': sound.follow(mac); say(['', 'Laptop speakers: no bass at all.', 'Headphones: there is the bass.', 'The monitor sounds like a monitor.'][value] || USUAL); break;
    case 'dnd': dusk = mac.data.push['dekko-dnd'].data.on; body.classList.toggle('dusk', dusk); paint(); say(dusk ? 'Do Not Disturb: evening on the page.' : 'Good morning.'); break;
    case 'screenshot': photograph(); say('Taken. The small picture is yours: tap it to keep it.'); break;
    case 'screenshots-folder': if (!desk.isShown('photos')) followed('open-photos'); break;
    case 'record': record(mac.data.push['dekko-recording'].data.on); if (mac.data.push['dekko-recording'].data.on) say('Recording. Move the pointer over the page, then stop it on the phone.', 0); break;
    case 'screens-off': goDark('off'); break;
    case 'sleep': if (mac.playing) mac.run('play'); mac.lock(true); goDark('asleep'); break;
    case 'screen-saver': startSaver(); break;
    case 'join': if (!desk.isShown('team-chat')) mac.run('open-team-chat'); break;
    case 'task-done': smile(); setTimeout(() => desk.refresh(), 700); break;
  }
}

// ---- buttons for those who do not want to look for things on the phone
function button(parent, label, action) { return parent.appendChild(el('button', { textContent: label, onclick: action })); }
const showPhone = () => look.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });      // the buttons are below it

function start() {
  const { mac: computer, themes } = frame.contentWindow.demo;
  mac = computer;
  const act = mac.run.bind(mac), change = mac.change.bind(mac), go = (page) => { if (night) wakeUp(); mac.go(page); showPhone(); };
  if (mac.playing) act('play');      // nothing plays before somebody asks for it, and nothing is open
  mac.position = 0;
  mac.running.clear();
  mac.push('running', []);
  mac.tick();
  mac.run = (id, value) => { act(id, value); followed(id, value); songButton.textContent = mac.playing ? 'Pause the song' : 'Play a song'; };
  mac.change = (step) => { change(step); if (mac.playing) setTimeout(() => followed('song')); };      // the next song by itself, too
  mac.onLock = (on) => { goDark(on ? 'locked' : null); lockButton.textContent = on ? 'Unlock this page' : 'Lock this page'; };
  desk.start(mac);
  desk.onQuit = (name) => { if (mac.running.delete(name)) mac.push('running', [...mac.running]); };
  desk.onLook = (node) => watch(node, 900);
  desk.onTheme = ({ background, accent }) => {
    const light = parts(background).reduce((sum, part) => sum + part) > 380;
    theme = { background, accent, foreground: light ? '#1b1b22' : '#f2f2f6' };
    mac.push('theme', theme);
    paint();
    for (const dot of $('dots').children) dot.setAttribute('aria-pressed', 'false');
  };
  const onPhone = (id) => () => { go('shortcuts'); mac.run(id); };

  const songButton = button($('try'), 'Play a song', () => { go('music'); mac.run('play'); });
  button($('try'), 'Open Photos', onPhone('open-photos'));
  button($('try'), 'Publish something', onPhone('open-publish'));
  button($('try'), 'Announce a meeting', () => { if (night) wakeUp(); showPhone(); mac.announceMeeting(); watch(phone, 1500); });
  button($('try'), 'Finish an AI session', () => { if (night) wakeUp(); showPhone(); mac.finishSession(); watch(phone, 1500); smile(); });
  const lockButton = button($('try'), 'Lock this page', () => mac.lock(!mac.locked));
  button($('try'), 'Open the controls', () => go('controls'));

  sound.onBlocked = (blocked) => { $('listen').hidden = !blocked || !mac.playing; };
  $('listen').onclick = () => { sound.resume(); $('listen').hidden = true; };
  addEventListener('pointerdown', () => sound.resume());
  (window.requestIdleCallback || setTimeout)(() => sound.prepare());

  for (const [id, choice] of [['dekko', null], ...Object.entries(themes)]) {
    const dot = button($('dots'), '', () => {
      theme = choice;
      mac.push('theme', theme || false);
      paint();
      for (const other of $('dots').children) other.setAttribute('aria-pressed', String(other === dot));
    });
    dot.title = choice ? choice.name : 'Dekko';
    dot.setAttribute('aria-label', dot.title);
    dot.setAttribute('aria-pressed', String(!choice));
    dot.style.background = choice ? `linear-gradient(135deg, ${choice.background} 50%, ${choice.accent} 50%)` : `linear-gradient(135deg, #000 50%, ${SKY} 50%)`;
  }
  keepMoving();
}
if (frame.contentWindow.demo) start(); else frame.addEventListener('load', start);

// ---- on the spare phone itself: the demo alone, on the whole screen
if (matchMedia('(pointer: coarse)').matches) {
  $('fill').hidden = false;
  $('fill').addEventListener('click', async () => {
    try {
      await frame.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch { if (!document.fullscreenElement) location.href = 'demo.html?bare'; }
  });
}

$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('line').textContent);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy'; }, 1600);
});
