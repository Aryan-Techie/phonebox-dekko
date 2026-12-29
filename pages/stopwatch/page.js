// The stopwatch and the timer: how long somebody really worked. The computer keeps the time and says since when it runs; the page counts from
// there, so nothing is lost when the phone was off. A tap shows at once what it will do, and what the computer says to it counts.

const MINUTE = 60e3;
const ANSWER = 6000;      // ms until it is plain that none comes
const CALM = 600;         // ms after a change in which a tap means nothing: the second half of a quick double one
const KEPT = 8000;        // ms the end can be taken back here
const NEAR = 3000;        // ms from a tap to the moment the computer hears of it, at most
const SURE = 1500;        // ms after the last of several quick taps, when what the computer says is about all of them

const FIVE = 5 * MINUTE;  // what "+5 min" adds, and how long a break is

const NOTHING = { state: 'idle', name: '', since: 0, before: 0, length: 0, choice: 0, days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null };
let told = null;          // what the computer said last
let guess = null;         // what a tap makes of it, until the answer is in
let ended = null;         // { before: what ran until Finish was tapped, until }
let tasks = null, byName = false, answer = 0, settling = 0, tapped = 0, shownAs = 'idle', changed = -CALM;

const isOn = (value) => value.state !== 'idle';

/** What is so now. A timer is over when it is, also before the computer has said so. */
function current() {
  const value = guess || told || NOTHING;
  if (value.state !== 'running' || !value.length || elapsed(value) < value.length) return value;
  return Object.assign({}, value, { state: 'over', since: 0, before: value.length }, soFar(value));
}
const zeroOf = (value) => (value.length ? value.since + value.length - value.before : Infinity);

/** Minutes of the last seven days, today last: what the computer said, and what has run since then. */
function daysOf(value) {
  const today = dayStart(macNow()), start = (ago) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
  const gone = value.day ? clamp(daysBetween(value.day + 'T00:00:00', today), 0, 7) : 0;      // it may not have said yet that it is another day
  return [...value.days.slice(gone), ...Array(gone).fill(0)].map((minutes, i) => minutes
    + (value.state === 'running' ? Math.max(0, Math.min(macNow(), zeroOf(value), start(5 - i)) - Math.max(value.since, start(6 - i))) / MINUTE : 0));
}
const inWords = (minutes) => shortTime(minutes * MINUTE);

// ---- before: Start, what to start with, and the week

/** Which of the two is chosen. A tap on Timer brings back the length of the last one. */
function paintKind({ choice, rest }) {
  for (const node of $('kinds').children) node.classList.toggle('on', (node.dataset.kind === 'timer') === choice > 0);
  setText($('start').querySelector('.round + b'), choice ? say('{} min', choice) : say('Start'));
  $('begin').classList.toggle('timed', choice > 0);
  render($('lengths'), [CONFIG.lengths, choice], () => CONFIG.lengths.map((many) => el('div', { class: many === choice ? 'on' : null, 'data-length': many }, String(many))));
  const left = rest ? rest - macNow() : 0;
  $('rest').classList.toggle('show', left > 0);
  if (left > 0) setText($('rest').querySelector('b'), minSec(Math.ceil(left / 1000) * 1000));
}

function paintWith() {
  const day = isoDay(new Date()), { names } = CONFIG;
  const rows = !CONFIG.tasks || !tasks ? [] : tasks.today.filter((task) => task.due && dayOf(task.due) <= day).map((task) => {
    const { late, label } = dueFacts(task.due);
    return { n: task.n, name: plain(task.text), late, label: late || task.due.length > 10 ? label : '' };
  });
  $('begin').classList.toggle('only', !rows.length && !names.length);
  const list = $('with').querySelector('.list');
  const row = (kind, n, name, side) => el('div', { class: 'row', ['data-' + kind]: n }, el('span', { class: 'clip' }, name), side, glyph('play'));
  render(list, rows, () => (rows.length
    ? [
      names.length ? el('div', { class: 'chips' }, names.map((name, i) => el('div', { class: 'chip', 'data-name': i + 1 }, name))) : el('p', {}, say('Or with a task of today')),
      ...rows.map(({ n, name, late, label }) => row('task', n, name, label && el('em', { class: late && 'late' }, label))),
    ] : [el('p', {}, say('Or with')), ...names.map((name, i) => row('name', i + 1, name))]));
  $('with').classList.toggle('more', list.scrollHeight > list.clientHeight + 2);
}

