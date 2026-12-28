// Hotkeys on the Mac (the Raycast scripts) push "dekko-go": "next", "previous", or a page's name. Every page hears it;
// only the one on screen acts. Mac controls and Standby live inside Shortcuts, which opens them itself (layers.js).

const PAGES = ['tasks', 'shortcuts', ...CONFIG.more, 'music', 'agents'].filter((name) => !['tasks', 'agents'].includes(name) || CONFIG[name]);

onPush('go', (value, fresh) => {
  if (!fresh || !visible || !value) return;
  const here = PAGES.indexOf(PAGE), to = value.to;
  if (to === 'next' || to === 'previous') {
    const step = to === 'next' ? 1 : PAGES.length - 1;
    openPage(PAGES[(here + step) % PAGES.length]);
  } else {
    const target = PAGES.includes(to) ? to : 'shortcuts';
    if (target !== PAGE) openPage(target);
  }
});
