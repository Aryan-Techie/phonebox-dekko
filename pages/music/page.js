// Music: the cover, its colours, the controls and, when asked for, the lyrics in time with the song.

let media = null;        // PhoneBox's last reading
let readAt = 0;          // when that position was true
let scrub = null;        // where the finger is on the progress bar, in ms
let flipUntil = 0;       // after a tap on play, show the new state until the Mac confirms it
let seekUntil = 0;       // after a jump, believe it and not a reading from before the player moved
let goOn = () => {};     // paints the time now, and finds out anew when it has to be painted next
// Does it stand? Of a tablet the page has only one half when Tasks is in the other, and that stands while the tablet lies.
const isUpright = () => stands() !== (!layer && !!CONFIG.beside && isTablet());

const isPlaying = () => (Date.now() < flipUntil ? !media.playing : media.playing);

function songPosition() {
  if (!media) return 0;
  if (scrub != null) return scrub;
  const passed = media.playing ? Math.max(0, Date.now() - readAt) * (media.playbackRate || 1) : 0;      // never less than nothing: the phone's clock may be set back
  return Math.min((media.posMs || 0) + passed, media.durMs || Infinity);
}

// ---- song

function paintSong() {
  const idle = !media || !media.title;
  document.body.classList.toggle('idle', idle);
  if (idle) return;
  setText($('title'), media.title);
  setText($('artist'), media.artist || '');
  const playing = isPlaying();
  document.body.classList.toggle('paused', !playing);
  render($('play'), playing, () => glyph(playing ? 'pause' : 'play'));
  loadLyrics();
  paintTime();
}

function paintTime() {
  if (!media || !media.title) return;
  const now = songPosition(), length = media.durMs || 0;
  const shown = scrub == null ? Math.floor(now / 1000) * 1000 : now;      // bar and times move together, once a second: every move makes the phone draw
  fill($('played'), length ? shown / length : 0);
  setText($('elapsed'), minSec(shown));
  setText($('left'), length ? '-' + minSec(length - shown) : '');
  followSong(now);
}

panel.on('state', (state) => {
  if (!state) return;
  const before = media, at = songPosition();
  media = state.media || null;
  if (media) {
    readAt = Date.now() - (media.ageMs || 0);
    if (Date.now() < seekUntil && before && before.title === media.title && Math.abs(songPosition() - at) > 1500) {
      media = Object.assign({}, media, { posMs: at });
      readAt = Date.now();
    }
    if (!before || before.playing !== media.playing || before.title !== media.title) {
      flipUntil = 0;
      goOn();
    }
  }
  if (state.audio) {
    $('volume').classList.toggle('muted', !!state.audio.muted);
    volume.set(state.audio.volume);
  }
  if (visible) paintSong();
});
onVisible((on) => { if (on) { paintSong(); followSong(songPosition(), true); } });

pressable($('keys'), '.key', {
  tap(node) {
    if (node.id !== 'play') return runAfter('seek', node.id);      // else the next song would start where the finger left this one
    run('play');
    if (!media) return;
    flipUntil = isPlaying() === media.playing ? Date.now() + 2500 : 0;
    paintSong();
  },
});

function seekTo(at) {
  media.posMs = Math.round(at);
  readAt = Date.now();
  seekUntil = readAt + 2500;
  run('seek', media.posMs);
  goOn();
}

// ---- the progress bar: a tap jumps there, a drag moves the song from where it is

{
  const bar = $('seek');
  let start = null;
  bar.addEventListener('pointerdown', (event) => {
    if (!media || !media.durMs || media.canSeek === false) return;
    start = { x: event.clientX, at: songPosition(), title: media.title };
    bar.setPointerCapture(event.pointerId);
  });
  bar.addEventListener('pointermove', (event) => {
    if (!start || (scrub == null && Math.abs(event.clientX - start.x) < 6)) return;
    if (scrub == null) start.x = event.clientX;
    bar.classList.add('drag');
    scrub = clamp(start.at + (event.clientX - start.x) / bar.clientWidth * media.durMs, 0, media.durMs - 1000);
    paintTime();
  });
  const end = (event) => {
    if (!start) return;
    const { left, width } = bar.getBoundingClientRect(), lifted = event.type === 'pointerup' && media && media.title === start.title;   // not in the next song
    const at = scrub != null ? scrub : clamp((event.clientX - left) / width, 0, 1) * (media ? media.durMs : 0);
    start = scrub = null;
    bar.classList.remove('drag');
    if (lifted) seekTo(at);
    paintTime();
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
}

// ---- cover: the Mac sends it as a picture, square and small enough for a push

let coverAddress = '', cover = null;

/** The picture drawn at one size after the other. */
function resized(image, ...sizes) {
  return sizes.reduce((from, size) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(from, 0, 0, size, size);
    return canvas;
  }, image);
}

