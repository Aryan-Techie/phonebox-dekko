// The phone beside the text shows what the text is about, until somebody touches it.
import { shine, working } from './live.js';

const sections = [...document.querySelectorAll('.tour section, .tour header')];
let mac = null, demo = null, now = null, waiting = 0, themes = 0;

/** The pages do not hear it while they still load, so the phone is told, too. */
function turn(page) { mac.go(page); demo.show(page); }
const LIGHT = { live: ['#ff1d12', 1], music: ['#ff7a45', .85, .8], controls: ['#8fb4ff', .3], standby: ['#5b74ff', .5, .3], tasks: ['#ffb84a', .45], agents: ['#ff9f0a', .45], popups: ['#ffb84a', .3], commands: ['#22bfae', .5] };
const SHOW = {
  top() { turn('shortcuts'); },
  shortcuts() { turn('shortcuts'); },
  commands() { turn('shortcuts'); mac.run('open-publish'); },
  live() { turn('shortcuts'); mac.call(true); },
  music() { turn('music'); mac.run('lyrics', 1); },
  tasks() { turn('tasks'); },
  agents() { turn('agents'); },
  controls() { mac.go('controls'); },
  standby() { mac.lock(true); },
  popups() { turn('shortcuts'); mac.announceMeeting(); },
  upright() { turn('shortcuts'); },
  themes() {
    const all = Object.values(demo.themes);
    let i = 0;
    const next = () => { const one = all[i++ % all.length]; mac.push('theme', one); shine(one.accent, .7); };
    turn('shortcuts');
    next();
    themes = setInterval(next, 1700);
  },
};
const TIDY = {
  live() { mac.call(false); },
  music() { mac.run('lyrics', 0); },
  standby() { mac.lock(false); },
  themes() { clearInterval(themes); mac.push('theme', false); },
};
function show(name) {
  if (!mac || name === now) return;
  TIDY[now]?.();
  now = name;
  shine(...(LIGHT[name] || ['#fff']));
  SHOW[name]?.();
}
function follow() {
  const line = innerHeight * .55, current = sections.findLast((section) => section.getBoundingClientRect().top < line) || sections[0];
  clearTimeout(waiting);
  waiting = setTimeout(show, 220, current.id || 'top');
}
addEventListener('scroll', follow, { passive: true });
working.then((phone) => {
  demo = phone; mac = demo.mac;
  const act = mac.run.bind(mac);
  mac.run = (id, value) => { act(id, value); if (['play', 'next', 'previous', 'seek', 'song', 'volume', 'mute', 'output'].includes(id)) sound.follow(mac); };
  addEventListener('pointerdown', () => sound.resume());
  follow();
});
