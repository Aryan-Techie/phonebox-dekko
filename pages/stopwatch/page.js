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
let tasks = null, view = 0, chosen = -1, answer = 0, settling = 0, tapped = 0, shownAs = 'idle', changed = -CALM;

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

const total = (numbers) => numbers.reduce((sum, number) => sum + number, 0);
const whichDay = (i) => { const today = dayStart(macNow()); return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i); };
const dayName = (i, weekday) => whichDay(i).toLocaleDateString(LOCALE || 'en', { weekday });

function paintWeek(value) {
  const minutes = daysOf(value).map(Math.round), goal = value.goal || 0, share = goal ? minutes[6] / goal : 0;
  setText($('total'), told ? inWords(minutes[6]) : '–');
  setText($('sum'), told ? inWords(total(minutes)) : '');
  paintBars($('bars'), value, minutes, 6);
  $('ring').classList.toggle('show', goal > 0);
  setText($('ring').querySelector('b'), Math.min(999, Math.round(share * 100)) + '%');
  $('ring').querySelector('circle + circle').style.strokeDasharray = Math.min(1, share) * 97.4 + ' 200';
}

/** Seven bars in the colours of what the time went to. `bright`: the day that stands out, or -1 for all of them. */
function paintBars(node, value, minutes, bright) {
  const goal = value.goal || 0, most = Math.max(60, goal * 1.05, ...minutes), parts = partsOf(value, minutes);
  render(node, [minutes, parts, goal, +whichDay(6)], () => [
    ...minutes.map((many, i) => el('div', { class: 'day', 'data-day': i }, el('div', { class: 'bar' }, el('u', { style: { height: Math.round(many / most * 1000) / 10 + '%' } }, parts[i].map(([name, some]) => el('i', { class: 'c' + name, style: { flex: String(some) } })))),
      el('span', {}, dayName(i, 'narrow')))),
    goal && el('div', { class: 'goal', style: { '--at': goal / most } }),
  ].filter(Boolean));
  node.classList.toggle('some', bright >= 0);
  [...node.querySelectorAll('.day')].forEach((day, i) => day.classList.toggle('on', i === bright));
}

/** One of the lists for seven days, today last, though the computer may not have said yet that it is another day. */
function lately(value, list) {
  const gone = value.day ? clamp(daysBetween(value.day + 'T00:00:00', dayStart(macNow())), 0, 7) : 0;
  return [...(list || []).slice(gone), ...Array(gone).fill([])];
}

/** What each day went to: [[place of the name, minutes], ...]. What runs now is in it, though the computer has not written it down. */
function partsOf(value, minutes) {
  const known = lately(value, value.parts);
  return minutes.map((many, i) => {
    const parts = (known[i] || []).map(([name, some]) => [Math.min(name, 8), some]), rest = many - total(parts.map(([, some]) => some));
    return rest > 0 ? [...parts, [8, rest]] : parts;
  });
}

// ---- a tap on the week goes further: where the time of each day went, then twelve weeks

const TICKS = [[7, 23], [3, 23], [4, 24], [0, 24]];      // from which hour to which a day is drawn: the first that has all of it
const WEEKS = 12, ENOUGH = 14;      // as stopwatch.py has them
const ampm = (hour) => (hour % 24 < 12 ? ' AM' : ' PM'), twelve = (hour) => hour % 12 || 12;
const atHour = (hour) => (CONFIG.clock24 ? String(hour) : twelve(hour) + ampm(hour));

function paintSeven(value) {
  const minutes = daysOf(value).map(Math.round), sum = total(minutes), more = sum - (value.last || 0);
  setText($('large').querySelector('h1'), inWords(sum));
  setText($('change'), (more < 0 ? '−' : '+') + inWords(Math.abs(more)));
  $('change').classList.toggle('less', more < 0);
  $('change').hidden = !value.last || !more;
  paintBars($('large').querySelector('.days'), value, minutes, chosen);
  const isDay = chosen >= 0, parts = isDay ? partsOf(value, minutes)[chosen] : [];
  $('one').hidden = !isDay;
  const rows = isDay ? [...parts].sort((a, b) => b[1] - a[1]).map(([place, many]) => [place, value.names[place] ? value.names[place][0] : null, many]) : value.names.map(([name, many], place) => [place, name, many]), others = sum - total(value.names.map(([, many]) => many));
  if (!isDay && others > 0) rows.push([8, null, others]);
  render($('names').firstChild, rows, () => (rows.length ? rows.map(([place, name, many]) => el('div', { class: 'name' }, el('i', { class: 'c' + place }), el('span', { class: 'clip' }, name ? plain(name) : name === '' ? say('Without a name') : say('Everything else')), el('b', {}, inWords(many))))
    : el('p', {}, isDay ? say('Nothing on this day') : say('Nothing in these days'))));
  if (!isDay) return;
  const [title, long] = $('one').querySelectorAll('b');
  setText(title, chosen === 6 ? say('Today') : dayName(chosen, 'long'));
  setText(long, inWords(minutes[chosen]));
  const sessions = lately(value, value.sessions)[chosen] || [], first = Math.min(...sessions.map(([from]) => from)), last = Math.max(...sessions.map(([, to]) => to));
  const [from, to] = TICKS.find(([from, to]) => from * 60 <= first && last <= to * 60) || TICKS[3], part = (many) => Math.round(many / (to - from) / 60 * 1e4) / 100 + '%';
  render($('line'), [sessions, from], () => sessions.map(([start, end, place]) => el('i', { class: 'c' + Math.min(place, 8), style: { left: part(start - from * 60), width: part(end - start) } })));
  render($('hours'), [from, to], () => [0, 1, 2, 3, 4].map((i) => el('span', {}, atHour(from + (to - from) / 4 * i))));
}