function paintBackdrop(image) {
  const canvas = $('backdrop'), context = canvas.getContext('2d');
  [canvas.width, canvas.height] = isUpright() ? [54, 96] : [96, 54];      // this also empties it
  if (!image) {
    if (!BEHIND) return;
    context.fillStyle = 'rgba(0, 0, 0, .5)';      // PhoneBox's picture is there instead, and darker than on other pages: more of the words here are grey
    context.fillRect(0, 0, canvas.width, canvas.height);
    return fadeOut(context, canvas.width, canvas.height);
  }
  const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight) * 1.25;
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  // Not with a canvas filter, which Safari does not have: tiny and then large again is as soft.
  context.drawImage(resized(image, 96, 48, 24, 12, 24, 48), (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  for (const [globalCompositeOperation, globalAlpha, fillStyle] of [['saturation', .45, '#f00'], ['source-over', .48, '#000']]) {      // stronger colours, half the light
    Object.assign(context, { globalCompositeOperation, globalAlpha, fillStyle }).fillRect(0, 0, canvas.width, canvas.height);
  }
  // Darkened yellow turns olive. Half of the cover's average colour over everything keeps the hues together.
  context.globalCompositeOperation = 'color';
  context.globalAlpha = .6;
  context.drawImage(resized(image, 96, 48, 24, 12, 6, 3, 1), 0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  if (BEHIND) fadeOut(context, canvas.width, canvas.height);
}

/** PhoneBox's picture is behind the page, and alone in the strip below it: the cover ends softly there, with what #shade is elsewhere already on it. */
function fadeOut(context, width, height) {
  const lay = (operation, x, y, from, to) => {
    const black = context.createLinearGradient(0, 0, x, y);
    for (const [at, alpha] of [from, to]) black.addColorStop(at, 'rgba(0, 0, 0, ' + alpha + ')');
    Object.assign(context, { globalCompositeOperation: operation, fillStyle: black }).fillRect(0, 0, width, height);
  };
  if (isUpright()) lay('source-over', 0, height, [0, .1], [1, .5]);
  else {
    lay('source-over', 0, height, [.72, 0], [1, .7]);
    lay('source-over', width, 0, [0, .15], [1, .45]);
  }
  lay('destination-out', 0, height, [isUpright() ? .95 : .9, 0], [1 - .5 / height, 1]);      // nothing is left in the last row
}

onPush('cover', (address) => {
  coverAddress = /^(data:image\/|https:)/.test(address) ? address : '';
  if (!coverAddress) {
    $('cover').style.backgroundImage = '';
    paintBackdrop(cover = null);
    return;
  }
  const image = new Image(), wanted = coverAddress;
  image.onload = () => {
    if (wanted !== coverAddress) return;   // the song changed while this one loaded
    $('cover').style.backgroundImage = 'url("' + wanted + '")';
    paintBackdrop(cover = image);
  };
  image.src = wanted;
});
function takeShape() {
  document.documentElement.classList.toggle('upright', isUpright());
  paintBackdrop(cover);
}
onShape(takeShape);

// ---- volume

const volume = volumeSlider($('volume'), {
  travel: () => (isUpright() ? $('track').clientWidth : $('half').clientHeight * .6),
  sideways: isUpright,
  paint(level) {
    $('level').style.setProperty('--level', level / 100);
    setText($('percent'), level + '%');
  },
});
$('mute').append(glyph('speaker'));
pressable($('volume'), '#mute', { tap: () => runAfter('volume', 'mute') });

// ---- lyrics from LRCLIB, asked for only while they are open. With times they follow the song line by line;
// without them the lines are spread over its length.

const LEAD = 250;            // ms a line comes early, about what a glance takes
const FOLLOW_AT = .36;       // the sung line rests this far down
const BACK_TO_SONG = 4000;   // ms after a drag until the lines follow again

let lyricsOpen = false, lyricsFor = '', lines = null, active = -1, freeUntil = 0;
const lyricsKnown = new Map();
const LYRICS_WAIT = 10000;   // ms for an answer
const LYRICS_AGAIN = 30000;  // ms until a song whose lyrics did not come is asked for again
const MOST_LINES = 1500;
let stopAsking = () => {};

/** "Song (Official Video)" is "Song". */
const songName = (text) => String(text || '')
  .replace(/\s*[([][^)\]]*(official|video|audio|lyric|visuali[sz]er|remaster|live|hd|4k)[^)\]]*[)\]]/ig, '').replace(/\s*\|.*$/, '').trim();

