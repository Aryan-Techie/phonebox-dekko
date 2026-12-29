// The stopwatch and the timer: how long somebody really worked. The computer keeps the time and says since when it runs; the page counts from
// there, so nothing is lost when the phone was off. A tap shows at once what it will do, and what the computer says to it counts.
// One rule holds everywhere: a tap starts, and never asks first. What it is for can be said before, while it runs or at its end. A hold means another time.

const MINUTE = 60e3;
const ANSWER = 6000;      // ms until it is plain that none comes
const CALM = 600;         // ms after a change in which a tap means nothing: the second half of a quick double one
const KEPT = 8000;        // ms the end can be taken back here,
const ASKS = 15000;       // and as many while it asks what it was for
const TICK = 6000;        // ms a tick waits for its Undo, as on Tasks
const NEAR = 3000;        // ms from a tap to the moment the computer hears of it, at most
const SURE = 1500;        // ms after the last of several quick taps, when what the computer says is about all of them

const FIVE = 5 * MINUTE;  // what "+5 min" adds, and how long a break is

const NOTHING = { state: 'idle', name: '', task: 0, since: 0, before: 0, length: 0, choice: 0, days: [0, 0, 0, 0, 0, 0, 0], names: [], undo: null };
let told = null;          // what the computer said last
let guess = null;         // what a tap makes of it, until the answer is in
let ended = null;         // { before: what ran until Finish was tapped, until }
let picking = null;       // { item, minutes }: the ruler is open, for one of the names or for nothing
let waiting = null;       // { name: whether it is for what is there already, heard, timer }: a window is open on the computer for a new name
let listed = null;        // the list of all names is open: 'start', or 'name' for what runs or is over
let tick = null;          // { n, timer, sent }: a task that is ticked off at zero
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
function paintKind(value) {
  const { choice, rest } = value, last = lastLength(value), left = rest ? rest - macNow() : 0;
  for (const node of $('kinds').children) node.classList.toggle('on', (node.dataset.kind === 'timer') === choice > 0);
  $('begin').classList.toggle('timed', choice > 0);
  $('begin').classList.toggle('picks', !!picking);
  $('rest').classList.toggle('show', left > 0);
  if (left > 0) setText($('rest').querySelector('b'), minSec(Math.ceil(left / 1000) * 1000));
  const custom = value.custom || 0, many = CONFIG.lengths.length + 1, across = many < 4 ? many : Math.ceil(many / 2);
  $('tiles').style.gridTemplate = 'repeat(' + Math.ceil(many / across) + ', minmax(0, 1fr)) / repeat(' + across + ', minmax(0, 1fr))';
  const tile = (props, minutes, ...inside) => el('div', Object.assign({ class: 'tile' + (minutes === last ? ' last' : '') + (props.id && many % across ? ' wide' : ''), 'data-minutes': minutes || null }, props), ...inside);
  render($('tiles'), [CONFIG.lengths, custom, last], () => [
    ...CONFIG.lengths.map((minutes) => tile({}, minutes, el('b', {}, String(minutes)), el('small', {}, say('min')))),
    custom ? tile({ id: 'custom' }, custom, el('b', {}, String(custom)), el('small', {}, say('Hold to change'))) : tile({ id: 'custom' }, 0, glyph('dial'), el('small', {}, say('Custom'))),
  ]);
}
const lastLength = ({ choice, timed }) => choice || timed || (CONFIG.lengths.includes(25) ? 25 : CONFIG.lengths[0]);

/** The user's own names. They come with everything else the computer says, because they change while the page is there. */
const ownNames = (value) => value.own || CONFIG.names;
const MOST = 50;      // as many as config.py takes

/** What it can be for: [{ kind, n, name, minutes it had last }]. First the one from last time, then what is due today, then the user's
 * own names, and what is in the inbox if they want that. */
