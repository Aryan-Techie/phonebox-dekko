// Tasks: Todoist's Today and Inbox, or those in your own notes or in Apple's Reminders. The computer reads them; this page gets texts and a number for
// each task, and sends that number back. Every change waits six seconds, so a wrong tap costs nothing.

const UNDO_TIME = 6000;
const PRIORITY = { 1: 'var(--red)', 2: 'var(--orange)', 3: 'var(--blue)', 4: null };

let lists = null;            // nothing heard from the Mac yet
const waiting = new Map();   // number -> { done or move, label, timer, send }: can still be taken back
const sent = new Map();      // number -> { gone, due, priority }: shown until the answer to it is in

if (CONFIG.source) {          // not Todoist, which has an inbox
  setText($('inbox').querySelector('h1 span'), say('No date'));
  setText($('inbox').querySelector('p'), CONFIG.source.name);
}

// ---- which project the second list shows. The computer keeps the choice; without one it is the inbox

const INBOX = { n: 0, name: say('Inbox'), colour: 'var(--blue)' };
let asked = null;            // the project just chosen, until its tasks are here
const shownProject = () => (lists && lists.project) || INBOX;

function paintProject() {
  if (CONFIG.source) return;
  const { n, name, colour } = asked || shownProject();
  setText($('inbox').querySelector('h1 span'), plain(name));
  $('inbox').style.setProperty('--project', colour);
  $('inbox').classList.toggle('project', n !== 0);
}

// ---- texts

/** Todoist text without its marks: [label](url) is label, **bold** is bold. A bare link reads as its site. */
function plain(text) {
  const clean = String(text || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|__/g, '').replace(/[\u2068\u2069]/g, '').trim();
  const link = clean.match(/^https?:\/\/(?:www\.)?([^\/\s?#]+)(?:\/([^\/\s?#]*))?\S*$/i);
  return link ? link[1] + (link[2] ? ' / ' + link[2].slice(0, 40) : '') : clean;
}

/** The day a task is due, here: a time in a fixed zone comes in UTC and may fall on another day. */
const dayOf = (due) => (!due ? '' : due.length > 10 ? isoDay(new Date(due)) : due);
const isoDay = (date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());

function dueFacts(due) {
  if (!due) return null;
  const timed = due.length > 10, date = new Date(timed ? due : due + 'T00:00:00');
  const days = daysBetween(Date.now(), date), time = timed ? clockTime(date) : '';
  const day = { '-1': say('Yesterday'), 0: say('Today'), 1: say('Tomorrow') }[days] || dayStart(date).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  return { late: days < 0 || (timed && date < Date.now()), now: days === 0, label: days === 0 && time ? time : (day + ' ' + time).trim() };
}

/** Weekend and next week are the coming Saturday and Monday, as in dekko-tasks on the Mac. */
function dayFor(choice) {
  if (choice === 'no-date') return null;
  const date = dayStart(Date.now()), weekday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() + { today: 0, tomorrow: 1, weekend: ((5 - weekday + 7) % 7) || 7, 'next-week': 7 - weekday }[choice]);
  return date;
}

// ---- lists

const withSent = (task) => Object.assign({}, task, sent.get(task.n));
const current = (list) => list.map(withSent).filter((task) => !task.gone);
const taskByNumber = (n) => current(lists ? lists.today.concat(lists.inbox) : []).find((task) => task.n === n);

function taskNode(task, showProject) {
  const change = waiting.get(task.n), due = dueFacts(task.due), facts = [];
  if (change && change.move) facts.push(el('span', { class: 'move' }, glyph('calendar'), change.label));
  else if (due) facts.push(el('span', { class: due.late ? 'late' : due.now ? 'now' : null }, glyph('calendar'), due.label,
    task.again ? el('span', { class: 'again' }, glyph('repeat')) : null));
  if (showProject && task.project) facts.push(el('span', {}, el('i', { style: { background: task.colour } }), plain(task.project)));
  if (task.labels && task.labels.length) facts.push(el('span', {}, task.labels.map((label) => '#' + label).join(' ')));
  const state = !change ? '' : change.move ? ' moving' : ' ticked';
  return el('div', { class: 'task' + (task.child ? ' child' : '') + state, 'data-n': task.n, style: { '--tint': PRIORITY[task.priority] } },
    el('div', { class: 'tick' }, glyph(change && change.move ? 'arrow' : 'check')),
    el('div', { class: 'words' },
      el('h2', {}, plain(task.text)),
      task.note ? el('p', { class: 'clip' }, plain(task.note)) : null,
      facts.length ? el('div', { class: 'facts' }, facts) : null));
}

const listOf = (id) => $(id).querySelector('.list');
const changes = () => Array.from(waiting, ([n, change]) => [n, change.label]);

function paint() {
  setText($('date'), new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }));
  if (!lists) {
    ['today', 'inbox'].forEach((id) => render(listOf(id), 'waiting', () => el('div', { class: 'empty' }, glyph('refresh'), say('Waiting for {}', CONFIG.source ? CONFIG.source.waiting : 'Todoist'))));
    return;
  }
  if (lists.problem) {
    render(listOf('today'), lists.problem, () => el('div', { class: 'empty wrong' }, glyph('alert'), lists.problem));
    return render(listOf('inbox'), '', () => '');
  }
  const day = isoDay(new Date());
  const today = current(lists.today).filter((task) => task.due && dayOf(task.due) <= day);
  const late = today.filter((task) => dayOf(task.due) < day), now = today.filter((task) => !late.includes(task));
  const inbox = asked ? [] : current(lists.inbox);

  render(listOf('today'), [today, changes(), day, new Date().getHours()], () => (!today.length
    ? el('div', { class: 'empty' }, glyph('done'), say('All done for today'))
    : [
      late.length ? el('div', { class: 'group late' }, say('Overdue')) : '',
      late.map((task) => taskNode(task, true)),
      late.length && now.length ? el('div', { class: 'group' }, say('Today')) : '',
      now.map((task) => taskNode(task, true)),
    ].flat()));
  render(listOf('inbox'), [inbox, changes(), day, asked, !!lists.project], () => {
    if (asked) return el('div', { class: 'empty' }, glyph('refresh'), say('Waiting for {}', 'Todoist'));
    if (!inbox.length) return el('div', { class: 'empty' }, glyph('done'), CONFIG.source || lists.project ? say('Nothing left open') : say('Inbox zero'));
    return inbox.flatMap((task, i) => [task.section && task.section !== (inbox[i - 1] || {}).section ? el('div', { class: 'group' }, plain(task.section)) : '', taskNode(task, !!CONFIG.source)]);
  });
  paintProject();

  setText($('today').querySelector('.count'), today.length + (lists.moreToday || 0));
  setText($('inbox').querySelector('.count'), asked ? '' : inbox.length + (lists.moreInbox || 0));
}

