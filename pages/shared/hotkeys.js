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

  // While pages slide, two of them are on screen and hear the next key. The one that is on its way out leaves it to the other.
  let left = -1e9;
  const turnTo = (page) => sheets.leaveFor(() => { left = performance.now(); openPage(page); });

  /** To the page before this one. Where nobody knows it, to Shortcuts. */
  function goBack() {
    const before = PAGES[(trail % 10 === mine ? Math.floor(trail / 10) : trail % 10) - 1];
    const to = before && before !== PAGE ? before : 'shortcuts';
    if (to !== PAGE) turnTo(to);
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
    if (!visible || performance.now() - left < 450) return;
    if (isLayer) sheets.toggle(to);
    else if (to === 'next' || to === 'previous') turnTo(PAGES[(PAGES.indexOf(PAGE) + (to === 'next' ? 1 : PAGES.length - 1)) % PAGES.length]);
    else if (to !== PAGE) { if (PAGES.includes(to) || PAGE !== 'shortcuts') turnTo(PAGES.includes(to) ? to : 'shortcuts'); }
    else if (sheets.isOpen()) sheets.settle(0, 380);
    else goBack();
  });
}
