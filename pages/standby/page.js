// Standby: the clock, what is next, and a card that turns by itself. Opens when the Mac locks.

// ---- cards with pages. The next page always waits right of the current one and the last one left of it, so a
// drag goes round without an end.

function pagedCard(card, onTurn) {
  const sheets = Array.from(card.querySelectorAll('.sheet')), count = sheets.length;
  const dots = el('div', { class: 'dots' }, sheets.map(() => el('i')));
  let index = 0, start = null, dx = 0, axis = '', fade = 0, tidying = 0;
  if (count > 1) card.append(dots);

  const place = (i, x) => { sheets[i].classList.remove('away'); sheets[i].style.transform = 'translateX(' + x + 'px)'; };
  const tidy = () => sheets.forEach((sheet, i) => sheet.classList.toggle('away', i !== index));
  const step = (by) => (index + by + count) % count;
  const showDots = () => {
    card.classList.add('show-dots');
    clearTimeout(fade);
    fade = setTimeout(() => card.classList.remove('show-dots'), 1400);
  };
  const setIndex = (i) => {
    index = i;
    Array.from(dots.children).forEach((dot, k) => dot.classList.toggle('on', k === i));
  };
  const settled = () => { clearTimeout(tidying); tidying = setTimeout(tidy, 480); };
  setIndex(0);
  tidy();

  card.addEventListener('pointerdown', (event) => { start = count > 1 ? { x: event.clientX, y: event.clientY } : null; dx = 0; axis = ''; });
  card.addEventListener('pointermove', (event) => {
    if (!start) return;
    dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) > 10) {
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'x') { clearTimeout(tidying); tidy(); card.classList.add('dragging'); card.setPointerCapture(event.pointerId); }
    }
    if (axis !== 'x') return;
    showDots();
    const width = card.clientWidth;
    if (count > 2) sheets[step(dx < 0 ? -1 : 1)].classList.add('away');
    place(index, dx);
    place(step(dx < 0 ? 1 : -1), dx + (dx < 0 ? width : -width));
  });
  const end = () => {
    if (!start) return;
    start = null;
    if (axis !== 'x') return;
    const width = card.clientWidth, side = dx < 0 ? 1 : -1, other = step(side), turned = Math.abs(dx) > width * .18;
    void card.offsetWidth;
    card.classList.remove('dragging');
    place(index, turned ? -side * width : 0);
    place(other, turned ? 0 : side * width);
    if (turned) { setIndex(other); if (onTurn) onTurn(other, true); }
    settled();
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);

  return {
    get index() { return index; },
    /** Turns by itself: a slow cross-fade, which draws less attention than a slide. */
    fadeTo(next) {
      if (start || next === index) return;
      const before = sheets[index], after = sheets[next];
      card.classList.add('dragging');
      place(next, 0);
      after.style.opacity = 0;
      void after.offsetWidth;
      before.style.transition = after.style.transition = 'opacity 1.2s ease';
      before.style.opacity = 0;
      after.style.opacity = 1;
      setIndex(next);
      setTimeout(() => {
        tidy();
        before.style.transition = after.style.transition = before.style.opacity = after.style.opacity = '';
        card.classList.remove('dragging');
      }, 1250);
      if (onTurn) onTurn(next, false);
    },
  };
}

// ---- clock

function paintClock() {
  const now = new Date(), start = dayStart(now), part = (now - start) / DAY;
  const hours = CONFIG.clock24 ? pad(now.getHours()) : now.getHours() % 12 || 12;
  setText($('time'), hours + ':' + pad(now.getMinutes()));
  setText($('date').firstChild, now.toLocaleDateString(LOCALE, { weekday: 'long' }));
  setText($('date').lastChild, now.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }));
  setText($('day-percent'), Math.round(part * 100) + '%');
  setText($('day-left'), say('{} left', shortTime(DAY - (now - start))));
  fill($('day-bar'), part);
  paintNext();
}

