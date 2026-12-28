// The time of the stopwatch at the upper edge of every other page, as long as something runs. It changes once a minute, so that
// it does not pull the eye. A tap opens the stopwatch.

/** ms that somebody worked in this session, without the pauses. */
const elapsed = (value) => value.before + (value.state === 'running' ? Math.max(0, macNow() - value.since) : 0);

if (PAGE !== 'stopwatch') {
  const ticker = el('div', { id: 'ticker', class: 'hang', role: 'status' });
  document.body.append(ticker);
  let value = null;

  const paint = () => {
    const runs = !!value && value.state === 'running', time = value ? elapsed(value) : 0, minutes = Math.floor(time / 60e3) * 60e3;
    if (value) render(ticker, [runs, minutes], () => [glyph(runs ? 'timer' : 'pause'), el('b', {}, shortTime(minutes))]);
    ticker.classList.toggle('stands', !runs);
    ticker.classList.toggle('show', !!value);
    document.body.classList.toggle('ticks', !!value);      // the red light goes to the side (live.css)
    return runs ? minutes + 60e3 - time : 0;
  };
  const goOn = whileVisible(HOUR, paint);
  onPush('stopwatch', (now) => {
    value = now && now.days && now.state !== 'idle' ? now : null;
    if (visible) goOn(); else paint();
  });

  pressable(document.body, '#ticker', { tap() { sheets.leaveFor(() => openPage('stopwatch')); } });
}