onPush('tasks', (value) => {
  if (!value || !value.today) return;
  lists = value;
  if (asked && asked.n === shownProject().n) asked = null;
  const numbers = new Set(value.today.concat(value.inbox).map((task) => task.n));
  sent.forEach((change, n) => { if (change.gone && !numbers.has(n)) sent.delete(n); });
  document.querySelectorAll('.syncing').forEach(letGoOf);
  paint();
});
whileVisible(60000, paint);

// ---- changes

const nodesOf = (n, root = document) => root.querySelectorAll('.task[data-n="' + n + '"]');

/** Shows a change that is on its way. If it was refused, the old value comes back after 45 seconds. */
function showSent(n, change) {
  const merged = Object.assign({}, sent.get(n), change);
  sent.set(n, merged);
  paint();
  setTimeout(() => { if (sent.get(n) === merged) { sent.delete(n); paint(); } }, 45000);
}

/** PhoneBox passes on only the last value of a shortcut within 300 ms, so several ticks at once go one by one. */
const outbox = [];
let sending = 0;
function sendChange(shortcut, n) {
  outbox.push([shortcut, n]);
  if (!sending) nextChange();
}
function nextChange() {
  const change = outbox.shift();
  sending = change ? setTimeout(nextChange, 350) : 0;
  if (change) run(...change);
}