/** The page stands still for hours, so it moves a few pixels every other minute: no line stays on the same spot. */
const DRIFT = [[0, 0], [2, 1], [4, 0], [3, -2], [1, -4], [-1, -2], [-3, -3], [-4, 0], [-2, 2], [0, 4], [2, 3], [1, 1]];
function drift() {
  const [x, y] = DRIFT[Math.floor(Date.now() / 120e3) % DRIFT.length];
  $('standby').style.transform = 'translate(' + x + 'px, ' + y + 'px)';
}

// ---- quote

const quotes = CONFIG.quotes;
let quoteAt = quotes.length ? Math.floor(Math.random() * quotes.length) : 0;

function fitQuote() {
  let size = .44;
  const box = $('quote'), root = document.documentElement;
  do {
    root.style.setProperty('--quote-size', size + 'rem');
    size -= .02;
  } while (size > .24 && $('quote-text').offsetHeight + $('quote-by').offsetHeight > box.clientHeight * .82);
}

function nextQuote(first) {
  if (!quotes.length) return;
  $('quote').classList.add('changing');
  setTimeout(() => {
    const [text, by] = quotes[quoteAt];
    quoteAt = (quoteAt + 1) % quotes.length;
    setText($('quote-text'), '“' + text + '”');
    setText($('quote-by'), by);
    fitQuote();
    $('quote').classList.remove('changing');
  }, first === true ? 0 : 800);
}

// ---- the card that turns: a quote for ten minutes, then the weather and the progress rings for one each.
// While music plays it stays on the song.

const QUOTE = 0, WEATHER = 1;
const STAY = [10 * 60e3, 60e3, 60e3];
let turnAt = 0, weatherKnown = false, music = false;
const stay = (index, extra) => { turnAt = Date.now() + STAY[index] + (extra || 0); };

const extras = pagedCard($('extras'), (index, byHand) => {
  stay(index, byHand ? 10e3 : 0);
  if (index === QUOTE && !music) nextQuote();
});

function turnCard() {
  if (Date.now() < turnAt) return;
  if (music) return extras.fadeTo(QUOTE);
  let next = (extras.index + 1) % STAY.length;
  if (next === WEATHER && !weatherKnown) next++;
  extras.fadeTo(next);
}

pressable($('extras'), '#quote', { tap: () => (music ? openPage('music') : nextQuote()) });

// ---- the song: shown while music plays and for a minute after a pause. A video is not music.

let media = null, readAt = 0, isMusic = false, playedAt = 0;

function paintMusic() {
  const now = Date.now(), live = !!(media && media.title);
  if (live && isMusic && media.playing) playedAt = now;
  if (!live) playedAt = 0;
  const show = live && now - playedAt < (media.playing ? 5000 : 60e3);
  if (show !== music) {
    music = show;
    $('extras').classList.toggle('has-music', music);
    stay(extras.index);
    if (music && extras.index !== QUOTE) extras.fadeTo(QUOTE);
  }
  if (!music) return;
  const length = media.durMs || 0;
  const at = Math.min((media.posMs || 0) + (media.playing ? Math.max(0, now - readAt) * (media.playbackRate || 1) : 0), length || Infinity);
  setText($('song-title'), media.title);
  setText($('song-artist'), media.artist || '');
  setText($('song-now'), media.playing ? minSec(at) : say('Paused'));
  setText($('song-left'), length ? '-' + minSec(length - at) : '');
  fill($('song-bar'), length ? at / length : 0);
}

panel.on('state', (state) => {
  if (!state) return;
  media = state.media || null;
  readAt = Date.now() - ((media && media.ageMs) || 0);
});
onPush('music', (value) => { isMusic = value === true; });
onPush('cover', (address) => {
  const ok = /^(data:image\/|https:)/.test(address);
  $('cover').style.backgroundImage = ok ? 'url("' + address + '")' : '';
  $('cover').classList.toggle('filled', ok);
});

// ---- weather, from PhoneBox's own weather setting

