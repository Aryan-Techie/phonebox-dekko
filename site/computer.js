// The computer that the phone controls is the page itself: its windows, and what is in them.
import { calm } from './calm.js';

export const el = (tag, properties = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) name in node && !name.startsWith('aria') ? node[name] = value : node.setAttribute(name, value);
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
};
const $ = (id) => document.getElementById(id);
const later = (ms, action) => setTimeout(action, calm ? Math.min(ms, 60) : ms);

const REPO = 'https://github.com/Aryan-Techie/phonebox-dekko';
const PHOTOS = [      // what is on the demo's task list, with the task's number
  ['plant', 3, 'Water the plants'], ['train', 4, 'Book the train to the coast'], ['guitar', 15, 'New strings for the guitar'],
  ['door', 13, 'Fix the squeaky door'], ['bowl', 14, 'Try the lentil recipe'], ['bike', 16, 'Call the bike shop'],
];

export function makeComputer({ onQuit, onTheme }) {
  const room = $('windows'), open = new Map();      // name: { node, shown, order }
  let mac = null, front = null, top = 1;
  const isDone = (number) => !mac.tasks.today.concat(mac.tasks.inbox).some((task) => task.n === number);

  /** Text that writes itself, unless its window is gone. */
  function type(node, text, speed = 14) {
    let length = 0;
    (function next() {
      node.textContent = text.slice(0, length);
      if (length < text.length && (node.isConnected || !length)) { length = calm ? text.length : length + 1; setTimeout(next, speed); }
    })();
  }

  // wide: the window's width. shrinks: it gets narrower where it would be too high. at: where it opens, across and down, in parts of the room left
  const KINDS = {
    photos: { label: 'Photos', wide: 410, shrinks: true, at: [1, .12], make: () => el('div', { className: 'photos' }, ...PHOTOS.map(([name, task, text]) => {
      const node = el('figure', {}, el('img', { src: `photos/${name}.webp`, alt: '', width: 560, height: 560, draggable: false }), el('figcaption', { textContent: text }));
      node.dataset.task = task;
      return node;
    })) },
    messages: { label: 'Messages', wide: 290, at: [.7, .2], make() {
      const talk = el('div', { className: 'talk' });
      const say = (text, mine) => talk.append(el('p', { className: mine ? 'mine' : '', textContent: text }));
      const write = (lines, then) => { if (!lines.length) return then?.(); later(700 + lines[0].length * 16, () => { say(lines[0]); write(lines.slice(1), then); }); };
      write(['Is that your old phone?', 'What does it do now?'], () => {
        const answers = el('div', { className: 'answers' });
        for (const [mine, theirs] of [['It opened this window', ['Mine is still in the drawer.', 'brb']], ['It keeps me off my new one', ['Fair.', 'Send me the link']]]) answers.append(el('button', { textContent: mine, onclick() { answers.remove(); say(mine, true); write(theirs); } }));
        talk.append(answers);
      });
      return talk;
    } },
    mail: { label: 'Mail', wide: 360, at: [.8, .1], make: () => el('div', { className: 'letter' }, el('h3', { textContent: 'From the drawer' }), el('p', { textContent: 'Hello. It is dark in here, and the batteries never talk.' }), el('p', { textContent: 'I still have a screen and I still notice every tap. I could hold your songs, your tasks and a clock.' }), el('p', { textContent: 'Your old phone' }), el('a', { href: '#install', textContent: 'Take it out of the drawer' })) },
    notes: { label: 'Notes', wide: 270, at: [.6, .3], make: () => el('textarea', { className: 'notes', 'aria-label': 'A note you can write on', spellcheck: false, value: 'Hold a tile to quit it.\n\nSwipe down on the phone for its controls, up for the clock.' }) },
    terminal: { label: 'Terminal', wide: 430, at: [.9, .3], make() {
      const line = $('line').textContent, typed = el('code');
      later(400, () => type(typed, line));
      return el('div', { className: 'terminal' }, el('p', {}, '$ ', typed), el('button', { textContent: 'Copy', async onclick() { await navigator.clipboard.writeText(line); this.textContent = 'Copied'; } }));
    } },
    publish: { label: 'make publish', wide: 380, at: [.75, .55], make() {
      const lines = el('div', { className: 'terminal' });
      ['$ make publish', 'Building 24 pages', 'Uploading', 'Live after 2.4 s'].forEach((text, i) => later(i * 720, () => { if (open.has('publish')) lines.append(el('p', { textContent: text })); }));
      return lines;
    } },
    editor: { label: 'Editor', wide: 330, at: [.85, .2], make() {
      const colours = { background: '#17132b', accent: '#ff7a9c' };
      const field = (name) => { const word = el('code', { textContent: `"${colours[name]}"` }); return el('label', {}, el('code', { textContent: `  "${name}": ` }), el('input', { type: 'color', value: colours[name], 'aria-label': 'Colour: ' + name, oninput() { colours[name] = this.value; word.textContent = `"${this.value}"`; onTheme(colours); } }), word); };
      return el('div', { className: 'editor' }, el('code', { textContent: '"theme": {' }), field('background'), field('accent'), el('code', { textContent: '}' }), el('p', { textContent: 'Pick a colour. The phone wears it.' }));
    } },
    calendar: { label: 'Calendar', wide: 290, at: [.95, .15], make() {
      const now = new Date(), next = mac.data.push['dekko-meetings'].data.events.filter((event) => event.start > now).slice(0, 4);
      return el('div', { className: 'calendar' }, el('h3', { textContent: now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) }),
        ...next.map((event) => { const row = el('p', {}, el('b', { textContent: new Date(event.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }), event.title); row.style.setProperty('--of', event.colour); return row; }));
    } },
    files: { label: 'Files', wide: 300, at: [.65, .15], make: () => el('ul', { className: 'files' }, ...[['README', '#readme'], ['How to set it up', '/blob/main/docs/SETUP.md'], ['Every request it makes', '/blob/main/docs/PRIVACY.md'], ['What was tested', '/blob/main/docs/TESTING.md'], ['Licence', '/blob/main/LICENSE']].map(([text, path]) => el('li', {}, el('a', { href: REPO + path, textContent: text })))) },
    sketches: { label: 'Sketches', wide: 440, shrinks: true, at: [.95, .1], make() {
      const paper = el('canvas', { width: 880, height: 520, 'aria-label': 'A sheet to draw on' }), pen = paper.getContext('2d');
      let last = null;
      pen.lineCap = pen.lineJoin = 'round'; pen.lineWidth = 7; pen.strokeStyle = '#1a1a1f';
      const at = (event) => [event.offsetX * 880 / paper.clientWidth, event.offsetY * 520 / paper.clientHeight];
      const line = (to) => { pen.beginPath(); pen.moveTo(...last); pen.lineTo(...to); pen.stroke(); last = to; };
      paper.onpointerdown = (event) => { paper.setPointerCapture(event.pointerId); last = at(event); line(last); };
      paper.onpointermove = (event) => { if (last) line(at(event)); };
      paper.onpointerup = paper.onpointercancel = () => { last = null; };
      return el('div', { className: 'sketch' }, paper, el('button', { textContent: 'Clear', onclick: () => pen.clearRect(0, 0, 880, 520) }));
    } },
    browser: { label: 'Browser', wide: 440, at: [.9, .1], make: () => el('div', { className: 'browser' }, el('iframe', { src: '/about/', title: 'About Dekko', loading: 'lazy' })) },
    'team-chat': { label: 'Team chat', wide: 400, at: [1, .12], make: () => el('div', { className: 'call' }, ...[['Maya', '#e7a977'], ['Theo', '#7fa8a0'], ['Sam', '#a893b8'], ['You', '#8798ac']].map(([name, colour], i) => { const node = el('div', {}, el('span', { textContent: name[0] }), el('p', { textContent: name })); node.style.background = colour; node.classList.toggle('talks', !i); return node; }), el('button', { textContent: 'Leave', onclick: () => api.quit('team-chat') })) },
    music: { label: 'Music', wide: 300, at: [.95, .15], make: () => el('div', { className: 'record' }, el('img', { alt: '', draggable: false }), el('div', {}, el('h3'), el('p'), el('button', { textContent: 'Play or pause', onclick: () => mac.run('play') }))) },
    charts: { label: 'Charts', wide: 400, at: [.8, .2], make: () => el('div', { className: 'chart', 'aria-hidden': 'true' }, ...Array.from({ length: 28 }, () => el('i'))) },
    settings: { label: 'Settings', wide: 300, at: [.75, .2], make() {
      const slide = (text, min, max, value, change) => el('label', {}, text, el('input', { type: 'range', min, max, step: .01, value, oninput() { change(Number(this.value)); } }));
      return el('div', { className: 'knobs' }, slide('Volume', 0, 100, Math.round(mac.volume), (value) => mac.run('volume', value)), slide('Size of the text', .8, 1.15, 1, (size) => { document.documentElement.style.fontSize = size * 100 + '%'; }));
    } },
  };

  function drag(node, bar, name) {
    node.addEventListener('pointerdown', () => raise(name));
    bar.addEventListener('pointerdown', (event) => {
      if (event.button || event.target.closest('button')) return;
      const from = [event.clientX - node.offsetLeft, event.clientY - node.offsetTop];
      const move = (now) => { node.style.left = Math.max(-node.offsetWidth * .6, Math.min(room.clientWidth - 60, now.clientX - from[0])) + 'px'; node.style.top = Math.max(0, Math.min(room.clientHeight - 40, now.clientY - from[1])) + 'px'; };
      bar.setPointerCapture(event.pointerId);
      bar.addEventListener('pointermove', move);
      bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', move), { once: true });
    });
  }

  function raise(name) {
    const app = open.get(name);
    front = name;
    app.order = app.node.style.zIndex = ++top;
  }

  function show(name) {
    const kind = KINDS[name];
    let app = open.get(name);
    if (!app) {
      const bar = el('header', {}, el('button', { 'aria-label': 'Quit ' + kind.label, onclick: () => api.quit(name) }), el('b', { textContent: kind.label }));
      const node = el('section', { className: 'window', role: 'group', 'aria-label': kind.label }, bar);
      node.dataset.app = name;
      app = { node, shown: false };
      open.set(name, app);
      node.append(kind.make());
      const free = room.clientHeight;
      node.style.width = Math.min(kind.wide * (room.clientWidth > 620 ? 1.15 : 1), room.clientWidth) + 'px';
      room.append(node);
      if (kind.shrinks && node.offsetHeight > free) node.style.width = Math.max(230, node.offsetWidth * (free - 34) / (node.offsetHeight - 34)) + 'px';
      node.style.left = Math.max(0, room.clientWidth - node.offsetWidth) * (.25 + .6 * kind.at[0]) + 'px';
      node.style.top = Math.max(0, free - node.offsetHeight) * (.12 + kind.at[1]) + 'px';
      drag(node, bar, name);
    }
    const fresh = !app.shown;
    app.shown = true;
    app.node.hidden = false;
    raise(name);
    if (fresh && !calm) app.node.animate([{ transform: 'translateY(46px) scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2, .9, .25, 1)' });
    api.refresh();
  }

  async function putBack(name, quit) {
    const app = open.get(name);
    if (!app) return;
    app.shown = false;
    if (quit) open.delete(name);
    if (front === name) front = [...open].filter(([, item]) => item.shown).sort((a, b) => b[1].order - a[1].order)[0]?.[0] || null;
    if (!calm && !app.node.hidden) await app.node.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) scale(.9)', opacity: 0 }], { duration: 190, easing: 'ease-in' }).finished.catch(() => {});
    if (app.shown) return;      // tapped again meanwhile
    if (quit) app.node.remove(); else app.node.hidden = true;
  }

  const api = {
    labels: Object.fromEntries(Object.entries(KINDS).map(([name, kind]) => [name, kind.label])),
    start(computer) { mac = computer; },
    isShown: (name) => !!open.get(name)?.shown,
    get empty() { return ![...open.values()].some((app) => app.shown); },
    /** A tap on the phone. True when it is on the screen now, false when it is out of the way. */
    toggle(name) {
      if (front === name && open.get(name)?.shown) { putBack(name, false); return false; }
      show(name);
      return true;
    },
    quit(name) { putBack(name, true); onQuit(name); },
    /** The windows that show what the computer is doing. */
    refresh() {
      const record = open.get('music')?.node, media = mac.data.state.media;
      if (record) {
        record.querySelector('img').src = mac.data.push['dekko-cover'].data;
        record.querySelector('h3').textContent = media.title;
        record.querySelector('.record p').textContent = media.artist;
      }
      for (const node of open.get('photos')?.node.querySelectorAll('figure') || []) node.classList.toggle('done', isDone(Number(node.dataset.task)));
    },
    /** One frame of the charts: `heights` from 0 to 1, or nothing for the computer's own quiet. True while they are looked at. */
    chart(heights) {
      const app = open.get('charts');
      if (!app?.shown) return false;
      [...app.node.querySelectorAll('i')].forEach((bar, i, all) => { bar.style.transform = `scaleY(${heights ? .03 + heights[Math.floor(i * heights.length / all.length)] : .2 + .1 * Math.sin(performance.now() / 700 + i * .5) + .06 * Math.sin(performance.now() / 260 + i * 1.7)})`; });
      return true;
    },
  };
  room.addEventListener('keydown', (event) => { const node = event.key === 'Escape' && event.target.closest('.window'); if (node) api.toggle(node.dataset.app); });
  return api;
}