function wait(n, change) {
  const send = () => {
    clearTimeout(change.timer);
    waiting.delete(n);
    sendChange(change.shortcut, n);
    if (change.leaves) nodesOf(n, change.leaves).forEach((node) => node.classList.add('leaving'));
    setTimeout(() => showSent(n, change.after), change.leaves ? 700 : 0);
  };
  waiting.set(n, Object.assign(change, { send, timer: setTimeout(send, UNDO_TIME) }));
}

function takeBack(n) {
  clearTimeout(waiting.get(n).timer);
  waiting.delete(n);
}

function toggleDone(n) {
  const undo = waiting.has(n), wasMove = undo && waiting.get(n).move;
  if (undo) takeBack(n);
  else wait(n, { done: true, label: 'done', shortcut: 'task-done', leaves: document, after: { gone: true } });
  if (wasMove) paint();
  else nodesOf(n).forEach((node) => node.classList.toggle('ticked', !undo));   // in place, so the tick can animate
}

const MOVES = {
  today: [say('Today'), 'today', 'var(--green)', say('Moving to today')],
  tomorrow: [say('Tomorrow'), 'sun', 'var(--orange)', say('Moving to tomorrow')],
  weekend: [say('Weekend'), 'sofa', 'var(--blue)', say('Moving to the weekend')],
  'next-week': [say('Next week'), 'nextweek', 'var(--purple)', say('Moving to next week')],
  'no-date': [say('No date'), 'nodate', '#98989d', say('Removing the date')],
};

/** The due value on another day, at the same local time. */
function dueOn(due, day) {
  if (!due || due.length <= 10) return isoDay(day);
  const moment = new Date(due);
  moment.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
  return due.endsWith('Z') ? moment.toISOString() : isoDay(day) + due.slice(10);
}

function move(task, choice) {
  const day = dayFor(choice), leavesToday = !day || day > Date.now();
  if (waiting.has(task.n)) takeBack(task.n);
  wait(task.n, {
    move: true, label: MOVES[choice][3], shortcut: 'task-' + choice,
    leaves: leavesToday ? $('today') : null,
    after: { due: day && dueOn(task.due, day) },
  });
  paint();
}

// Off the screen nobody can take a change back, so it goes out while the page is still there. A page that PhoneBox rebuilds
// is gone at once: then one change of each kind still gets through, and the others show again as not done.
const sendWaiting = () => waiting.forEach((change) => change.send());
onVisible((on) => { if (!on) sendWaiting(); });
addEventListener('pagehide', sendWaiting);

// ---- the menu behind a hold

let menuTask = null;

function openMenu(n) {
  const task = taskByNumber(n);
  if (!task || waiting.has(n)) return false;
  menuTask = task;
  const due = dueFacts(task.due), day = dayOf(task.due);
  setText($('menu-title'), plain(task.text));
  setText($('menu-text'), [due ? say('Due {}', due.label) : say('No date'), task.again ? say('repeats {}', task.again) : '', plain(task.project)].filter(Boolean).join(' · '));

  $('days').textContent = $('actions').textContent = '';
  for (const choice in MOVES) {
    if (choice === 'no-date' && (task.again || !day)) continue;
    const [label, picture, tint] = MOVES[choice], date = dayFor(choice);
    $('days').append(el('div', { class: 'choice' + (date && isoDay(date) === day ? ' current' : ''), 'data-move': choice, style: { '--tint': tint } },
      glyph(picture), el('b', {}, label), el('span', {}, date ? date.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }) : say('Clear|date'))));
  }
  for (const priority of [1, 2, 3, 4]) {
    $('actions').append(el('div', { class: 'choice priority' + (task.priority === priority ? ' current' : ''), 'data-priority': priority, style: { '--tint': PRIORITY[priority] || '#8e8e93' } }, glyph('flag'), priority));
  }
  $('actions').append(el('div', { class: 'choice', 'data-do': 'done' }, glyph('done'), say('Complete')), el('div', { class: 'choice', 'data-do': 'open' }, glyph('open'), say('Open')));
  $('menu').classList.add('show');
  return true;
}

function closeMenu() {
  menuTask = null;
  $('menu').classList.remove('show');
}
onVisible((on) => { if (!on) closeMenu(); });

