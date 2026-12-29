// Popups: an AI session that has finished or waits (seen by this page in PhoneBox's own session list) and whatever a tool on the computer pushes
// under "dekko-notify", such as a meeting about to start or what another app says in a notification. Only the page on screen shows one.

const POPUP_TIME = 10000;      // ms a pill stays
const POPUP_CARD_TIME = 30000; // ms it stays once opened
const POPUP_LOOKS = {          // lead glyph and its colour, by kind
  session: ['spark', 'var(--indigo)'],
  meeting: ['calendar', 'var(--red)'],
  note: ['bell', 'var(--blue)'],
  app: ['bell', 'var(--indigo)'],
};
const POPUP_BADGES = { done: ['check', 'var(--green)'], video: ['video', 'var(--green)'], alert: ['alert', 'var(--orange)'] };

const popup = el('div', { id: 'popup', 'data-drag': true });
document.body.append(popup);
const popupQueue = [];
let popupNow = null, popupTimers = [];

/** What the computer says about a meeting comes in English: the program there knows no other language. */
const MEETING_WORDS = [[/^Starts in (\d+) min$/, (n) => say('Starts in {} min', n)], [/^Join (.+)$/, (name) => say('Join {}', name)], [/^(.+) to (.+)$/, (from, to) => say('{} to {}', from, to)],
  [/^Time$/, () => say('Time')], [/^Calendar$/, () => say('Calendar')], [/^Where$/, () => say('Where')]];
function meetingWords(text) {
  const [pattern, words] = MEETING_WORDS.find(([pattern]) => pattern.test(text)) || [];
  return words ? words(...text.match(pattern).slice(1)) : text;
}

const popupLater = (ms, fn) => { popupTimers.push(setTimeout(fn, ms)); };
const popupClear = () => { popupTimers.forEach(clearTimeout); popupTimers = []; };

/** A notification of an app: { app, title, body, open, appId, more: how many of its others this one took the place of }. The computer leaves out
 * what should not be read here. With `open` false the body waits for a tap. `appId` is there when a tap can open the app. */
function appPopup({ app, title, body, open, more = 0 }) {
  const text = [title && title !== app ? app : '', more ? say('{} new', more + 1) : '', open && body].filter(Boolean).join(' · ');
  return { title: title || app, text: text || say('New notification'), body: open ? '' : body };
}

/** What the button in an opened popup says and does: [words, id, number]. */
function popupAction({ join, joinLabel, session, appId, app }) {
  if (join) return [joinLabel ? meetingWords(joinLabel) : say('Join'), 'join', join];
  if (session) return [say('Show its window'), 'session', session];
  return appId ? [say('Open {}', app), 'notice', appId] : null;
}

/** note: { kind, badge, title, text, details: [[name, value]], join: number, joinLabel, session: number, ms }, or a notification of an app */
function showPopup(note) {
  if (!visible) return;
  const earlier = note.kind === 'app' ? popupQueue.findIndex((other) => other.kind === 'app' && other.app === note.app) : -1;
  if (earlier < 0) popupQueue.push(note);
  else popupQueue[earlier] = { ...note, more: (popupQueue[earlier].more || 0) + 1 };      // ten messages are not ten popups
  nextPopup();
}

function nextPopup() {
  if (popupNow || !popupQueue.length) return;
  const next = popupQueue.shift(), note = next.kind === 'app' ? { ...next, ...appPopup(next) } : next;
  const [lead, leadColour] = POPUP_LOOKS[note.kind] || POPUP_LOOKS.note;
  const [badge, badgeColour] = POPUP_BADGES[note.badge] || [];
  const ours = note.kind === 'meeting' ? meetingWords : (text) => text;
  const action = popupAction(note);
  const rows = (Array.isArray(note.details) ? note.details : []).filter((row) => Array.isArray(row) && row[1] != null && row[1] !== '')
    .map(([name, value]) => [ours(name), name === 'Time' ? ours(value) : value]);
  popup.textContent = '';
  popup.append(
    el('div', { class: 'lead', style: { background: leadColour } }, glyph(lead)),
    el('div', { class: 'words' }, el('div', { class: 'title clip' }, note.title || ''), el('div', { class: 'text clip' }, ours(note.text || ''))),
    ...(badge ? [el('div', { class: 'badge', style: { background: badgeColour } }, glyph(badge))] : []),
    el('div', { class: 'more' },
      note.body ? el('div', { class: 'body' }, note.body) : null,
      rows.map(([name, value]) => el('div', { class: 'detail' }, el('span', {}, name), el('span', {}, value))),
      action ? el('div', { class: 'action' }, el('span', { class: 'clip' }, action[0])) : null,
      el('div', { class: 'hint' }, say('Tap to close, swipe to dismiss'))),
  );
  popupNow = note;
  popup.classList.add('show');
  popupLater(360, () => popup.classList.add('open'));
  popupLater(360 + (note.ms || POPUP_TIME), () => closePopup());
}

