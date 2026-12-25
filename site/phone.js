// The page of one phone. Left alone, the phone in the photo turns its pages by itself.
import { calm } from './calm.js';
import { shine, working } from './live.js';

const PAGES = [['shortcuts', '#fff', 0], ['music', '#ff7a45', .85], ['shortcuts', '#fff', 0], ['tasks', '#ffb84a', .45]];
working.then(({ mac, show }) => {
  let at = 0, touched = calm;
  document.getElementById('glass').addEventListener('pointerdown', () => { touched = true; });
  setInterval(() => {
    if (touched || document.hidden || scrollY > innerHeight) return;
    const [page, light, much] = PAGES[at = (at + 1) % PAGES.length];
    mac.go(page); show(page); shine(light, much);
  }, 4200);
});
