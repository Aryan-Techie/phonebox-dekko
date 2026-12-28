// Agents: which AI session works, which one waits for you, and what is left of your limits. PhoneBox reads both on the
// computer and hands them to every page; nothing here asks anybody else. A tap sends a session's number back, and the
// computer shows the window it runs in.

const NEWS = 15 * 60e3;      // ms a finished session stays among the others, before it rests
const STALE = 30 * 60e3;     // ms after which limits say how old they are
const AROUND = 2 * Math.PI * 42;      // the length of a ring

const hidden = (CONFIG.hide || []).map((name) => name.toLowerCase());
const isHidden = (...names) => names.some((name) => name && hidden.includes(String(name).toLowerCase()));
const sessionsCard = $('sessions'), list = sessionsCard.querySelector('.list'), limitsBox = $('limits');
let sessions = null, accounts = null;
let listed = [];      // the sessions on the page: all but those that have left

// ---- times

/** "3d 4h", "2h 36m", "12m" */
function longTime(ms) {
  const hours = Math.floor(Math.round(ms / 60e3) / 60);      // to the minute, as shortTime does: never "24h"
  return hours < 24 ? shortTime(ms) : Math.floor(hours / 24) + 'd' + (hours % 24 ? ' ' + (hours % 24) + 'h' : '');
}

/** For how long something has been so. */
const sinceText = (ms) => (ms < 60e3 ? say('now') : longTime(ms));

/** When something is: the time alone when it is less than half a day away, the day as well after that. */
function whenText(time) {
  const now = macNow(), day = Math.abs(time - now) > DAY / 2 && daysBetween(now, time) ? new Date(time).toLocaleDateString(LOCALE, { weekday: 'short' }) + ' ' : '';
  return day + clockTime(time);
}

// ---- sessions

const ORDER = ['waits', 'failed', 'works', 'done', 'rests'];
const HEADLINES = {      // title, drawing
  waits: [say('Needs you'), 'bell'], failed: [say('Stopped'), 'alert'], works: [say('Working'), 'bolt'], done: [say('All done'), 'done'], rests: [say('Quiet'), 'moon'],
};

function stateOf(session) {
  if (session.status === 'waiting') return 'waits';
  // its turn is over and a command it started still runs. After an hour that is a server, and no news
  if (session.status === 'shell' && macNow() - session.since > HOUR) return 'rests';
  if (isWorking(session.status)) return 'works';
  if (session.status === 'failed' || session.status === 'aborted') return macNow() - session.since < NEWS ? 'failed' : 'rests';
  // one that was only opened has finished nothing yet
  const answered = !session.startedAt || session.since - session.startedAt > 5000;
  return answered && macNow() - session.since < NEWS ? 'done' : 'rests';
}

/** What has ended leaves after `agents.clear` minutes, if that is set. A question, work and a fresh error never do. */
const hasLeft = ({ session, state }) => CONFIG.clear && (state === 'done' || state === 'rests') && macNow() - session.since > CONFIG.clear * 60e3;

const sinceOf = (session, state) => (state === 'works' && session.turnStartedAt) || session.since;

/** What it does right now, in a few words: [the state, more]. */
function doing(session, state) {
  const step = session.lastTool || session.activity;
  if (state === 'waits') return [say('Needs you'), session.waitingFor];
  if (state === 'works') return session.status === 'shell' ? [say('Runs a command'), step] : [step || say('Working')];
  if (state === 'failed') return [say('Stopped with an error')];
  return [state === 'done' ? say('Finished') : session.status === 'shell' ? say('Its command still runs') : say('Resting')];
}

const TURN = '<svg class="turn" viewBox="0 0 100 100"><circle class="whole" cx="50" cy="50" r="46"/><circle class="part" cx="50" cy="50" r="46"/></svg>';
const BADGES = { waits: 'alert', failed: 'cross', done: 'check' };

/** What a session thinks with and how full its memory is, where there is room for that. */
const moreOf = (session) => [session.model, session.contextPercent ? say('{}% of its context used', Math.round(session.contextPercent)) : ''].filter(Boolean).join(', ');