async function fetchLyrics({ artist, title, durMs }) {
  const query = 'artist_name=' + encodeURIComponent(songName(artist).replace(/ - Topic$/, '')) + '&track_name=' + encodeURIComponent(songName(title));
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), LYRICS_WAIT);
  const ask = async (path) => { const answer = await fetch('https://lrclib.net/api/' + path, { signal: stop.signal }); return answer.ok ? answer.json() : null; };
  stopAsking();      // for the song before
  stopAsking = () => { clearTimeout(late); stop.abort(); };
  const exact = await ask('get?' + query + (durMs ? '&duration=' + Math.round(durMs / 1000) : ''));
  if (exact) return exact;
  const found = (await ask('search?' + query)) || [];
  return found.find((song) => song.syncedLyrics) || found[0] || null;
}

function parseLyrics(song, length) {
  if (!song) return { message: say('No lyrics for this song') };
  if (song.syncedLyrics) {
    const timed = song.syncedLyrics.split('\n').map((row) => row.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.+)$/)).filter(Boolean)
      .map(([, minutes, seconds, text]) => ({ at: (minutes * 60 + Number(seconds)) * 1000, text })).slice(0, MOST_LINES);
    if (timed.length) return { timed: true, lines: timed };
  }
  const rows = (song.plainLyrics || '').split('\n').map((row) => row.trim()).filter((row) => row && !/^[[(].*[\])]$/.test(row)).slice(0, MOST_LINES);
  if (!rows.length) return { message: song.instrumental ? say('Instrumental') : say('No lyrics for this song') };
  return { timed: false, lines: rows.map((text, i) => ({ at: length * (.06 + .88 * i / rows.length), text })) };
}

async function loadLyrics() {
  if (!lyricsOpen || !media || !media.title) return;
  const song = media.artist + '|' + media.title;
  if (song === lyricsFor) return;
  lyricsFor = song;
  showLyrics({ message: media.artist ? say('Looking for lyrics') : say('No lyrics for this song') });
  if (!media.artist) return;
  let found = lyricsKnown.get(song);
  if (!found) {
    try {
      found = parseLyrics(await fetchLyrics(media), media.durMs || 1);
      lyricsKnown.set(song, found);
      if (lyricsKnown.size > 30) lyricsKnown.delete(lyricsKnown.keys().next().value);
    } catch (_) {
      found = { message: say('Lyrics are not available right now') };
      setTimeout(() => { if (lyricsFor === song) lyricsFor = ''; }, LYRICS_AGAIN);
    }
  }
  if (song === lyricsFor) showLyrics(found);
}

function showLyrics(found) {
  lines = found.lines || null;
  active = -1;
  setText($('message'), found.message || '');
  $('lyrics').classList.toggle('untimed', !!lines && !found.timed);
  $('lyrics').toggleAttribute('data-drag', !!lines);      // with nothing to move, a finger there is as good as anywhere
  $('lines').textContent = '';
  if (!lines) return;
  $('lines').append(...lines.map((line, i) => el('div', { class: 'line', 'data-i': i }, line.text)));
  followSong(songPosition(), true);
  goOn();
}