const SKY = {
  sun: '<circle cx="12" cy="12" r="4.200" fill="#ffd60a"/><g stroke="#ffd60a" stroke-width="1.800" stroke-linecap="round"><path d="M12 2.500v2.200M12 19.300v2.200M2.500 12h2.200M19.300 12h2.200M5.300 5.300l1.600 1.600M17.100 17.100l1.600 1.600M5.300 18.700l1.600-1.600M17.100 6.900l1.600-1.600"/></g>',
  moon: '<path fill="currentColor" d="M20 14.300A8.500 8.500 0 0 1 9.700 4a8.500 8.500 0 1 0 10.300 10.300z"/>',
  cloud: '<path fill="currentColor" d="M7 18.500h10.300a4 4 0 0 0 .5-7.950A5.800 5.800 0 0 0 6.700 9.700 4.450 4.450 0 0 0 7 18.500z"/>',
  'part-sun': '<circle cx="9" cy="8.500" r="3.600" fill="#ffd60a"/><path fill="currentColor" d="M8 19.500h9.500a3.600 3.600 0 0 0 .5-7.150 5 5 0 0 0-9.500-.85A4 4 0 0 0 8 19.500z"/>',
  'part-moon': '<path fill="currentColor" opacity=".8" d="M14 7.800A4.800 4.800 0 0 1 8.200 2.500a4.900 4.900 0 1 0 5.800 5.300z"/><path fill="currentColor" d="M8 20h9.500a3.600 3.600 0 0 0 .5-7.150 5 5 0 0 0-9.500-.85A4 4 0 0 0 8 20z"/>',
  rain: '<path fill="currentColor" d="M7 15h10.300a4 4 0 0 0 .5-7.950A5.800 5.800 0 0 0 6.700 6.200 4.450 4.450 0 0 0 7 15z"/><path stroke="#64d2ff" stroke-width="1.800" stroke-linecap="round" d="M8 18l-1 2.500M12 18l-1 2.500M16 18l-1 2.500"/>',
  snow: '<path fill="currentColor" d="M7 15h10.300a4 4 0 0 0 .5-7.950A5.800 5.800 0 0 0 6.700 6.200 4.450 4.450 0 0 0 7 15z"/><g fill="currentColor"><circle cx="8" cy="19" r="1"/><circle cx="12" cy="20.500" r="1"/><circle cx="16" cy="19" r="1"/></g>',
  fog: '<path stroke="currentColor" stroke-width="1.800" stroke-linecap="round" d="M4 9h16M6 13h12M4 17h16"/>',
  storm: '<path fill="currentColor" d="M7 14h10.300a4 4 0 0 0 .5-7.950A5.800 5.800 0 0 0 6.700 5.200 4.450 4.450 0 0 0 7 14z"/><path fill="#ffd60a" d="M12.500 14.500L10 19h2.500l-1 3.500L15 17.500h-2.500l1-3z"/>',
};

/** WMO weather codes, as Open-Meteo gives them: a picture and a word. */
function sky(code, day) {
  if (code === 0) return [day ? 'sun' : 'moon', say('Clear')];
  if (code <= 2) return [day ? 'part-sun' : 'part-moon', say('Partly cloudy')];
  if (code === 3) return ['cloud', say('Cloudy')];
  if (code <= 48) return ['fog', say('Fog')];
  if (code >= 95) return ['storm', say('Thunderstorm')];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', say('Snow')];
  return ['rain', code >= 80 ? say('Showers') : code <= 57 ? say('Drizzle') : say('Rain')];
}

function skyPicture(name) {
  const holder = document.createElement('template');
  holder.innerHTML = '<svg class="sky" viewBox="0 0 24 24" fill="none">' + SKY[name] + '</svg>';
  return holder.content.firstChild;
}
const degrees = (celsius) => temperature(celsius, CONFIG.fahrenheit);