/** Its project, unless that is its name already, and the branch: what tells two sessions in two checkouts apart. */
const whereOf = (session) => [projectOf(session) !== sessionName(session) && projectOf(session), branchOf(session, listed)];
const branchNode = (branch) => (branch ? el('i', { class: 'clip branch' }, glyph('branch'), branch) : null);

function sessionNode({ session, state, last }, few) {
  const [project, branch] = whereOf(session);
  const [now, more] = doing(session, state), [, colour, mark] = agentLook(session.tool), holder = document.createElement('template');
  holder.innerHTML = TURN;
  return el('div', { class: 'agent ' + state + (last ? ' last' : ''), 'data-id': session.id, style: { '--tint': colour } },
    el('div', { class: 'mark' }, holder.content.firstChild, glyph(mark), BADGES[state] ? el('div', { class: 'badge' }, glyph(BADGES[state])) : null),
    el('div', { class: 'words' }, el('h2', {}, el('span', { class: 'clip' }, sessionName(session)), project ? null : branchNode(branch)),
      el('p', { class: 'clip' }, el('b', {}, now), more ? el('span', {}, more) : null),
      project ? el('p', { class: 'where' }, el('i', { class: 'clip' }, project), branchNode(branch)) : null,
      few && moreOf(session) ? el('p', { class: 'clip more' }, moreOf(session)) : null),
    el('time', {}));
}

/** A session that now belongs elsewhere in the list goes there, and one that is new comes in. */
function glide(before) {
  if (!visible || !before.size) return;
  for (const node of list.querySelectorAll('.agent')) {
    const from = before.get(node.dataset.id), way = from - node.offsetTop;
    if (way === 0) continue;
    node.animate(from === undefined ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }
}

function drawSessions(rows) {
  const early = (row) => sinceOf(row.session, row.state) || 0;
  // who waits longest is first, but a question from this morning comes before one from yesterday; what works keeps its place; what ended last is first
  const old = (row) => row.state === 'waits' && macNow() - early(row) > 8 * HOUR;
  rows.sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || old(a) - old(b) || (['done', 'rests'].includes(a.state) ? early(b) - early(a) : early(a) - early(b)));
  rows.forEach((row, i) => { row.last = !rows[i + 1] || (rows[i + 1].state === 'rests') !== (row.state === 'rests'); });

  const many = (state) => rows.filter((row) => row.state === state).length;
  const first = rows.length ? rows[0].state : 'rests', [title, drawing] = HEADLINES[first];
  const head = sessionsCard.querySelector('header'), words = [[many('waits'), say('{} waiting')], [many('works'), say('{} working')], [many('done'), many('done') === 1 ? say('1 done') : say('{} done')], [many('rests'), say('{} resting')]];
  head.className = first;
  render(head.querySelector('.lead'), drawing, () => glyph(drawing));
  setText(head.querySelector('h1'), title);
  setText(head.querySelector('p'), words.filter(([n]) => n).map(([n, word]) => word.replace('{}', n)).join(', '));
  setText(head.querySelector('.count'), first === 'rests' ? '' : many(first));

  const few = rows.length <= 3, before = new Map([...list.querySelectorAll('.agent')].map((node) => [node.dataset.id, node.offsetTop]));
  list.classList.toggle('few', few);
  render(list, rows.map(({ session, state, last }) => [session.id, state, last, sessionName(session), whereOf(session), session.tool, doing(session, state), few && moreOf(session)]), () => {
    const nodes = rows.map((row) => sessionNode(row, few)), resting = rows.findIndex((row) => row.state === 'rests');
    if (resting > 0) nodes.splice(resting, 0, el('div', { class: 'group' }, say('Resting')));
    return nodes;
  });
  glide(before);
  // the times alone change every minute: writing them in keeps the rings turning
  const times = list.querySelectorAll('time');
  rows.forEach((row, i) => setText(times[i], sinceText(macNow() - early(row))));
}

// ---- limits