function followSong(position, force) {
  if (!lines || !lyricsOpen || (Date.now() < freeUntil && !force)) return;
  let i = -1;
  while (i + 1 < lines.length && lines[i + 1].at <= position + LEAD) i++;
  if (i === active && !force) return;
  active = i;
  const nodes = $('lines').children;
  for (let k = 0; k < nodes.length; k++) {
    const distance = Math.abs(k - i);
    nodes[k].className = 'line' + (distance < 4 ? ' near-' + distance : '');
  }
  const node = nodes[Math.max(i, 0)];
  scrollLines(node.offsetTop + node.offsetHeight / 2 - $('lyrics').clientHeight * FOLLOW_AT);
}

let linesTop = 0;
function scrollLines(top) {
  linesTop = top;
  $('lines').style.transform = 'translateY(' + -top + 'px)';
}

{ // drag to look ahead; a tap on a line plays from there
  const box = $('lyrics');
  let start = null, moved = 0;
  box.addEventListener('pointerdown', (event) => {
    if (!lines) return;
    start = { y: event.clientY, top: linesTop, target: event.target };
    moved = 0;
    box.setPointerCapture(event.pointerId);
  });
  box.addEventListener('pointermove', (event) => {
    if (!start) return;
    const dy = event.clientY - start.y;
    moved = Math.max(moved, Math.abs(dy));
    if (moved < 8) return;
    box.classList.add('free');
    freeUntil = Date.now() + BACK_TO_SONG;
    scrollLines(clamp(start.top - dy, -box.clientHeight * .4, $('lines').scrollHeight - box.clientHeight * .5));
  });
  box.addEventListener('pointerup', () => {
    if (!start) return;
    const line = start.target.closest('.line');
    start = null;
    box.classList.remove('free');
    if (moved >= 8 || !line) return;
    const at = Math.max(0, Math.round(lines[line.dataset.i].at));
    freeUntil = 0;
    seekTo(at);
    followSong(at, true);
  });
  box.addEventListener('pointercancel', () => { start = null; box.classList.remove('free'); });
}

// ---- the two layouts change behind a quick fade, so only opacity and transform move

function openLyrics(open, instantly) {
  lyricsOpen = open;
  const apply = () => {
    document.body.classList.toggle('with-lyrics', open);
    loadLyrics();
    followSong(songPosition(), true);
  };
  if (instantly) return apply();
  $('player').classList.add('swap');
  setTimeout(() => {
    apply();
    requestAnimationFrame(() => requestAnimationFrame(() => $('player').classList.remove('swap')));
  }, 200);
}

pressable(document.body, '#toggle', { tap: () => { openLyrics(!lyricsOpen); run('lyrics', lyricsOpen ? 1 : 0); } });
$('toggle').hidden = !CONFIG.lyrics;
if (CONFIG.lyrics) onPush('lyrics', (open) => { if (!!open !== lyricsOpen) openLyrics(!!open, !visible); });   // kept on the Mac, so it survives a reload

addEventListener('resize', () => followSong(songPosition(), true));
paintSong();
goOn = whileVisible(1000, () => {
  if (freeUntil && Date.now() > freeUntil) { freeUntil = 0; followSong(songPosition(), true); }
  paintTime();
  if (!media || !media.playing) return 0;
  // Again when the next second begins, or the next line of the lyrics.
  const at = songPosition(), line = lyricsOpen && lines && lines[active + 1], toLine = line && line.at - LEAD - at;
  return Math.max(100, Math.min(1000 - at % 1000, toLine > 0 ? toLine : 1000) / (media.playbackRate || 1) + 5);
});

// ---- PhoneBox turns to its first page when nobody has touched the phone for a while, but not away from music it turned to this page
// for. It did not for music that the island on another page set going (helper/dekko_helper/music.py). Then the page says itself that
// somebody is there, with the message PhoneBox's own bridge sends for a touch.

if (!layer && CONFIG.openPage) {
  let isMusic = false, isHeld = true;
  onPush('music', (value) => { isMusic = value === true; });
  onPush('open-music', (value) => { isHeld = value !== false; });
  whileVisible(5000, () => { if (isMusic && !isHeld && !sheets.isOpen()) parent.postMessage({ phonebox: 'touch' }, '*'); });
}
