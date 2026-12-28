// The page of one phone. Left alone, the phone in the photo turns its pages by itself.
import { calm } from './calm.js';
import { shine, working } from './live.js';

const PAGES = [['shortcuts', '#ffb84a'], ['music', '#ff8a5c'], ['agents', '#c4b1f5'], ['tasks', '#8fd3a4']];
working.then(({ mac, show }) => {
  let at = 0, touched = calm;
  document.getElementById('glass').addEventListener('pointerdown', () => { touched = true; });
  setInterval(() => {
    if (touched || document.hidden || scrollY > innerHeight) return;
    const [page, lit] = PAGES[at = (at + 1) % PAGES.length];
    mac.turn(page); show(page); shine(lit);
  }, 4200);
});