/** How fast a window fills, next to the time it has: where the time is, and what that means. The same sum as in PhoneBox. */
function pace(limit) {
  if (!limit.resetsAt || !limit.windowSec) return null;
  const whole = limit.windowSec * 1000, left = limit.resetsAt - macNow(), passed = clamp(1 - left / whole, 0, 1), used = limit.percent;
  if (used >= 100) return { passed, look: 'over', text: say('Used up') };
  if (passed < .04 || used < 1) return { passed, look: 'calm', text: say('Plenty left') };
  const untilFull = (100 - used) / (used / (passed * whole));
  if (untilFull < left) return { passed, look: 'over', text: say('Full in {}', longTime(untilFull)) };
  if (used - passed * 100 > 10) return { passed, look: 'fast', text: say('Ahead of pace') };
  return used - passed * 100 < -10 ? { passed, look: 'calm', text: say('Plenty left') } : { passed, look: '', text: say('On pace') };
}

const windowNamed = (label, hours, week, month) => String(label || '').replace(/^5-hour( session)?/, hours).replace(/^Weekly/, week).replace(/^Monthly/, month);
const windowName = (label) => windowNamed(label, say('5 hours'), say('Week'), say('Month'));

function ring(limit, now) {
  const used = clamp(limit.percent, 0, 100), left = CONFIG.count === 'left', part = left ? 100 - used : used;
  const colour = used >= 95 || limit.severity === 'critical' ? 'var(--red)' : used >= 80 || limit.severity === 'warning' ? 'var(--orange)' : null;
  const circle = (more) => '<circle cx="50" cy="50" r="42" ' + more + '/>';
  const at = now && ((left ? 1 - now.passed : now.passed) * 360).toFixed(1);
  const line = (look, from, to) => '<line class="' + look + '" x1="50" x2="50" y1="' + from + '" y2="' + to + '" transform="rotate(' + at + ' 50 50)"/>';
  const holder = document.createElement('template');
  holder.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + circle('class="track"')
    + (part >= .5 ? circle('class="used" transform="rotate(-90 50 50)" stroke-dasharray="' + AROUND + '" stroke-dashoffset="' + (AROUND * (1 - part / 100)).toFixed(2) + '"') : '')
    + (now ? line('cut', 1.5, 14.5) + line('pace', 1.5, 14.5) : '') + '</svg>';
  return el('div', { class: 'ring', style: colour && { '--level': colour } }, holder.content.firstChild, el('b', {}, String(Math.round(part)), el('small', {}, '%')));
}

function limitNode(limit) {
  const over = limit.resetsAt && limit.resetsAt <= macNow();      // its time is over: nobody has asked for the new one yet
  const shown = over ? Object.assign({}, limit, { percent: 0, resetsAt: null, severity: null }) : limit, now = pace(shown);
  return el('div', { class: 'limit' }, ring(shown, now), el('div', { class: 'about' },
    el('h2', { class: 'clip' }, windowName(limit.label)),
    el('p', { class: 'clip when' }, shown.resetsAt ? [el('span', {}, whenText(shown.resetsAt)), el('span', {}, say('in {}', longTime(shown.resetsAt - macNow())))] : shown.resetDescription || say('Not started')),
    now ? el('p', { class: 'clip ' + now.look }, now.text) : null));
}

