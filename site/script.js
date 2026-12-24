// The page around the demo: eyes that follow, buttons that make things happen, and colours.
const $ = (id) => document.getElementById(id);
const eyes = $('eyes'), look = $('look'), phone = $('phone'), frame = $('demo');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- the phone is as large as the width and the first screen allow, with room for the line under it
function fit() {
  const stage = document.querySelector('.stage'), room = stage.clientWidth - 2 * parseFloat(getComputedStyle(stage).paddingLeft);
  look.style.setProperty('--s', Math.min(1.12, room / 804, Math.max(.6, (innerHeight - look.offsetTop - 72) / 534)));
}
addEventListener('resize', fit);
fit();

// ---- eyes
function lookAt(x, y) {
  for (const eye of eyes.children) {
    const box = eye.getBoundingClientRect(), dx = x - (box.left + box.width / 2), dy = y - (box.top + box.height * .4), far = Math.hypot(dx, dy) || 1;
    const reach = Math.min(1, far / 260);
    eye.style.setProperty('--x', (dx / far * reach).toFixed(3));
    eye.style.setProperty('--y', Math.max(-.5, Math.min(.62, dy / far * reach)).toFixed(3));
  }
}
addEventListener('pointermove', (event) => lookAt(event.clientX, event.clientY), { passive: true });
// over the phone the page hears nothing, so they look where the pointer went in, and down
phone.addEventListener('pointerenter', (event) => lookAt(event.clientX, phone.getBoundingClientRect().bottom));

(function blink() {
  if (calm) return;
  setTimeout(() => {
    eyes.classList.add('blink');
    setTimeout(() => eyes.classList.remove('blink'), 150);
    blink();
  }, 3500 + Math.random() * 5000);
})();

// ---- things that happen on the invented computer
const sky = getComputedStyle(document.documentElement).getPropertyValue('--sky').trim();
function wear(theme) {
  const colour = theme ? theme.accent : sky, part = (at) => parseInt(colour.slice(at, at + 2), 16);
  const bright = (part(1) * 299 + part(3) * 587 + part(5) * 114) / 1000 > 120;
  document.documentElement.style.setProperty('--sky', colour);
  document.documentElement.style.setProperty('--ink', bright ? '#04121c' : '#ffffff');
  document.querySelector('meta[name="theme-color"]').content = colour;
}

function button(parent, label, action) {
  const node = document.createElement('button');
  node.textContent = label;
  node.addEventListener('click', action);
  parent.append(node);
  return node;
}

function start() {
  const { mac, themes } = frame.contentWindow.demo;
  const go = (page) => () => { if (mac.locked) mac.lock(false); mac.go(page); };
  button($('try'), 'Play some music', go('music'));
  button($('try'), 'Finish an AI session', () => mac.finishSession());
  button($('try'), 'Announce a meeting', () => mac.announceMeeting());
  const lockButton = button($('try'), 'Lock the computer', () => mac.lock(!mac.locked));
  mac.onLock = (on) => {      // also when it was the phone that locked it
    eyes.classList.toggle('asleep', on);
    lockButton.textContent = on ? 'Unlock the computer' : 'Lock the computer';
  };
  button($('try'), 'Open the controls', go('controls'));

  for (const [id, theme] of [['dekko', null], ...Object.entries(themes)]) {
    const dot = button($('dots'), '', () => {
      mac.push('theme', theme || false);
      wear(theme);
      for (const other of $('dots').children) other.setAttribute('aria-pressed', String(other === dot));
    });
    dot.title = theme ? theme.name : 'Dekko';
    dot.setAttribute('aria-label', dot.title);
    dot.setAttribute('aria-pressed', String(!theme));
    dot.style.background = theme ? `linear-gradient(135deg, ${theme.background} 50%, ${theme.accent} 50%)` : `linear-gradient(135deg, #000 50%, ${sky} 50%)`;
  }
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