panel.on('weather', (value) => {
  const data = value && (value.current ? value : value.data);
  if (!data || !data.current) return;
  weatherKnown = true;
  const { current, daily, hourly } = data, [picture, word] = sky(current.weather_code, current.is_day);
  render($('weather-chip'), [picture, word, degrees(current.temperature_2m)], () => [skyPicture(picture), degrees(current.temperature_2m), el('em', {}, word)]);
  $('weather-chip').hidden = false;
  $('weather').className = $('weather').className.replace(/ (night|grey)\b/g, '') + (!current.is_day ? ' night' : current.weather_code >= 3 ? ' grey' : '');
  render($('weather-now'), [picture, word, degrees(current.temperature_2m)], () => [skyPicture(picture), el('b', {}, degrees(current.temperature_2m)), word]);
  if (daily && daily.temperature_2m_max) setText($('weather-range'), degrees(daily.temperature_2m_max[0]) + ' / ' + degrees(daily.temperature_2m_min[0]));
  if (!hourly || !hourly.time) return;
  const first = Math.max(0, hourly.time.findIndex((time) => new Date(time) > Date.now() - HOUR));
  const hours = [2, 4, 6, 8, 10, 12].map((k) => first + k).filter((i) => i < hourly.time.length).map((i) => {
    const hour = new Date(hourly.time[i]).getHours();
    return [CONFIG.clock24 ? pad(hour) + ':00' : (hour % 12 || 12) + (hour < 12 ? ' AM' : ' PM'), sky(hourly.weather_code[i], hourly.is_day ? hourly.is_day[i] : true)[0], degrees(hourly.temperature_2m[i])];
  });
  render($('hours'), hours, () => hours.map(([hour, name, temperature]) => el('div', {}, el('span', {}, hour), skyPicture(name), el('span', {}, temperature))));
});

// ---- how far the day, week, month and year are

function paintProgress() {
  const now = new Date(), year = now.getFullYear(), day = (now - dayStart(now)) / DAY, weekday = (now.getDay() + 6) % 7;
  const monthDays = new Date(year, now.getMonth() + 1, 0).getDate(), yearStart = new Date(year, 0, 1), yearEnd = new Date(year + 1, 0, 1);
  const parts = [
    [say('Day'), day, 'var(--yellow)', say('{} left', shortTime(DAY * (1 - day)))],
    [say('Week'), (weekday + day) / 7, 'var(--cyan)', say('Day {} of 7', weekday + 1)],
    [say('Month'), (now.getDate() - 1 + day) / monthDays, 'var(--green)', monthDays - now.getDate() === 1 ? say('1 day left') : say('{} days left', monthDays - now.getDate())],
    [say('Year'), (now - yearStart) / (yearEnd - yearStart), 'var(--red)', say('Day {}', daysBetween(yearStart, now) + 1)],
  ].map(([name, part, tint, words]) => [name, Math.round(part * 100), tint, words]);
  render($('progress'), parts, () => parts.map(([name, percent, tint, words]) => {
    const holder = document.createElement('template');
    holder.innerHTML = '<svg viewBox="0 0 38 38"><circle cx="19" cy="19" r="15.900"/><circle cx="19" cy="19" r="15.900" pathLength="100" stroke-dasharray="' + Number(percent) + ' 100"/></svg>';
    return el('div', { class: 'part', style: { '--tint': tint } }, holder.content.firstChild, el('b', {}, percent + '%'), el('h2', {}, name), el('p', {}, words));
  }));
}

// ---- calendar: { calendars: [names], events: [{ n, title, start, end, allDay, colour, calendar, join }] }.
// `join` is the name of the call service; the link itself stays on the Mac.

let meetings = { calendars: [], events: [] }, calendarsShown = null;
const SOON = 15 * 60e3;

function dayTitle(time) {
  const days = daysBetween(Date.now(), time);
  return days <= 0 ? say('Today') : days === 1 ? say('Tomorrow') : new Date(time).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'short' });
}

function eventNode(event, now) {
  const live = !event.allDay && event.start <= now;
  const when = event.allDay ? say('All day') : live ? say('Now, until {}', clockTime(event.end)) : clockTime(event.start) + ' – ' + clockTime(event.end);
  return el('div', { class: 'event' + (live ? ' now' : ''), 'data-n': event.join ? event.n : null },
    el('i', { style: { background: event.colour } }),
    el('div', {}, el('h3', { class: 'clip' }, event.title || say('Busy')), el('p', {}, when)),
    event.join ? el('div', { class: 'join' + (live || event.start - now < SOON ? ' soon' : '') }, glyph('video'), event.join) : null);
}