function paintWeek(value) {
  const minutes = daysOf(value).map(Math.round), sum = minutes.reduce((all, day) => all + day), today = dayStart(macNow());
  const words = [[say('Today'), told ? inWords(minutes[6]) : '–'], [say('Last 7 days'), told ? inWords(sum) : '']];
  const [[which, total], [other, less]] = byName ? [...words].reverse() : words;
  setText($('which'), which);
  setText($('total'), total);
  setText($('foot').firstChild, other);
  setText($('sum'), less);
  $('week').classList.toggle('by-name', byName);
  const goal = value.goal || 0, most = Math.max(60, goal * 1.05, ...minutes), parts = partsOf(value, minutes);
  render($('bars'), [minutes, parts, goal, +today], () => [
    ...minutes.map((many, i) => el('div', { class: 'day' }, el('div', { class: 'bar' }, el('u', { style: { height: Math.round(many / most * 1000) / 10 + '%' } }, parts[i].map(([name, some]) => el('i', { class: 'c' + name, style: { flex: String(some) } })))),
      el('span', {}, new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i).toLocaleDateString(LOCALE || 'en', { weekday: 'narrow' })))),
    goal && el('div', { id: 'goal', style: { '--at': goal / most } }),
  ].filter(Boolean));
  const share = goal ? minutes[6] / goal : 0;
  $('ring').classList.toggle('show', goal > 0 && !byName);
  setText($('ring').querySelector('b'), Math.min(999, Math.round(share * 100)) + '%');
  $('ring').querySelector('circle + circle').style.strokeDasharray = Math.min(1, share) * 97.4 + ' 200';
  render($('names'), value.names, () => value.names.map(([name, many]) => el('div', { class: 'name' }, el('span', { class: 'clip' }, name ? plain(name) : say('Without a name')), el('b', {}, inWords(many)))));
}

/** What each day went to: [[place of the name, minutes], ...]. What runs now is in it, though the computer has not written it down. */
function partsOf(value, minutes) {
  const gone = value.day ? clamp(daysBetween(value.day + 'T00:00:00', dayStart(macNow())), 0, 7) : 0, known = [...(value.parts || []).slice(gone), ...Array(gone).fill([])];
  return minutes.map((many, i) => {
    const parts = (known[i] || []).map(([name, some]) => [Math.min(name, 8), some]), rest = many - parts.reduce((sum, [, some]) => sum + some, 0);
    return rest > 0 ? [...parts, [8, rest]] : parts;
  });
}

// ---- while it runs: only the time


function paintTime(value) {
  const { length } = value, left = Math.max(0, length - elapsed(value));
  const seconds = length ? Math.ceil(left / 1000) : Math.floor(elapsed(value) / 1000), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  const digits = $('digits'), runs = value.state === 'running';
  setText(digits.querySelector('b'), hours ? hours + ':' + pad(minutes) : minutes);
  setText(digits.querySelector('span'), pad(seconds % 60));
  digits.className = hours > 9 ? 'longer' : hours ? 'long' : '';
  $('running').classList.toggle('stands', !runs);
  const why = runs ? '' : value.state === 'away' ? say('Paused, the computer is locked') : say('Paused|stopwatch');
  render($('what'), [value.name, why], () => [runs ? el('i') : glyph('pause'), el('span', { class: 'clip' }, value.name ? plain(value.name) : why || say('Running')), value.name && why ? el('small', {}, why) : ''].filter(Boolean));
  const today = inWords(daysOf(value)[6]);
  render($('today'), today, () => [say('Today') + ' ', el('b', {}, today)]);
  $('running').classList.toggle('timed', length > 0);
  setText($('ends'), length && runs ? say('ends {}', clockTime(macNow() + left)) : '');
  fill($('way').firstChild, length ? 1 - left / length : 0);
  render($('hold'), runs, () => [glyph(runs ? 'pause' : 'play'), runs ? say('Pause') : say('Go on')]);
}

/** At zero. What it was is kept, and nothing after it counts until somebody says so. */
function paintOver(value) {
  const box = $('over'), minutes = Math.round(value.before / MINUTE);
  setText(box.querySelector('p span'), value.name ? plain(value.name) : say('Time is up'));
  setText(box.querySelector('h1'), minutes === 1 ? say('1 minute') : say('{} minutes', minutes));
  setText(box.querySelector('h1 + p'), say('kept. Today is {} now.', inWords(daysOf(value)[6])));
  setText($('again'), say('{} again', value.asked || minutes));
}

// ---- what is on the screen

function paint() {
  const value = current(), on = isOn(value);
  if (on || (ended && performance.now() > ended.until)) ended = null;
  const last = ended && value.undo, as = last ? 'kept' : value.state;
  if (as !== shownAs) { shownAs = as; changed = performance.now(); }
  $('watch').classList.toggle('on', on);
  $('watch').classList.toggle('over', value.state === 'over');
  $('begin').classList.toggle('ended', !!last);
  if (last) {
    setText($('kept').querySelector('b'), last.minutes ? say('{} kept', inWords(last.minutes)) : say('Under a minute'));
    setText($('kept').querySelector('p'), last.minutes ? plain(last.name) : say('Not kept'));
  }
  if (value.state === 'over') return paintOver(value);
  if (on) return paintTime(value);
  paintKind(value);
  paintWith();
  paintWeek(value);
}