pressable($('menu'), '.choice, #menu', {
  tap(node, event) {
    const task = menuTask;
    if (!task || (node === $('menu') && event.target.closest('.sheet'))) return;
    closeMenu();
    const choice = node.dataset;
    if (choice.move) {
      const day = dayFor(choice.move);
      if ((day ? isoDay(day) : '') !== dayOf(task.due)) move(task, choice.move);
    } else if (choice.priority && Number(choice.priority) !== task.priority) {
      run('task-p' + choice.priority, task.n);
      showSent(task.n, { priority: Number(choice.priority) });
    } else if (choice.do === 'done') toggleDone(task.n);
    else if (choice.do === 'open') run('task-open', task.n);
  },
});

pressable($('tasks'), '.task', {
  tap(node, event) {
    const n = Number(node.dataset.n);
    if (event.target.closest('.tick')) return toggleDone(n);
    run('task-open', n);
    node.classList.add('opened');
    setTimeout(() => node.classList.remove('opened'), 500);
  },
  hold: (node) => openMenu(Number(node.dataset.n)),
});

// ---- the lists again, now

const RING = 56.6;      // how long the ring is, as in page.css
const slack = (pane, height) => { pane.querySelector('.pull').style.height = height ? height + 'px' : ''; };
const sayPull = (pane, text) => setText(pane.querySelector('.pull span'), text);

function letGoOf(pane) {
  clearTimeout(pane.dekkoWait);
  pane.classList.remove('pulling', 'armed', 'syncing');
  slack(pane, 0);
}

function refresh(...panes) {
  run('task-sync');
  for (const pane of panes) {
    letGoOf(pane);
    pane.classList.add('syncing');
    sayPull(pane, say('Refreshing'));
    pane.dekkoWait = setTimeout(() => letGoOf(pane), 6000);
  }
}

// Pull a list down until the phone buzzes, and let go. Nothing else is up there: with "tap" in the settings Controls is, as on every page.
if (CONFIG.refresh === 'pull') own.pull = (node) => {
  const pane = node.closest('.pane');
  if (!pane || !lists || pane.classList.contains('syncing')) return null;
  const far = Math.min(innerHeight * .25, 130), ring = pane.querySelector('.pull circle + circle');      // px: a list flicked back to its top does not get there
  let armed = false;
  const show = () => {
    pane.classList.toggle('armed', armed);
    sayPull(pane, armed ? say('Let go to refresh') : say('Pull to refresh'));
  };
  show();
  pane.classList.add('pulling');
  return {
    move(dy) {
      slack(pane, clamp(dy * .5, 1, far * .56));   // the list resists the finger
      ring.style.strokeDashoffset = RING * Math.max(0, 1 - dy / far);
      const now = dy >= far * (armed ? .8 : 1);
      if (now === armed) return;
      armed = now;
      show();
      if (armed) buzz(18);
    },
    end(lifted) {
      ring.style.strokeDashoffset = '';
      letGoOf(pane);
      if (lifted && armed) refresh(pane);
    },
  };
};

// ---- a tap on a number refreshes. One on a title: Inbox lets one choose a project of Todoist's, and either can refresh, as the settings say

const both = () => refresh($('today'), $('inbox'));
const canPick = !CONFIG.source, tapRefreshes = CONFIG.refresh === 'tap';
$('inbox').classList.toggle('picks', canPick);
if (canPick) $('inbox').querySelector('h1').append(glyph('down'));

function openPick() {
  const now = (asked || shownProject()).n;
  $('projects').textContent = '';
  $('projects').append(...[INBOX, ...((lists && lists.projects) || [])].map((project) => el('div', { class: 'choice' + (project.n === now ? ' current' : ''), 'data-project': project.n, style: { '--tint': project.colour } },
    el('i'), el('span', { class: 'clip' }, project.in ? el('small', {}, plain(project.in) + ' / ') : null, plain(project.name)))));
  $('projects').scrollTop = 0;
  $('pick').classList.add('show');
}
const closePick = () => $('pick').classList.remove('show');
onVisible((on) => { if (!on) closePick(); });

function showProject(n) {
  const project = n ? lists.projects.find((one) => one.n === n) : INBOX;
  if (!project || n === (asked || shownProject()).n) return;
  asked = project;
  run('task-project', n);
  listOf('inbox').scrollTop = 0;
  paint();
  setTimeout(() => { if (asked === project) { asked = null; paint(); } }, 12000);      // no answer: the list from before
}