function accountNode({ account, limits, old }) {
  const [, colour, mark] = agentLook(account.id);
  return el('section', { class: 'card account r' + Math.min(limits.length, 4), style: { '--tint': colour, '--glow': /^#/.test(colour) ? colour + '26' : 'rgba(var(--ink), .1)' } },
    el('header', {}, glyph(mark), el('b', { class: 'clip' }, account.name), account.plan && account.plan !== account.name ? el('i', {}, account.plan) : null,
      el('span', { class: 'clip' + (old ? ' old' : '') }, old || account.extra || '')),
    el('div', { class: 'rings' }, limits.map(limitNode)));
}

const shownAccounts = () => accounts.map((account) => ({
  account,
  limits: isHidden(account.id, account.name) ? [] : (account.limits || []).filter((limit) => !isHidden(limit.label, windowName(limit.label), windowNamed(limit.label, '5 hours', 'Week', 'Month'))),
  old: account.updatedAt && macNow() - account.updatedAt > STALE ? say('As of {} ago', longTime(macNow() - account.updatedAt)) : '',
})).filter((item) => item.limits.length);

function drawLimits(shown) {
  limitsBox.className = 'scroll n' + Math.min(shown.length, 3);
  if (shown.length === 2) ['--first', '--second'].forEach((name, i) => limitsBox.style.setProperty(name, shown[i].limits.length + 'fr'));
  // drawn again when something in it reads differently: a minute may pass without that
  render(limitsBox, [Math.floor(macNow() / 60e3), shown], () => shown.map(accountNode));
}

// ---- both

function draw() {
  const rows = CONFIG.show === 'limits' ? [] : (sessions || []).map((session) => ({ session, state: stateOf(session) })).filter((row) => !hasLeft(row));
  const some = rows.length, shown = CONFIG.show !== 'sessions' && accounts ? shownAccounts() : [];
  listed = rows.map((row) => row.session);
  const page = $('agents').classList;
  page.toggle('no-sessions', !some);
  page.toggle('no-limits', !shown.length);
  page.toggle('one-side', !some || !shown.length);
  // empty is only what the computer has said, never what it has not said yet
  document.body.classList.toggle('empty', !some && !shown.length && (sessions || accounts) !== null);
  const [title, words] = sessions && sessions.length ? [say('All quiet'), say('A session comes back when it works again or needs you.')] : [say('No agents yet'), say('Start Claude Code or Codex on the computer, and it shows up here.')];
  setText($('nothing').querySelector('h1'), title);
  setText($('nothing').querySelector('p'), words);
  if (some) drawSessions(rows);
  if (shown.length) drawLimits(shown);
}

panel.on('work', (work) => { sessions = ((work && work.sessions) || []).filter((session) => session && !isHidden(session.tool, agentName(session.tool))); draw(); });
if (CONFIG.branches) onPush('checkouts', () => { if (sessions) draw(); });
panel.on('quotas', (quotas) => { accounts = (quotas && quotas.providers) || []; draw(); });
whileVisible(15e3, draw);
onVisible((on) => { document.body.classList.toggle('seen', on); if (!on) closeAbout(); });

// ---- a tap shows the window on the computer, a hold tells more

const sessionOf = (node) => (sessions || []).find((session) => session.id === node.dataset.id);

function showWindow(session, node) {
  run('session', session.pid);
  if (!node) return;
  node.classList.add('shown');
  setTimeout(() => node.classList.remove('shown'), 700);
}

let told = null;
function openAbout(session) {
  const state = stateOf(session), facts = [[doing(session, state)[0], sinceText(macNow() - sinceOf(session, state))], ...(session.waitingFor ? [[say('Waits for'), session.waitingFor]] : []),
    ...sessionFacts(session), [say('Open since'), session.startedAt ? whenText(session.startedAt) : '']];
  const known = facts.filter(([, value]) => value);
  told = session;
  $('sheet').textContent = '';
  $('sheet').classList.toggle('full', known.length > 8);
  $('sheet').append(el('h2', { class: 'clip' }, sessionName(session)), ...known.map(([name, value]) => el('div', { class: 'fact' }, el('span', {}, name), el('span', { class: 'clip' }, value))),
    ...(session.pid ? [el('div', { class: 'show-window' }, glyph('open'), say('Show its window'))] : []));
  $('about').classList.add('show');
}
own.busy = () => $('about').classList.contains('show');
function closeAbout() { told = null; $('about').classList.remove('show'); }

pressable(list, '.agent', {
  tap(node) { const session = sessionOf(node); if (!session) return; if (session.pid) showWindow(session, node); else openAbout(session); },
  hold(node) { const session = sessionOf(node); if (session) openAbout(session); },
});
pressable($('sheet'), '.show-window', { tap() { showWindow(told); closeAbout(); } });
// not a click: the finger that opened it lifts over it and would close it again
$('about').addEventListener('pointerdown', (event) => { if (event.target === $('about')) closeAbout(); });