const goOn = whileVisible(30000, () => {
  paint();
  const value = current();
  return value.state === 'running' ? 1000 - elapsed(value) % 1000 : value.rest > macNow() ? 1000 - (macNow() - value.rest + HOUR) % 1000 : 0;
});
const refresh = () => { if (visible) goOn(); else paint(); };
onShape(refresh);
whileVisible(60000, () => { const [x, y] = drift(); $('running').style.transform = 'translate(' + x + 'px, ' + y + 'px)'; });
onVisible((on) => { $('watch').classList.toggle('seen', on); if (!on) byName = false; });

/** PhoneBox turns to its first page when nobody has touched the phone for a while. Not away from an open session: the page says
 * that somebody is there, with the message PhoneBox's own bridge sends for a touch. It counts only for the page on the screen. */
whileVisible(5000, () => { if (isOn(current()) && !sheets.isOpen()) parent.postMessage({ phonebox: 'touch' }, '*'); });

onPush('tasks', (value) => { if (value && value.today) { tasks = value; refresh(); } });
onPush('stopwatch', (value) => {
  if (!value || !value.days) return;
  const { state, since, before } = current(), near = (a, b) => Math.abs(a - b) < NEAR;
  if (value.state === state && near(value.since, since) && near(value.before, before)) value = Object.assign({}, value, { since, before });      // the seconds on the screen do not jump for the time it took
  told = value;
  if (guess && guess.state === value.state) {
    const believe = () => { guess = null; clearTimeout(answer); refresh(); }, same = (key) => (guess[key] || 0) === (value[key] || 0);
    clearTimeout(settling);
    if (same('length') && same('choice')) believe();
    else settling = setTimeout(believe, Math.max(0, tapped + SURE - performance.now()));
  }
  refresh();
});

// ---- taps

/** Has the computer do it, and shows already what comes of it. */
function change(id, n, next) {
  guess = Object.assign({}, current(), next);
  run('stopwatch-' + id, n);
  tapped = performance.now();
  clearTimeout(settling);
  clearTimeout(answer);
  answer = setTimeout(() => {
    guess = null;
    refresh();
    showPopup({ kind: 'note', badge: 'alert', title: say('No answer'), text: say('The computer did not hear that') });
  }, ANSWER);
  refresh();
}

const begin = (id, n, name) => change(id, n, { state: 'running', name, since: macNow(), before: 0, length: current().choice * MINUTE, asked: current().choice, rest: null, undo: null });
const choose = (minutes) => change('length', minutes, { choice: minutes, timed: minutes || current().timed });
const soFar = (value) => ({ days: daysOf(value), day: isoDay(new Date(macNow())) });

const TAPS = {
  start() { begin('start', 0, ''); },
  finish() {
    const before = current(), kept = elapsed(before) >= MINUTE;
    ended = { before, until: performance.now() + KEPT };
    setTimeout(refresh, KEPT + 50);
    change('finish', undefined, Object.assign({ state: 'idle', name: '', since: 0, before: 0, length: 0, undo: { name: before.name, minutes: kept ? Math.round(elapsed(before) / MINUTE) : 0 } }, kept ? soFar(before) : {}));
  },
  done() { TAPS.finish(); },
  onward() { change('resume', undefined, { state: 'running', since: macNow(), length: 0 }); },
  more() { const value = current(); change('more', undefined, Object.assign({ length: value.length + FIVE }, value.state === 'over' ? { state: 'running', since: macNow() } : {})); },
  again() { const value = current(); change('again', undefined, { state: 'running', since: macNow(), before: 0, length: value.asked * MINUTE }); },
  break() { change('break', undefined, Object.assign({ state: 'idle', name: '', since: 0, before: 0, length: 0, rest: macNow() + FIVE }, soFar(current()))); },
  undo() { change('undo', undefined, ended.before); },
  kept() { ended = null; refresh(); },
  hold() {
    const value = current();
    if (value.state === 'running') change('pause', undefined, Object.assign({ state: 'paused', since: 0, before: elapsed(value) }, soFar(value)));
    else change('resume', undefined, { state: 'running', since: macNow() });
  },
  digits() { TAPS.hold(); },
  week() { byName = !byName; refresh(); },
};

pressable($('watch'), '#start, #kept, #undo, .row, .chip, #week, #digits, .button, #kinds div, #lengths div', { tap(node) {
  if (performance.now() - changed < CALM) return;
  const { task, name, kind, length } = node.dataset, words = node.firstChild.textContent, { choice, timed } = current();
  if (kind) { if ((kind === 'timer') !== choice > 0) choose(kind === 'timer' ? timed || (CONFIG.lengths.includes(25) ? 25 : CONFIG.lengths[0]) : 0); }
  else if (length) choose(Number(length));
  else if (task) begin('start', Number(task), words);
  else if (name) begin('name', Number(name), words);
  else TAPS[node.id]();
} });