function monthNode() {
  const now = new Date(), year = now.getFullYear(), month = now.getMonth();
  const first = (new Date(year, month, 1).getDay() + 6) % 7, days = new Date(year, month + 1, 0).getDate();
  const names = [1, 2, 3, 4, 5, 6, 7].map((day) => new Date(2024, 0, day).toLocaleDateString(LOCALE, { weekday: 'narrow' }));
  return el('div', { class: 'month' },
    names.map((name) => el('b', {}, name)),
    Array.from({ length: first }, () => el('span')),
    Array.from({ length: days }, (_, i) => el('span', { class: i + 1 === now.getDate() ? 'now' : (first + i) % 7 > 4 ? 'rest' : null }, i + 1)));
}

/** One sheet for each calendar group; without any, the month. */
function buildCalendars(names) {
  const card = $('calendars').firstElementChild.cloneNode(false);   // a new card: pagedCard's listeners go with the old one
  const sheet = (title, name, body) => el('div', { class: 'sheet', 'data-calendar': name }, el('header', {}, el('b', {}, title), name), body);
  card.append(...(names.length
    ? names.map((name) => sheet(say('Up next'), name, el('div', { class: 'events scroll' })))
    : [sheet(new Date().toLocaleDateString(LOCALE, { month: 'long' }), String(new Date().getFullYear()), monthNode())]));
  $('calendars').textContent = '';
  $('calendars').append(card);
  pagedCard(card);
}

function paintMeetings() {
  const names = CONFIG.meetings ? meetings.calendars : [], now = Date.now();
  const shown = JSON.stringify(names.length ? names : dayStart(now));   // the month changes with the day only
  if (shown !== calendarsShown) {
    calendarsShown = shown;
    buildCalendars(names);
  }
  const ahead = CONFIG.meetings ? meetings.events.filter((event) => event.end > now) : [];
  document.querySelectorAll('#calendars .events').forEach((list) => {
    const events = ahead.filter((event) => event.calendar === list.parentElement.dataset.calendar);
    render(list, [events, dayStart(now), events.map((event) => event.start - now < SOON), events.map((event) => event.start <= now)], () => {
      if (!events.length) return [el('div', { class: 'empty' }, say('Nothing coming up'))];
      let title = '';
      return events.flatMap((event) => {
        const heading = dayTitle(event.start), changed = heading !== title;
        title = heading;
        return [changed ? el('h2', {}, heading) : '', eventNode(event, now)];
      });
    });
  });
  const live = ahead.find((event) => !event.allDay && event.start <= now);
  $('clock').classList.toggle('in-meeting', !!live);
  if (live) {
    setText($('meeting-name'), live.title || say('Busy'));
    setText($('meeting-left'), say('{} left', shortTime(live.end - now)));
    fill($('meeting-bar'), (now - live.start) / (live.end - live.start));
  }
}

function paintNext() {
  const now = Date.now(), chip = $('next-chip');
  const next = meetings.events.find((event) => !event.allDay && event.start > now);
  chip.hidden = !next || !CONFIG.meetings;
  if (next) render(chip, [next.title, shortTime(next.start - now)], () => [glyph('clock'), el('span', { class: 'clip' }, next.title || say('Busy')), el('em', {}, say('in {}', shortTime(next.start - now)))]);
}

onPush('meetings', (value) => { if (value && value.events) { meetings = value; paintMeetings(); paintNext(); } });
pressable($('calendars'), '.event[data-n]', { tap: (node) => run('join', Number(node.dataset.n)) });

// ---- start

nextQuote(true);
stay(QUOTE);
onVisible((on) => { if (on) { stay(extras.index); fitQuote(); } });   // before it was seen, it may have had no size to fit
whileVisible(60000, drift);
let minute = 0;
whileVisible(1000, () => {
  const now = Math.floor(Date.now() / 60e3);
  if (now !== minute) { minute = now; paintClock(); }
  paintMusic();
  turnCard();
});
whileVisible(30000, () => { paintMeetings(); paintProgress(); });
addEventListener('resize', fitQuote);
if (document.fonts) document.fonts.ready.then(fitQuote);
