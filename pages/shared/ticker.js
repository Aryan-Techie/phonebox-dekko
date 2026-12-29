// The time of the stopwatch, or what is left of a timer or a break, in the island of every other page. It changes once a
// minute, so that it does not pull the eye. At zero it opens in green and says so. A tap opens the stopwatch.

/** ms that somebody worked in this session, without the pauses. */
const elapsed = (value) => value.before + (value.state === 'running' ? Math.max(0, macNow() - value.since) : 0);

if (PAGE !== 'stopwatch') {
  const RINGS = 30e3;      // ms it says in large letters that the time is up
  const MINUTE = 60e3, BREAK = 5 * MINUTE;

  const ticker = el('div', { id: 'ticker', role: 'status' });
  island.add(ticker, 1);
  // zero: when what counts down is over, or was. The computer says it only as long as it runs
  let value = null, zero = 0, breaks = false;

  /** The small text, a check once it is over, and until then a slice of a circle for what is left of `whole`. */
  const small = (over, left, whole, words) => [over ? glyph('check') : el('span', { class: 'slice', style: { '--left': Math.round(left / whole * 100) / 100 } }), el('b', {}, words)];
  const large = (title, text) => [glyph('check'), el('span', { class: 'words' }, el('b', {}, title), text && el('small', { class: 'clip' }, text))];

  /** What there is to say: { key, build, over, open, next: ms until it is something else }. Null for nothing. */
  function now() {
    if (!value) return null;
    const { state, length, name } = value, stands = state === 'paused' || state === 'away', idle = state === 'idle';
    if (idle && !breaks) return null;
    const left = idle ? zero - macNow() : length - elapsed(value), over = state === 'over' || ((idle || length > 0) && left <= 0);
    const loud = zero ? zero + RINGS - macNow() : 0, open = over && loud > 0;
    if (idle && over) return open ? { key: 'rested', build: () => large(say('Break is over')), over, open, next: loud } : null;
    if (over) {
      const minutes = Math.round(length / MINUTE), words = minutes === 1 ? say('1 minute') : say('{} minutes', minutes);
      return open ? { key: ['up', name, minutes], build: () => large(say('Time is up'), [name, words].filter(Boolean).join(' · ')), over, open, next: loud }
        : { key: ['over', minutes], build: () => small(true, 0, length, shortTime(length)), over };
    }
    const down = idle || length > 0, time = down ? left : elapsed(value), minutes = down ? Math.ceil(time / MINUTE) : Math.floor(time / MINUTE), words = shortTime(minutes * MINUTE);
    return {
      key: [state, minutes, length], stands,
      build: () => (stands || !down ? [glyph(stands ? 'pause' : 'timer'), el('b', {}, words)] : small(false, minutes * MINUTE, idle ? BREAK : length, idle ? say('Break') + ' ' + words : words)),
      next: stands ? 0 : down ? time - (minutes - 1) * MINUTE : (minutes + 1) * MINUTE - time,
    };
  }

  const paint = () => {
    const shown = now();
    if (shown) render(ticker, shown.key, shown.build);
    for (const [name, on] of [['stands', shown && shown.stands], ['over', shown && shown.over], ['open', shown && shown.open], ['show', shown]]) ticker.classList.toggle(name, !!on);
    island.arrange();
    return shown ? shown.next : 0;
  };
  const goOn = whileVisible(HOUR, paint);
  onPush('stopwatch', (told) => {
    value = told && told.days ? told : null;
    const { state = 'idle', rest } = value || {};
    breaks = state === 'idle' && (!!rest || breaks);      // over, it is still one for as long as this is said
    if (state === 'running' && value.length) zero = value.since + value.length - value.before;
    else if (breaks) zero = rest || zero;
    else if (state !== 'over') zero = 0;
    if (visible) goOn(); else paint();
  });

  pressable(document.body, '#ticker', { tap() { sheets.leaveFor(() => openPage('stopwatch')); } });
}