function reasons(value) {
  if (value.line === false) return [];
  const day = isoDay(new Date()), times = value.times || [], here = CONFIG.tasks && tasks, seen = new Set();
  const task = ({ n, text }) => ({ kind: 'task', n, name: plain(text) });
  const all = [
    ...(here && value.tasks !== false ? tasks.today.filter((one) => one.due && dayOf(one.due) <= day).map(task) : []),
    ...ownNames(value).map((name, i) => ({ kind: 'name', n: i + 1, name })),
    ...(here && value.inbox ? tasks.inbox.map(task) : []),
  ].filter((one) => !(one.kind === 'name' && seen.has(one.name)) && !seen.has(one.kind + one.n) && seen.add(one.name) && seen.add(one.kind + one.n));
  for (const one of all) one.minutes = (times.find(([name]) => name === one.name) || [])[1] || 0;
  const last = times.length ? all.findIndex(({ name }) => name === times[0][0]) : -1;
  return last > 0 ? [all[last], ...all.slice(0, last), ...all.slice(last + 1)] : all;
}

/** At most three of them as chips, each of them whole, and a last one: three dots for the list of all, or, where these are all, a new one.
 * `minutes`: what a tap on one without a time of its own starts, 0 for none to show. */
const FEW = 3, LEAST = 3;      // LEAST: rem. A name gets shorter, but not shorter than this
function paintNames(node, all, minutes = 0, canAdd = all.length > 0) {
  const stamp = JSON.stringify([all, minutes, node.clientWidth, canAdd]);
  if (node.dekkoNames === stamp) return;
  const chip = (one) => el('div', { class: 'chip', 'data-for': one.kind + ':' + one.n }, el('span', { class: 'clip' }, one.name), minutes > 0 && el('em', {}, String(one.minutes || minutes)));
  const dots = el('div', { class: 'chip all' }, glyph('more')), more = el('div', { class: 'chip new' }, glyph('plus'), say('New'));
  node.dekkoNames = node.clientWidth || !(all.length || canAdd) ? stamp : '';      // out of sight it has no width: then once more
  node.textContent = '';
  node.append(...all.slice(0, FEW).map(chip), all.length > FEW ? dots : canAdd ? more : '');
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), chips = () => [...node.querySelectorAll('.chip:not(.all):not(.new)')];
  // as many as have room for a few letters each. Short ones are whole, and those that are long share what is left
  const natural = chips().map((one) => Math.ceil(one.getBoundingClientRect().width) + 1), gap = .16 * rem;      // half a px too few would shorten a name
  for (let many = natural.length; node.clientWidth && many > 0; many--) {
    const listed = many < natural.length || dots.parentNode, last = listed ? dots.offsetWidth || 1.1 * rem : more.offsetWidth, room = node.clientWidth - last - gap * (many - (last ? 0 : 1));
    let left = room;
    const widths = natural.slice(0, many).map((width, i) => [width, i]).sort(([a], [b]) => a - b).map(([width, i], k) => { const mine = Math.min(width, left / (many - k)); left -= mine; return [i, mine]; });
    if (many > 1 && widths.some(([i, mine]) => mine < Math.min(natural[i], LEAST * rem) - .5)) continue;
    chips().slice(many).forEach((one) => one.remove());
    if (listed && !dots.parentNode) { more.remove(); node.append(dots); }
    widths.forEach(([i, mine]) => { chips()[i].style.width = Math.floor(mine * 100) / 100 + 'px'; });
    break;
  }
}

/** Any other length: a ruler, minute by minute. A finger throws it, and it comes to rest on one. */
const RULER = 240;
const ruler = $('ruler'), perMinute = () => ruler.firstChild.getBoundingClientRect().width;      // not a whole number of px
function openRuler(item, minutes) {
  picking = { item, minutes };
  setText($('pick-for'), item ? item.name : '');
  render(ruler, Math.max(RULER, minutes), () => Array.from({ length: Math.max(RULER, minutes) }, (_, i) => el('i', { class: (i + 1) % 5 ? null : 'five' }, (i + 1) % 15 === 0 && el('u', {}, String(i + 1)))));
  setText($('many'), minutes);
  refresh();
  ruler.scrollLeft = (minutes - 1) * perMinute();
}
ruler.addEventListener('scroll', () => {
  if (!picking || !perMinute()) return;
  picking.minutes = clamp(Math.round(ruler.scrollLeft / perMinute()) + 1, 1, ruler.children.length);
  setText($('many'), picking.minutes);
}, { passive: true });
onShape(() => { if (picking) ruler.scrollLeft = (picking.minutes - 1) * perMinute(); });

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