/** A column for each week, from Monday to Sunday, and the month above whose first day it is. */
function paintTwelve(value) {
  const today = whichDay(6), rest = (7 - today.getDay()) % 7, days = value.weeks.slice(rest), goal = value.goal || 0, most = goal || Math.max(60, ...days);
  setText($('all'), Math.round(total(days) / 60) + 'h');
  render($('grid'), [days, goal], () => days.map((many) => { const level = many ? Math.max(1, Math.min(5, Math.floor(many / most * 5))) : 0; return el('i', { 'data-level': level }); }));
  render($('months'), +today, () => {
    const found = days.map((_, i) => [new Date(today.getFullYear(), today.getMonth(), today.getDate() - days.length + 1 + i), Math.floor(i / 7)]).filter(([day], i) => !i || day.getDate() === 1);
    if (found.length > 1 && found[1][1] < 3) found.shift();
    return found.map(([day, column]) => el('span', { class: column > WEEKS - 3 ? 'end' : null, style: { '--at': column / WEEKS } }, day.toLocaleDateString(LOCALE || 'en', { month: 'long' })));
  });
  const { facts } = value, card = (large, text, ...more) => el('div', { class: 'card' }, el('b', {}, large, ...more), el('p', {}, text));
  const half = (text) => el('small', {}, text);
  render($('facts'), [facts, goal, days], () => {
    if (!facts) return card(say('{} of {} days', value.weeks.filter(Boolean).length, ENOUGH), say('then there are three facts about you here'));
    const { streak, longest, hours: [from, to] } = facts, same = ampm(from) === ampm(to);
    const hours = goal % 60 ? say('longest run at your {}', inWords(goal)) : goal === 60 ? say('longest run at your hour') : goal ? say('longest run at your {} hours', goal / 60) : say('longest run, one after the other');
    const when = CONFIG.clock24 ? [say('{} to {}', from, to)] : say('{} to {}', twelve(from) + (same ? '' : ampm(from)), twelve(to) + ampm(to)).split(/( [AP]M)/).map((text, i) => (i % 2 ? half(text) : text));
    return [streak > 0 && card(streak === 1 ? say('1 day') : say('{} days', streak), hours), card(inWords(longest), say('longest without a break')), card('', say('when you get most done'), ...when)].filter(Boolean);
  });
}

/** 0 is the page as it is, 1 your week and 2 twelve weeks. */
function show(next) {
  const { weeks } = current();
  view = next > 1 && !weeks ? 0 : next;
  if (!view) chosen = -1;
  refresh();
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
  if (on) { view = 0; chosen = -1; }
  $('watch').classList.toggle('on', on);
  for (const [name, at] of [['deeper', view > 0], ['at-week', view === 1], ['at-weeks', view === 2]]) $('watch').classList.toggle(name, at);
  $('watch').classList.toggle('over', value.state === 'over');
  $('begin').classList.toggle('ended', !!last);
  if (last) {
    setText($('kept').querySelector('b'), last.minutes ? say('{} kept', inWords(last.minutes)) : say('Under a minute'));
    setText($('kept').querySelector('p'), last.minutes ? plain(last.name) : say('Not kept'));
  }
  if (value.state === 'over') return paintOver(value);
  if (on) return paintTime(value);
  if (view === 1) return paintSeven(value);
  if (view === 2) return paintTwelve(value);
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
onVisible((on) => { $('watch').classList.toggle('seen', on); if (!on) { view = 0; chosen = -1; } });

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
  week() { if (told) show(1); },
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

// a tap on a bar shows that day, one beside it goes further, and from the last one back. So does a finger to the side
pressable($('stats'), '.day, .card', { tap(node) {
  if (performance.now() - changed < CALM) return;
  if (!node.dataset.day) return show(view === 1 ? 2 : 0);
  chosen = Number(node.dataset.day) === chosen ? -1 : Number(node.dataset.day);
  refresh();
} });
{
  let from = null;
  const beside = (step) => PAGES[(PAGES.indexOf(PAGE) + step + PAGES.length) % PAGES.length];
  $('stats').addEventListener('touchstart', ({ touches }) => { from = touches.length === 1 ? touches[0] : null; }, { passive: true });
  $('stats').addEventListener('touchend', ({ changedTouches: [{ screenX, screenY }] }) => {
    const dx = from ? screenX - from.screenX : 0, step = dx < 0 ? 1 : -1;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(screenY - from.screenY) * 1.3) return;
    if (step > 0 && (view === 2 || !current().weeks)) openPage(beside(1));      // nothing comes after them but the next page
    else show(view + step);
  }, { passive: true });
}
