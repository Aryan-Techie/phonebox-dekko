// The island: the one shape at the upper edge of every page. In it are the song that plays, the time of the stopwatch (ticker.js)
// and a microphone or camera in use (live.js), in this order. Each is a part with a tap of its own, there while it has the class "show", and
// larger for a moment while it has "open".

const island = (() => {
  const node = el('div', { id: 'island', class: 'hang' }), parts = [];
  document.body.append(node);
  let before = '', tell = () => {};
  return {
    /** `place`: where it stands, counted from the left. */
    add(part, place) { part.style.order = place; parts[place] = part; node.append(part); },
    /** Calls fn(true or false) when it comes or goes. For layers.js: it hangs over Controls and Standby too. */
    onShow(fn) { tell = fn; },
    /** A part calls this once it has changed. What was in it last stays in it while it goes. */
    arrange() {
      const shown = parts.filter((part) => part.classList.contains('show')), open = [...shown].reverse().find((part) => part.classList.contains('open'));      // the light goes first, then the time
      document.body.classList.toggle('room', shown.some(({ id }) => id === 'song') && ['stopwatch', 'tasks', 'agents'].includes(PAGE));      // their headings are where it hangs
      if (node.classList.contains('show') !== shown.length > 0) tell(shown.length > 0);
      if (!shown.length) return node.classList.remove('show');
      parts.forEach((part) => {
        for (const [name, on] of [['in', shown.includes(part)], ['first', part === shown[0]], ['last', part === shown[shown.length - 1]]]) part.classList.toggle(name, on);
      });
      const was = node.classList.contains('show'), now = open ? open.id : '';
      node.className = ['hang show', ...shown.map(({ id }) => 'has-' + id), shown.length === 1 && 'only-' + shown[0].id, now && 'open-' + now,
        ...['muted', 'over'].filter((name) => shown.some((part) => part.classList.contains(name)))].filter(Boolean).join(' ');
      if (was && now !== before && visible) node.animate([{ transform: 'translate(-50%, 0) ' + (now ? 'scale(.72, .6)' : 'scale(1.16, 1.3)') }, { transform: 'translate(-50%, 0)' }], { duration: 420, easing: 'cubic-bezier(.2, .9, .25, 1.2)' });
      before = now;
    },
  };
})();

// ---- the song. A tap pauses it or goes on, a hold opens Music. Its bars are drawn: the phone does not hear the computer

let songBeside = () => {};      // for beside.js: a tablet may have Music in its other half
if (CONFIG.island && PAGE !== 'music') {
  const STAYS = 5 * 60e3;      // ms it stays after a pause, to go on with
  const LATE = 5000;           // ms until all the computer says about a song fits together again
  const NAMED = 4000;          // ms a new song says its name
  const COVER = 1500;          // ms that waits for its cover
  // The bars change together and in steps. Each step makes the phone draw the whole screen: smooth ones take ten times as much
  const LIVELY = 125, CALM = 400;      // ms from one to the next, and while nobody has touched the phone for a while
  const THERE = 30e3;                  // ms

  const art = el('span', { class: 'art' }), title = el('b', { class: 'clip' }), artist = el('small', { class: 'clip' }), bars = [2.6, 3.4, 2.9, 3.9, 2.3].map((pace) => [el('i'), pace]);
  const song = el('div', { id: 'song', role: 'status' }, art, el('span', { class: 'words' }, title, artist), el('span', { class: 'bars' }, bars.map(([bar]) => bar)));
  island.add(song, 0);

  let media = null, isMusic = false, pausedAt = 0, sureAt = -LATE, flipUntil = 0, elsewhere = false;
  let known = '', cover = false, waiting = 0, speaking = 0;

  let moves = false, touched = 0;
  const dance = whileVisible(HOUR, () => {
    const now = performance.now();
    for (const [bar, pace] of bars) bar.style.transform = moves ? 'scaleY(' + (.24 + .76 * Math.abs(Math.sin(now / 1000 * pace + pace * 7))).toFixed(2) + ')' : '';
    return !moves ? 0 : now - touched < THERE ? LIVELY : CALM;
  });
  const somebody = () => { const calm = performance.now() - touched > THERE; touched = performance.now(); if (calm && visible) dance(); };
  document.addEventListener('pointerdown', somebody, true);

  const plays = () => !!media && (Date.now() < flipUntil ? !media.playing : media.playing === true);

  function paint() {
    const now = Date.now(), playing = plays();
    if (media && media.title && (playing ? isMusic : pausedAt > 0 && macNow() - pausedAt < STAYS)) sureAt = now;
    const shown = !elsewhere && now - sureAt < LATE;
    if (shown && media && media.title) {
      setText(title, media.title);
      setText(artist, media.artist || '');
    }
    song.classList.toggle('plays', playing);
    if (moves !== (playing && shown)) { moves = !moves; if (visible) dance(); }
    render(art, [cover, playing], () => (playing ? cover ? [] : glyph('music') : glyph('play')));
    if (shown === song.classList.contains('show')) return;
    song.classList.toggle('show', shown);
    if (!shown) song.classList.remove('open');
    island.arrange();
  }

  /** Says the name, unless a call is on: then nothing moves that is not about it. */
  function speak() {
    clearTimeout(waiting);
    waiting = 0;
    if (!visible || !plays() || !song.classList.contains('show') || document.querySelector('#live.show')) return;
    song.classList.add('open');
    island.arrange();
    clearTimeout(speaking);
    speaking = setTimeout(() => { song.classList.remove('open'); island.arrange(); }, NAMED);
  }

  panel.on('state', (state) => {
    if (!state) return;
    const before = media;
    media = state.media || null;
    if (!before || !media || before.playing !== media.playing) flipUntil = 0;
    paint();
    const name = media && media.title ? media.title + '|' + (media.artist || '') : '';
    if (!name || name === known) return;
    if (known && visible) { clearTimeout(waiting); waiting = setTimeout(speak, COVER); }
    known = name;
  });
  onPush('music', (value) => { isMusic = value === true; paint(); });
  onPush('paused', (at) => { pausedAt = Number(at) || 0; paint(); });
  onVisible((on) => { if (on) { touched = performance.now(); paint(); } });
  songBeside = (on) => { elsewhere = on; paint(); };

  let wanted = '';
  onPush('cover', (address) => {
    wanted = /^(data:image\/|https:)/.test(address) ? address : '';
    const put = (image) => {
      cover = !!image;
      art.style.backgroundImage = image ? 'url("' + image.src + '")' : '';
      song.style.setProperty('--tone', toneOf(image));
      paint();
      if (waiting) speak();
    };
    if (!wanted) return put(null);
    const image = new Image(), mine = wanted;
    image.onload = () => { if (mine === wanted) put(image); };
    image.src = mine;
  });

  /** The strongest colour of a cover, as light as it has to be on black. White for one from another address: nobody may look into that. */
  function toneOf(image) {
    const white = [255, 255, 255], strength = (spot) => Math.max(...spot) - Math.min(...spot);
    let best = white;
    try { if (image) best = spotsOf(image).reduce((one, other) => (strength(other) > strength(one) ? other : one)); } catch (_) { /* not ours to read */ }
    for (let share = 0; share < 1; share += .1) if (contrast(mix(best, white, share), [0, 0, 0]) >= 8) return rgb(mix(best, white, share));
    return rgb(white);
  }

  pressable(document.body, '#song', {
    tap() {
      run('play-here');
      if (!media) return;
      flipUntil = plays() === media.playing ? Date.now() + 2500 : 0;
      paint();
    },
    hold() { sheets.leaveFor(() => openPage('music')); },
  });
}
