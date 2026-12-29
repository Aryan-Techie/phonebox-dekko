// A tablet has room for two pages. Lying down it is as wide as two phones that stand, and standing up as high as two that
// lie, so each half shows a page in the layout it has on such a phone. Shortcuts has Tasks, Music, Agents or the clock in its other
// half, and Music has Tasks. Both leave room for it with the class "split" (page.css).

const SIDES = (PAGE === 'music' ? ['tasks'] : ['tasks', 'music', 'agents', 'standby']).filter((name) => CONFIG.beside && LAYERS.pages[name] && PAGE !== name);      // in the order a finger goes through them
const QUIET = 60e3;      // ms the player stays after the music has stopped
// the edge between the halves has no notch and no bar, but an iPhone or iPad tells their sizes to every frame
const MIDDLE = '@media (orientation: portrait) { :root { --left: 0px !important; } } @media (orientation: landscape) { :root { --top: 0px !important; } }'
  + (PAGE === 'music' ? '' : ' .walled body { background: none; } .walled #wall { display: none; }');      // one wallpaper goes through both halves

const calm = SIDES[0] === 'tasks' ? 'tasks' : 'standby';
const wanted = { music: 'music', tasks: calm, agents: 'agents', clock: 'standby' }[CONFIG.beside];
const half = el('div', { id: 'beside' }), besides = [];
let beside = null, plays = false, heard = false, quiet = 0, sliding = 0;

/** A quick finger to the side: the next page in this half, or the next page of all where the half has only one. */
function turnBeside(step) {
  if (SIDES.length > 1) putBeside(SIDES[(SIDES.indexOf(beside) + step + SIDES.length) % SIDES.length], step);
  else openPage(PAGES[(PAGES.indexOf(PAGE) + step + PAGES.length) % PAGES.length]);
}

function pageBeside(name) {
  let item = besides.find((one) => one.name === name);
  if (item) return item;
  item = Object.assign(inside(name, name + ' beside', MIDDLE), {
    side: turnBeside,
    goto(page) { const to = page.replace(PREFIX, ''); if (SIDES.includes(to)) putBeside(to, 1); else panel.goto(page); },
  });
  item.frame.style.visibility = 'hidden';
  besides.push(item);
  hosted.push(item);
  half.append(item.frame);
  return item;
}

/** Puts another page in the half. It comes in from the side the finger pulls it from, or is simply there. */
function putBeside(name, from) {
  if (beside === name) return;
  const next = pageBeside(name), last = beside && pageBeside(beside), ms = last && from && visible ? 380 : 0;
  const place = (item, x, time) => {
    item.frame.style.transition = time ? 'transform ' + time + 'ms var(--glide)' : 'none';
    item.frame.style.transform = x ? 'translateX(' + x * 100 + '%)' : 'none';
  };
  songBeside(name === 'music');
  const rest = () => besides.forEach((item) => { item.shown = item === next; item.frame.style.visibility = item.shown ? 'inherit' : 'hidden'; });
  beside = name;
  clearTimeout(sliding);
  rest();
  if (ms) {
    last.frame.style.visibility = 'inherit';
    place(last, 0);
    place(next, from);
    void next.frame.offsetWidth;
    place(last, -from, ms);
    sliding = setTimeout(rest, ms + 20);
  }
  place(next, 0, ms);
  tellVisible();
}

function arrange() {
  const split = isTablet();
  document.documentElement.classList.toggle('split', split);
  songBeside(split && beside === 'music');
  if (!split) besides.forEach((item) => { item.shown = false; });
  else if (beside) pageBeside(beside).shown = true;
  else putBeside(SIDES.includes(wanted) ? wanted : plays && SIDES.includes('music') ? 'music' : calm);
  tellVisible();
}

if (SIDES.length) {
  // Music while it plays, and tasks or the clock again a minute after it stopped. What a finger put there instead stays.
  if (CONFIG.beside === 'auto' && SIDES.includes('music')) panel.on('state', (state) => {
    const media = state && state.media, first = !heard;
    heard = true;
    if (media && media.title && media.playing) {
      clearTimeout(quiet);
      quiet = 0;
      if (!plays && beside) putBeside('music', first ? 0 : 1);      // what played before the page came is simply there
      plays = true;
    } else if (plays && !quiet) {
      quiet = setTimeout(() => {
        quiet = 0;
        plays = false;
        if (beside === 'music') putBeside(calm, -1);
      }, QUIET);
    }
  });
  ($('desk') || document.body).append(half);
  onShape(arrange);
}