const VIEWS = [['seven', say('Week|view')], ['twelve', say('12 weeks')], ['year', say('Year|view')]];
/** As many as the computer knows. */
const viewsOf = (value) => (!value.weeks ? 1 : !value.year ? 2 : 3);

function paintViews(value) {
  const many = viewsOf(value);
  $('views').classList.toggle('none', many < 2);
  render($('views'), many, () => VIEWS.slice(0, many).map(([, name], i) => el('div', { 'data-view': i + 1 }, name)));
  VIEWS.forEach(([id], i) => {
    $(id).classList.toggle('at', view === i + 1);
    $(id).classList.toggle('past', view > i + 1);
    if ($('views').children[i]) $('views').children[i].classList.toggle('on', view === i + 1);
  });
  [paintSeven, paintTwelve, paintYear][view - 1](value);
}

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
  render($('stretches'), [sessions, from], () => sessions.map(([start, end, place]) => el('i', { class: 'c' + Math.min(place, 8), style: { left: part(start - from * 60), width: part(end - start) } })));
  render($('hours'), [from, to], () => [0, 1, 2, 3, 4].map((i) => el('span', {}, atHour(from + (to - from) / 4 * i))));
}

/** The days of a list that ends today, beginning with a Monday: [day, minutes]. */
function sinceMonday(list) {
  const today = whichDay(6), rest = (7 - today.getDay()) % 7, days = list.slice(rest);
  return days.map((many, i) => [new Date(today.getFullYear(), today.getMonth(), today.getDate() - days.length + 1 + i), many]);
}

/** A field for each day, the greener the closer to the goal or to the longest day. */
const cells = (days, most) => days.map(([, many]) => el('i', { 'data-level': many ? clamp(Math.floor(many / most * 5), 1, 5) : 0 }));

/** The months, each over the column its first day is in. One that has no room before the next is left out. */
function months(days, columns, month) {
  const found = days.map(([day], i) => [day, Math.floor(i / 7)]).filter(([day], i) => !i || day.getDate() === 1), least = 3;
  if (found.length > 1 && found[1][1] < least) found.shift();
  return found.map(([day, column]) => el('span', { class: column > columns - least ? 'end' : null, style: { '--at': column / columns } }, day.toLocaleDateString(LOCALE || 'en', { month })));
}

const mostOf = (days, goal) => goal || Math.max(60, ...days.map(([, many]) => many));
const hoursOf = (days) => Math.round(total(days.map(([, many]) => many)) / 60) + 'h';

function paintTwelve(value) {
  const days = sinceMonday(value.weeks), goal = value.goal || 0;
  setText($('far-sum'), hoursOf(days));
  render($('grid'), [value.weeks, goal, +whichDay(6)], () => cells(days, mostOf(days, goal)));
  render($('twelve').querySelector('.months'), +whichDay(6), () => months(days, WEEKS, 'long'));
  render($('facts'), [value.facts, goal, value.weeks], () => factsOf(value.facts, value.weeks, goal).map(([large, text, more = '']) => el('div', { class: 'card' + more }, el('b', {}, large), el('p', {}, text))));
}

/** In two halves, side by side or, on a screen that stands, one above the other. */
function paintYear(value) {
  const days = sinceMonday(value.year), goal = value.goal || 0, columns = Math.ceil(days.length / 7), first = Math.ceil(columns / 2), node = $('year');
  setText(node.querySelector('h1'), hoursOf(days));
  render(node.querySelector('.facts'), [value.yearFacts, goal, value.year], () => factsOf(value.yearFacts, value.year, goal).map(([large, text, more = '']) => el('div', { class: 'fact' + more }, el('b', {}, large), el('p', {}, text))));
  render(node.querySelector('.halves'), [value.year, goal, +whichDay(6)], () => [[days.slice(0, first * 7), first], [days.slice(first * 7), columns - first]].map(([part, wide]) => el('div', { class: 'half', style: { width: wide / columns * 100 + '%' } },
    el('div', { class: 'cells', style: { 'grid-template-columns': 'repeat(' + wide + ', minmax(0, 1fr))' } }, cells(part, mostOf(days, goal))), el('div', { class: 'months' }, months(part, wide, 'short')))));
}

