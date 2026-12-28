// The phone beside the text shows what the text is about, until somebody touches it.
import { shine, working } from './live.js';

const sections = [...document.querySelectorAll('.tour section, .tour header')];
let mac = null, demo = null, now = null, waiting = 0, themes = 0, starting = 0;

/** The pages do not hear it while they still load, so the phone is told, too. */
function turn(page) { mac.turn(page); demo.show(page); }
const LIGHT = { live: '#ff5d50', music: '#ff8a5c', controls: '#c9ced6', standby: '#9fb0ff', tasks: '#8fd3a4', stopwatch: '#8fd3a4', agents: '#c4b1f5', popups: '#f2a7b5', commands: '#86cdbf' };
const SHOW = {
  top() { turn('shortcuts'); },
  shortcuts() { turn('shortcuts'); },
  commands() { turn('shortcuts'); mac.run('open-publish'); },
  live() { turn('shortcuts'); mac.call(true); },
  music() { turn('music'); mac.run('lyrics', 1); },
  tasks() { turn('tasks'); },
  stopwatch() { turn('stopwatch'); starting = setTimeout(() => mac.run('stopwatch-start', 2), 1800); },
  agents() { turn('agents'); },
  controls() { mac.turn('controls'); },
  standby() { mac.lock(true); },
  popups() { turn('shortcuts'); mac.announceMeeting(); },
  upright() { turn('shortcuts'); },
  themes() {
    const all = Object.values(demo.themes);
    let i = 0;
    const next = () => { const one = all[i++ % all.length]; mac.push('theme', one); shine(`color-mix(in srgb, ${one.accent} 72%, #fff)`); };
    turn('shortcuts');
    next();
    themes = setInterval(next, 1700);
  },
};
const TIDY = {
  live() { mac.call(false); },
  music() { mac.run('lyrics', 0); },
  standby() { mac.lock(false); },
  stopwatch() { clearTimeout(starting); if (mac.watch.state !== 'idle') mac.changeWatch('finish'); },
  themes() { clearInterval(themes); mac.push('theme', false); },
};
function show(name) {
  if (!mac || name === now) return;
  TIDY[now]?.();
  now = name;
  shine(LIGHT[name] || '#ffb84a');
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