/** `side` is how far a finger threw it sideways, 0 when it just goes. */
function closePopup(side = 0) {
  popupClear();
  popup.classList.remove('open');
  if (side) {
    popup.style.opacity = 0;
    popup.style.transform = 'translate(calc(-50% + ' + (side > 0 ? 100 : -100) + 'vw), 0)';
  }
  popup.classList.remove('show');
  popupLater(560, () => {
    popup.classList.add('drag');   // back to its start without moving across the screen
    popup.classList.remove('card-view');
    popup.style.transform = popup.style.opacity = '';
    void popup.offsetWidth;
    popup.classList.remove('drag');
    popupNow = null;
    nextPopup();
  });
}

function dropPopups() {
  popupQueue.length = 0;
  if (popupNow) closePopup();
}
onVisible((on) => { if (!on) dropPopups(); });

{ // tap opens the card, a second tap closes it; a swipe sideways or down throws it away
  let start = null, far = 0;
  popup.addEventListener('pointerdown', (event) => {
    if (!popupNow) return;
    start = { x: event.clientX, y: event.clientY, target: event.target };
    far = 0;
    popup.setPointerCapture(event.pointerId);
  });
  popup.addEventListener('pointermove', (event) => {
    if (!start) return;
    const dx = event.clientX - start.x, dy = Math.max(0, event.clientY - start.y);
    far = Math.max(far, Math.abs(dx), dy);
    if (far < 8) return;
    popup.classList.add('drag');
    popup.style.transform = 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px)';
  });
  popup.addEventListener('pointerup', (event) => {
    if (!start) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y, target = start.target;
    start = null;
    popup.classList.remove('drag');
    if (Math.abs(dx) > 60) return closePopup(dx);
    popup.style.transform = '';
    if (dy > 50) return closePopup();
    if (far > MOVE_LIMIT) return;
    if (target.closest('.action')) { run(...popupAction(popupNow).slice(1)); return closePopup(); }
    if (popup.classList.contains('card-view')) return closePopup();
    popupClear();
    popup.classList.add('open', 'card-view');
    popupLater(POPUP_CARD_TIME, () => closePopup());
  });
  popup.addEventListener('pointercancel', () => { start = null; popup.classList.remove('drag'); popup.style.transform = ''; });
}

onPush('notify', (note, fresh) => { if (fresh && note) showPopup(note); });

// ---- AI sessions: one that was working and is now idle has finished, and one may wait for an answer. The page with all of
// them needs no pill to say so.

const sessionsBefore = new Map();

if (CONFIG.sessionPopups && PAGE !== 'agents') panel.on('work', (work) => {
  for (const session of (work && work.sessions) || []) {
    const before = sessionsBefore.get(session.id);
    const from = isWorking(session.status) ? (before && before.from) || session.turnStartedAt || session.since || macNow() : 0;
    sessionsBefore.set(session.id, { status: session.status, from });
    const finished = before && isWorking(before.status) && session.status === 'idle';
    const waits = before && before.status !== 'waiting' && session.status === 'waiting';
    // `since` is when the status changed: an old one means this page only now caught up
    if ((!finished && !waits) || macNow() - (session.since || macNow()) > 20000) continue;
    const took = before.from ? macNow() - before.from : 0, words = waits ? [session.waitingFor || say('Waits for your answer')] : [took > 60000 ? say('Done in {}', shortTime(took)) : say('Done')];
    showPopup({
      kind: 'session', badge: waits ? 'alert' : 'done',
      title: waits ? say('{} needs you', sessionName(session)) : say('{} finished', sessionName(session)),
      text: [...words, branchOf(session, work.sessions), agentName(session.tool)].filter(Boolean).join(' · '),
      details: [[waits ? say('Waits since') : say('Finished'), clockTime(macNow())], ...sessionFacts(session)],
      session: session.pid,
    });
  }
});