/** What a time says about somebody: [large, small, a class of its own]. */
function factsOf(facts, days, goal) {
  if (!facts) return [[say('{} of {} days', days.filter(Boolean).length, ENOUGH), say('then there are three facts about you here')]];
  const { streak, longest, hours: [from, to] } = facts, same = ampm(from) === ampm(to);
  const run = goal % 60 ? say('longest run at your {}', inWords(goal)) : goal === 60 ? say('longest run at your hour') : goal ? say('longest run at your {} hours', goal / 60) : say('longest run, one after the other');
  const when = CONFIG.clock24 ? [say('{} to {}', from, to)] : say('{} to {}', twelve(from) + (same ? '' : ampm(from)), twelve(to) + ampm(to)).split(/( [AP]M)/).map((text, i) => (i % 2 ? el('small', {}, text) : text));
  return [streak > 0 && [streak === 1 ? say('1 day') : say('{} days', streak), run, ' run'], [inWords(longest), say('longest without a break')], [when, say('when you get most done')]].filter(Boolean);
}

/** 0 is the page as it is, 1 your week, 2 twelve weeks and 3 the year. */
function show(next) {
  view = next > viewsOf(current()) ? 0 : next;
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
  const why = runs ? '' : value.state === 'away' ? say('Paused, the computer is locked') : say('Paused|stopwatch'), all = reasons(value), open = all.length > 0 && !value.name;
  render($('what'), [value.name, why, all.length > 0], () => [runs ? el('i') : glyph('pause'), el('span', { class: 'clip' }, value.name ? plain(value.name) : why || (all.length ? say('What for?') : say('Running'))),
    value.name && all.length ? rightGlyph() : '', value.name && why ? el('small', {}, why) : ''].filter(Boolean));
  $('what').classList.toggle('asks', open);
  paintNames($('for'), open ? all : []);
  const today = inWords(daysOf(value)[6]);
  render($('today'), today, () => [say('Today') + ' ', el('b', {}, today)]);
  $('running').classList.toggle('timed', length > 0);
  setText($('ends'), length && runs ? say('ends {}', clockTime(macNow() + left)) : '');
  fill($('way').firstChild, length ? 1 - left / length : 0);
  render($('hold'), runs, () => [glyph(runs ? 'pause' : 'play'), runs ? say('Pause') : say('Go on')]);
}

const rightGlyph = () => { const node = glyph('right'); node.classList.add('right'); return node; };

/** At zero. What it was is kept, and nothing after it counts until somebody says so. */
function paintOver(value) {
  const box = $('over'), minutes = Math.round(value.before / MINUTE);
  const all = value.name ? [] : reasons(value), isTask = value.task > 0 && ((tick && tick.n === value.task) || [...(tasks ? tasks.today : []), ...(tasks ? tasks.inbox : [])].some(({ n }) => n === value.task));
  setText(box.querySelector('p span'), value.name ? plain(value.name) : say('Time is up'));
  setText(box.querySelector('h1'), minutes === 1 ? say('1 minute') : say('{} minutes', minutes));
  setText(box.querySelector('h1 + p'), all.length ? say('kept. What was it for?') : say('kept. Today is {} now.', inWords(daysOf(value)[6])));
  paintNames(box.querySelector('.names'), all);
  const now = !tick || tick.n !== value.task ? '' : tick.sent ? 'sent' : 'waits';
  $('tick').classList.toggle('show', isTask);
  $('tick').classList.toggle('sent', now === 'sent');
  render($('tick'), now, () => [glyph(now ? 'check' : 'done'), now === 'sent' ? say('Ticked off') : now ? say('Undo') : say('Tick the task off')]);
  setText($('again'), say('{} again', value.asked || minutes));
}

// ---- what is on the screen

