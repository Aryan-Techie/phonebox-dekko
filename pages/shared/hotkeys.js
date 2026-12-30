// Hotkeys on the computer (the Raycast scripts) push "dekko-go": "next", "previous", or a page's name. Every page hears it;
// only the one on screen acts. The same key again goes back: from Controls or Standby to the page under it, and from a page
// to the one before it. With `turn` no page of ours was on screen, and PhoneBox itself turns to the right one.

const PAGES = ['stopwatch', 'tasks', 'shortcuts', ...CONFIG.more, 'music', 'agents'].filter((name) => !['stopwatch', 'tasks', 'agents'].includes(name) || CONFIG[name]);

{
  // Pages cannot see each other, so the computer remembers where the phone is: the page before times ten plus the page on
  // screen, both counted from 1. 0 is a page that is not Dekko's. Nobody who never pressed a hotkey needs it.
  const mine = PAGES.indexOf(PAGE) + 1;
  let trail = 0, used = false, hasTold = false, looking = 0;
  onPush('page', (value) => { trail = value > 0 && value < 100 ? Math.floor(value) : 0; });

  /** Says which page is on screen now, 0 for none of ours. */
  function tellShown(page) {
    const last = trail % 10 || Math.floor(trail / 10);
    const next = page ? (last === page ? Math.floor(trail / 10) : last) * 10 + page : mine * 10;
    hasTold = true;
    trail = next;      // so that a second press right after this one knows it
    run('shown', next);
  }
  const arrive = () => { if (used && (!hasTold || trail % 10 !== mine)) tellShown(mine); };

  onVisible((on) => {
    clearTimeout(looking);
    if (on) looking = setTimeout(arrive, 700);      // not the pages one only passes
    else if (!document.hidden) looking = setTimeout(() => { if (used && trail % 10 === mine) tellShown(0); }, 1500);      // no other page of ours came
  });

  // PhoneBox keeps only the page on screen and its neighbours: this one goes, and may be the last that could say so.
  addEventListener('pagehide', () => { if (used && !visible && trail % 10 === mine) tellShown(0); });

  // Loaded anew on a page that is not Dekko's: what the computer remembers is from before.
  setTimeout(() => { if (used && !hasTold && !visible && !document.hidden && trail % 10 === mine) tellShown(0); }, 4000);

  // PhoneBox asks the computer once a second, so quick presses come in together. All of them belong to the page that was on screen
  // at the first one: it knows where the phone is heading. Twice "next" is two pages. Twice the same name is once, pressed again
  // because nothing had happened yet. After that, while pages slide, two of them are on screen, and the one on its way out leaves
  // the next key to the other. A busy phone takes its time until the next page begins to come in: until then this one is all there
  // is on the screen, and the key is still for it. And so it is for a moment longer, until the other one knows for sure that it is
  // seen: each hears of that by itself. In that moment one sees the page leave, so the same name again means back, as it does on
  // the next page. If both take a key they turn to the same page, and that does no harm.
  let heading = PAGE, turned = -1e9, heard = -1e9, last = '', isMine = false, alone = false, left = -1e9;
  const TURNS = 3000;      // ms after which it is plain that the page does not turn
  const KNOWS = 400;       // ms after which the next page knows that it is seen
  new IntersectionObserver((entries) => { const now = entries[entries.length - 1].intersectionRatio > .95; if (alone && !now) left = performance.now(); alone = now; }, { threshold: [.95] }).observe(document.documentElement);
  const turnTo = (page) => { heading = page; turned = performance.now(); sheets.leaveFor(() => openPage(page)); };

  const isStep = (to) => to === 'next' || to === 'previous';

  /** Where a key leads from a page: to the one beside it, to the one it names, or from this very page back to the one before. */
  function after(page, to) {
    if (isStep(to)) return PAGES[(PAGES.indexOf(page) + (to === 'next' ? 1 : PAGES.length - 1)) % PAGES.length];
    if (to !== PAGE || page !== PAGE) return PAGES.includes(to) ? to : 'shortcuts';
    const before = PAGES[(trail % 10 === mine ? Math.floor(trail / 10) : trail % 10) - 1];
    return before && before !== PAGE ? before : 'shortcuts';      // where nobody knows it, to Shortcuts
  }

  onPush('go', (value, fresh) => {
    used = true;
    if (!fresh || !value) return;
    const { to, turn } = value, isLayer = to === 'controls' || to === 'standby';
    if (turn) {
      if (visible) arrive();
      if (isLayer) { if (PAGE === 'shortcuts') sheets.toggle(to); } else if (sheets.isOpen()) { if (to === PAGE) sheets.settle(0, visible ? 380 : 0); else sheets.leaveFor(() => {}); }
      return;
    }
    const now = performance.now();
    const waits = isMine && (alone || now - left < KNOWS) && heading !== PAGE && now - turned < TURNS;
    if (now - heard > 100 && !waits) {      // the first of those that came together
      isMine = visible && now - turned > 450;
      heading = PAGE;
      last = '';
    }
    heard = now;
    const back = waits && !alone && to === heading;
    if (!isMine || (to === last && !isStep(to) && !back)) return;
    last = to;
    if (isLayer) { if (heading === PAGE) sheets.toggle(to); }
    else if (to === PAGE && heading === PAGE && sheets.isOpen()) sheets.settle(0, 380);
    else if (back) turnTo(PAGE);
    else if (after(heading, to) !== heading) turnTo(after(heading, to));
  });
}