pressable($('tasks'), '.pane header, .pane .count', {
  tap(node) {
    if (node.matches('.count')) refresh(node.closest('.pane'));
    else if (canPick && node.closest('#inbox')) openPick();
    else if (tapRefreshes) both();
  },
});
pressable($('pick'), '.choice, #pick', {
  tap(node, event) {
    if (node === $('pick') && event.target.closest('.sheet')) return;
    closePick();
    if (node.id === 'refresh') both();
    else if (node.dataset.project) showProject(Number(node.dataset.project));
  },
});

// ---- the bar between the lists: hold it until the phone buzzes, then drag. A tap or a finger on its way does nothing

const LEAST = 28, NEAR = 2.5;      // percent: what each list keeps, and how close to the middle the bar holds on to it
const HOLD_BAR = 260;              // ms
const bar = $('split');
let part = null, held = null, gliding = 0, keptAt = -1e9;      // part: what Today gets in percent, once somebody chose

function give(percent) {
  part = percent;
  $('tasks').style.setProperty('--today', percent + 'fr');
  $('tasks').style.setProperty('--rest', 100 - percent + 'fr');
}

/** By hand and not by a transition: browsers of 2020 cannot move from one set of columns to another. */
function glide(to) {
  const from = part, start = performance.now();
  cancelAnimationFrame(gliding);
  if (from == null || from === to || !visible) return give(to);
  const step = () => {
    const t = Math.min(1, (performance.now() - start) / 260);
    give(t < 1 ? from + (to - from) * (1 - (1 - t) ** 3) : to);
    if (t < 1) gliding = requestAnimationFrame(step);
  };
  step();
}

function leaveBar() {
  if (held) clearTimeout(held.timer);
  held = null;
  bar.classList.remove('touched', 'held');
}

// touch events, so that until the bar is held a finger on it can still turn the page or open Controls
bar.addEventListener('touchstart', (event) => {
  leaveBar();
  if (event.touches.length !== 1) return;
  const upright = stands(), { clientX, clientY } = event.touches[0];
  const mine = held = { upright, x: clientX, y: clientY, moves: false, from: null };
  bar.classList.add('touched');
  mine.timer = setTimeout(() => {
    cancelAnimationFrame(gliding);
    const [today, inbox] = ['today', 'inbox'].map((id) => $(id).getBoundingClientRect()).map((box) => (upright ? box.height : box.width));
    Object.assign(mine, { moves: true, room: today + inbox, first: today / (today + inbox) * 100 });
    bar.classList.add('held');
    buzz(18);
  }, HOLD_BAR);
}, { passive: true });

bar.addEventListener('touchmove', (event) => {
  if (!held) return;
  const { clientX, clientY } = event.touches[0], place = held.upright ? clientY : clientX;
  if (!held.moves) {
    if (Math.hypot(clientX - held.x, clientY - held.y) > 8) leaveBar();
    return;
  }
  if (event.cancelable) event.preventDefault();
  if (held.from == null) {      // a finger that only holds is never quite still
    const start = held.upright ? held.y : held.x;
    if (Math.abs(place - start) < 4) return;
    held.from = start + Math.sign(place - start) * 4;
  }
  const to = clamp(held.first + (place - held.from) / held.room * 100, LEAST, 100 - LEAST), middle = Math.abs(to - 50) < NEAR;
  if (middle && part !== 50) buzz(8);
  give(middle ? 50 : to);
}, { passive: false });

function letGo(event) {
  const done = held;
  leaveBar();
  if (!done || !done.moves) return;
  if (event.cancelable) event.preventDefault();
  if (done.from == null || part == null) return;
  give(Math.round(part));
  keptAt = performance.now();
  run('task-split', part);
}
bar.addEventListener('touchend', letGo);
bar.addEventListener('touchcancel', letGo);

onPush('tasks-split', (percent) => {
  if (held || performance.now() - keptAt < 2500) return;      // it only says what the finger just did
  if (percent >= LEAST && percent <= 100 - LEAST) glide(percent);
});

own.busy = () => !!(held && held.moves) || !!menuTask || $('pick').classList.contains('show');