function paint() {
  const value = current(), on = isOn(value);
  if (on || (ended && performance.now() > ended.until)) ended = null;
  const last = ended && value.undo, as = last ? 'kept' : value.state;
  if (as !== shownAs) { shownAs = as; changed = performance.now(); }
  if (on) { view = 0; chosen = -1; picking = null; }
  $('watch').classList.toggle('on', on);
  $('watch').classList.toggle('deeper', view > 0);
  $('watch').classList.toggle('over', value.state === 'over');
  $('begin').classList.toggle('ended', !!last);
  if (last) {
    setText($('kept').querySelector('b'), last.minutes ? say('{} kept', inWords(last.minutes)) : say('Under a minute'));
    setText($('kept').querySelector('p'), !last.minutes ? say('Not kept') : last.name ? plain(last.name) : ended.asks ? say('What was it for?') : '');
  }
  const asks = !!last && last.minutes > 0 && !last.name && ended.asks;
  if (last && last.name && !ended.before.name) ended.before = Object.assign({}, ended.before, { name: last.name });      // typed on the computer: Undo keeps it
  if (asks && !ended.longer) {
    Object.assign(ended, { longer: true, until: performance.now() + ASKS });
    setTimeout(refresh, ASKS + 50);
  }
  $('begin').classList.toggle('asks', asks);
  paintNames($('kept').querySelector('.names'), asks ? reasons(value) : []);
  if (value.state === 'over') return paintOver(value);
  if (on) return paintTime(value);
  paintSettings(value);
  if (view) return paintViews(value);
  const all = reasons(value);
  paintKind(value);
  $('line').classList.toggle('show', value.line !== false);
  $('line').classList.toggle('empty', !all.length);
  paintNames($('line').firstElementChild, all, value.choice > 0 ? lastLength(value) : 0, value.line !== false);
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
onVisible((on) => {
  $('watch').classList.toggle('seen', on);
  if (on) return;
  view = 0;
  chosen = -1;
  picking = null;
  closeSheets();
  sendTick();
});
addEventListener('pagehide', () => sendTick());

/** PhoneBox turns to its first page when nobody has touched the phone for a while. Not away from an open session: the page says
 * that somebody is there, with the message PhoneBox's own bridge sends for a touch. It counts only for the page on the screen. */
whileVisible(5000, () => { if ((isOn(current()) || waiting) && !sheets.isOpen()) parent.postMessage({ phonebox: 'touch' }, '*'); });

onPush('tasks', (value) => { if (value && value.today) { tasks = value; refresh(); } });
onPush('stopwatch', (value) => {
  if (!value || !value.days) return;
  const { state, since, before } = current(), near = (a, b) => Math.abs(a - b) < NEAR;
  if (value.state === state && near(value.since, since) && near(value.before, before)) value = Object.assign({}, value, { since, before });      // the seconds on the screen do not jump for the time it took
  told = value;
  heardOf(value);
  if (guess && guess.state === value.state) {
    const believe = () => { guess = null; clearTimeout(answer); refresh(); }, same = (key) => (guess[key] || 0) === (value[key] || 0), lastName = ({ undo }) => (undo ? undo.name : '');
    clearTimeout(settling);
    if (['length', 'choice', 'name', 'goal', 'sound', 'line', 'tasks', 'inbox'].every(same) && (guess.own || []).length === (value.own || []).length && lastName(guess) === lastName(value)) believe();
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

/** Starts, for one of `reasons` or for nothing, and with 0 minutes as a stopwatch. */
function begin(item, minutes) {
  const { timed } = current(), next = { state: 'running', name: item ? item.name : '', task: item && item.kind === 'task' ? item.n : 0, since: macNow(), before: 0, length: minutes * MINUTE, asked: minutes, choice: minutes, timed: minutes || timed, rest: null, undo: null };
  picking = null;
  closeSheets();
  if (item) change(item.kind === 'task' ? 'task' : 'named', item.n * 1000 + minutes, next);
  else change(minutes ? 'timer' : 'start', minutes, next);
}

/** Says what it is for: what runs, what is at zero, or what was just finished. */
function nameIt(item) {
  const value = current(), name = item.kind === 'none' ? '' : item.name, task = item.kind === 'task' ? item.n : 0;
  if (ended && value.undo) {
    ended = { before: Object.assign({}, ended.before, { name, task }), until: performance.now() + KEPT, asks: false };
    setTimeout(refresh, KEPT + 50);
    return change('for-' + (task ? 'task' : 'name'), item.n, { undo: Object.assign({}, value.undo, { name }) });
  }
  change('for-' + (item.kind === 'name' ? 'name' : 'task'), item.n, { name, task });
}
const itemOf = (node) => { const [kind, n] = node.dataset.for.split(':'); return reasons(current()).find((one) => one.kind === kind && one.n === Number(n)) || { kind: 'none', n: 0, name: '' }; };

const choose = (minutes) => change('length', minutes, { choice: minutes, timed: minutes || current().timed });
const soFar = (value) => ({ days: daysOf(value), day: isoDay(new Date(macNow())) });

const TAPS = {
  start() { begin(null, 0); },
  finish() {
    const before = current(), kept = elapsed(before) >= MINUTE;
    ended = { before, until: performance.now() + KEPT, asks: !before.name && reasons(before).length > 0 };
    setTimeout(refresh, KEPT + 50);
    change('finish', undefined, Object.assign({ state: 'idle', name: '', task: 0, since: 0, before: 0, length: 0, undo: { name: before.name, minutes: kept ? Math.round(elapsed(before) / MINUTE) : 0 } }, kept ? soFar(before) : {}));
  },
  done() { TAPS.finish(); },
  onward() { change('resume', undefined, { state: 'running', since: macNow(), length: 0 }); },
  more() { const value = current(); change('more', undefined, Object.assign({ length: value.length + FIVE }, value.state === 'over' ? { state: 'running', since: macNow() } : {})); },
  again() { const value = current(); change('again', undefined, { state: 'running', since: macNow(), before: 0, length: value.asked * MINUTE }); },
  break() { change('break', undefined, Object.assign({ state: 'idle', name: '', task: 0, since: 0, before: 0, length: 0, rest: macNow() + FIVE }, soFar(current()))); },
  undo() { change('undo', undefined, ended.before); },
  kept() { ended = null; refresh(); },
  hold() {
    const value = current();
    if (value.state === 'running') change('pause', undefined, Object.assign({ state: 'paused', since: 0, before: elapsed(value) }, soFar(value)));
    else change('resume', undefined, { state: 'running', since: macNow() });
  },
  digits() { TAPS.hold(); },
  week() { if (told) show(1); },
  what() { if (reasons(current()).length) openAll('name'); },
  cancel() { picking = null; refresh(); },
  go() { begin(picking.item, picking.minutes); },
  tick() {
    if (tick && tick.sent) return;
    const undo = tick, n = current().task;
    if (tick) clearTimeout(tick.timer);
    tick = undo ? null : { n, timer: setTimeout(() => sendTick(), TICK), sent: false };
    refresh();
  },
};

/** Off the screen nobody can take it back, so it goes out at once. */
function sendTick() {
  if (!tick || tick.sent) return;
  clearTimeout(tick.timer);
  tick.sent = true;
  run('task-done', tick.n);
  refresh();
}

const calm = () => performance.now() - changed >= CALM;
pressable($('watch'), '#start, #kept, #undo, #for .chip, #kept .chip, #over .chip, #week, #digits, .button, #what, .dots, #kinds div', { tap(node) {
  if (node.classList.contains('dots')) return $('set').classList.add('show');
  if (node.id !== 'tick' && !calm()) return;
  const { kind } = node.dataset;
  if (node.classList.contains('all')) openAll('name');
  else if (node.classList.contains('new')) openNew(true);
  else if (node.classList.contains('chip')) nameIt(itemOf(node));
  else if (kind) {
    picking = null;
    if ((kind === 'timer') !== current().choice > 0) choose(kind === 'timer' ? lastLength(current()) : 0);
    else refresh();
  } else TAPS[node.id]();
} });

// these know a hold as well: another time
pressable($('begin'), '.tile, #line .chip', {
  tap(node) {
    if (!calm()) return;
    if (node.classList.contains('all')) return openAll('start');
    if (node.classList.contains('new')) return openNew(false);
    const item = node.dataset.for ? itemOf(node) : null, minutes = Number(node.dataset.minutes), last = lastLength(current());
    if (item) begin(item, current().choice > 0 ? item.minutes || last : 0);
    else if (minutes) begin(null, minutes);
    else openRuler(null, last);
  },
  hold(node) {
    if (!calm()) return false;
    if (node.classList.contains('all')) return openAll('start');
    if (node.classList.contains('new')) return openNew(false);
    if (node.dataset.for) openLengths(itemOf(node));
    else openRuler(null, Number(node.dataset.minutes) || lastLength(current()));
  },
});

// ---- the list of all names

function openAll(what) {
  const value = current(), start = what === 'start', name = value.name || (ended && ended.before.name) || '', last = lastLength(value), all = reasons(value);
  listed = what;
  if (ended) ended.until = Infinity;      // nobody has to hurry with a list
  setText($('all').querySelector('h2'), start ? say('Start for') : say('What for?'));
  const list = $('all').querySelector('.choices');
  list.textContent = '';
  list.append(...[...all, ...(!start && name ? [{ kind: 'none', n: 0, name: say('Nothing|for') }] : [])].map((one) => el('div', { class: 'choice' + (!start && one.name === name ? ' on' : ''), 'data-for': one.kind + ':' + one.n },
    el('span', { class: 'words' }, one.name), start && value.choice > 0 && el('em', {}, String(one.minutes || last)))), el('div', { class: 'choice new' }, glyph('plus'), el('span', { class: 'words' }, say('New'))));
  list.scrollTop = 0;
  $('all').classList.add('show');
}
function closeAll() {
  listed = null;
  $('all').classList.remove('show');
  if (!ended || ended.until !== Infinity || waiting) return;
  ended.until = performance.now() + KEPT;
  setTimeout(refresh, KEPT + 50);
}
pressable($('all'), '.choice, #all', {
  tap(node, event) {
    if (node === $('all') && event.target.closest('.sheet')) return;
    if (node.classList.contains('new')) {
      const isName = listed === 'name';
      closeAll();
      return openNew(isName);
    }
    const item = node === $('all') ? null : itemOf(node), start = listed === 'start', { choice } = current();
    closeAll();
    if (item && start) begin(item, choice > 0 ? item.minutes || lastLength(current()) : 0);
    else if (item) nameIt(item);
  },
  hold(node) {
    if (node === $('all') || node.classList.contains('new') || listed !== 'start') return false;
    const item = itemOf(node);
    closeAll();
    openLengths(item);
  },
});

// ---- a new name. It is typed on the computer, in a small window: there is the better keyboard, and the phone goes on sending only numbers

const WHY = {
  '': [say('Type it on your computer'), ''],
  locked: [say('Your computer is locked'), say('Unlock it first, then tap New once more.')],
  nowhere: [say('Add it in dekko settings'), say('There is no program for a small window on your computer.')],
};
/** `isName`: it is for what runs or is over, and not for something that starts now. */
function openNew(isName) {
  const value = current();
  if (ownNames(value).length >= MOST) return showPopup({ kind: 'note', badge: 'alert', title: say('The list is full'), text: say('Hold a name to remove it') });
  waiting = { name: isName, heard: false, before: value.opened, timer: setTimeout(() => { closeNew(); showPopup({ kind: 'note', badge: 'alert', title: say('No answer'), text: say('The computer did not hear that') }); }, ANSWER) };
  if (ended) ended.until = Infinity;
  if (isName) run('stopwatch-for-new');
  else run('stopwatch-new', value.choice > 0 ? lastLength(value) : 0);
  paintNew('');
  $('wait').classList.add('show');
}
function paintNew(why) {
  const [title, words] = WHY[why] || WHY[''], node = $('wait');
  setText(node.querySelector('h2'), title);
  setText(node.querySelector('p'), words || (waiting.name ? say('A small window is open there. The time goes on.') : say('A small window is open there. Enter starts it.')));
  setText(node.querySelector('.button'), why ? say('OK') : say('Cancel'));
}
/** The computer says that its window is open, why it is not, or that it is closed: that one may be the first thing the phone hears. */
function heardOf({ asking, opened }) {
  if (!waiting) return;
  if (asking) {
    waiting.heard = true;
    clearTimeout(waiting.timer);
    paintNew(asking.why);
  } else if (waiting.heard || opened !== waiting.before) closeNew();
}
function closeNew() {
  if (!waiting) return;
  clearTimeout(waiting.timer);
  waiting = null;
  $('wait').classList.remove('show');
  closeAll();
}
pressable($('wait'), '.button, #wait', { tap(node, event) {
  if (!waiting || (node === $('wait') && event.target.closest('.sheet'))) return;
  run('stopwatch-cancel-new');
  closeNew();
} });

// ---- a hold on a name: another time for it, or away with it

let asked = null;
function openLengths(item) {
  const last = item.minutes || lastLength(current());
  asked = item;
  setText($('ask').querySelector('h2'), item.name);
  render($('ask').querySelector('.choices'), [CONFIG.lengths, last], () => [...CONFIG.lengths.map((minutes) => el('div', { class: 'choice' + (minutes === last ? ' on' : ''), 'data-minutes': minutes }, String(minutes))), el('div', { class: 'choice' }, glyph('dial'))]);
  setText($('remove'), item.kind === 'name' ? say('Remove from the list') : '');
  $('ask').classList.add('show');
}
pressable($('ask'), '.choice, #remove, #ask', { tap(node, event) {
  if (node === $('ask') && event.target.closest('.sheet')) return;
  if (node === $('remove')) {
    const sure = say('Tap again');
    if (node.textContent !== sure) {
      node.textContent = sure;
      return setTimeout(() => { if (node.textContent === sure) node.textContent = say('Remove from the list'); }, 3000);
    }
    change('forget', asked.n, { own: ownNames(current()).filter((_, i) => i !== asked.n - 1) });
    return $('ask').classList.remove('show');
  }
  const { minutes } = node.dataset;
  $('ask').classList.remove('show');
  if (minutes) begin(asked, Number(minutes));
  else if (node !== $('ask')) openRuler(asked, asked.minutes || lastLength(current()));
} });

// ---- the settings somebody wants at hand. They are written into the same file as those in `dekko settings`

function closeSheets() {
  for (const id of ['ask', 'set']) $(id).classList.remove('show');
  closeNew();
  closeAll();
}

function paintSettings(value) {
  const hours = Math.round((value.goal || 0) / 60);
  setText($('goal'), !hours ? say('None') : hours === 1 ? say('1 hour') : say('{} hours', hours));
  for (const [name, on] of [['sound', value.sound !== false], ['line', value.line !== false], ['tasks', value.tasks !== false], ['inbox', !!value.inbox]]) {
    const node = $('set').querySelector('[data-set="' + name + '"]');
    node.classList.toggle('on', on);
    node.hidden = (name === 'tasks' || name === 'inbox') && (!CONFIG.tasks || value.line === false);
  }
}
pressable($('set'), '#less, #higher, [data-set], #set', { tap(node, event) {
  const { set } = node.dataset, value = current();
  if (set) return change(set, node.classList.contains('on') ? 0 : 1, { [set]: !node.classList.contains('on') });
  if (node === $('set')) { if (!event.target.closest('.sheet')) closeSheets(); return; }
  const now = Math.round((value.goal || 0) / 60), hours = clamp(now + (node.id === 'less' ? -1 : 1), 0, 24);
  if (hours !== now) change('goal', hours, { goal: hours * 60 });
} });

// a tap on a bar shows that day, and one on the switch another view. So does a finger to the side
pressable($('stats'), '.day, #views div, #back', { tap(node) {
  if (performance.now() - changed < CALM) return;
  if (!node.dataset.day) return show(Number(node.dataset.view) || 0);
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
    if (step > 0 && view === viewsOf(current())) openPage(beside(1));      // nothing comes after them but the next page
    else show(view + step);
  }, { passive: true });
}
