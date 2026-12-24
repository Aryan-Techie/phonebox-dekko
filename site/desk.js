// What the phone opens on this page. An app is not a window here but a thing: a letter, a record, six photos.
// They behave as apps do with Dekko: a tap opens or brings to the front, a second tap puts it back, a hold quits.
const el = (tag, properties = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) name in node && !name.startsWith('aria') ? node[name] = value : node.setAttribute(name, value);
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
};
const eye = (size) => { const node = el('i', { className: 'eye' }, el('b')); if (size) node.style.setProperty('--d', size); return node; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const later = (ms, action) => setTimeout(action, calm ? Math.min(ms, 60) : ms);

const desk = (() => {
  const room = document.getElementById('desk'), phone = document.getElementById('phone'), note = document.getElementById('note');
  const open = new Map();      // name: { nodes, shown, stop }
  let mac = null, front = null, top = 1;
  const api = { onQuit() {}, onLook() {} };

  // ---- the things
  const REPO = 'https://github.com/Aryan-Techie/phonebox-dekko';
  const link = (text, href) => el('a', { href, textContent: text });
  const PHOTOS = [      // what is on the demo's task list, with the task's number; eyes: across, down, size, in hundredths
    { name: 'plant', task: 3, text: 'Water the plants', eyes: [42, 58, 66, 17], at: [-1, 0, -7, -.25] },
    { name: 'train', task: 4, text: 'Book the train to the coast', eyes: [40, 60, 31, 18], at: [1, .06, 6, .2] },
    { name: 'guitar', task: 15, text: 'New strings for the guitar', eyes: [38, 58, 41, 15], at: [-1, .5, 5, .3] },
    { name: 'door', task: 13, text: 'Fix the squeaky door', eyes: [41, 59, 29, 16], at: [1, .54, -5, -.25] },
    { name: 'bowl', task: 14, text: 'Try the lentil recipe', eyes: [40, 58, 64, 17], at: [-1, 1, -4, -.15] },
    { name: 'bike', task: 16, text: 'Call the bike shop', eyes: [43, 56, 26, 13], at: [1, 1, 4, .25] },
  ];
  const isDone = (number) => !mac.tasks.today.concat(mac.tasks.inbox).some((task) => task.n === number);

  const KINDS = {
    photos: {
      label: 'Photos', at: PHOTOS.map((photo) => photo.at),
      make: () => PHOTOS.map(({ name, task, text, eyes: [left, right, down, size] }) => {
        const pair = [left, right].map((across) => { const node = eye(size + 'cqw'); node.style.left = across + '%'; node.style.top = down + '%'; return node; });
        const node = el('figure', { className: 'print' }, el('div', { className: 'picture' }, el('img', { src: `photos/${name}.webp`, alt: '', width: 560, height: 560, draggable: false }), ...pair), el('figcaption', { textContent: text }));
        node.dataset.task = task;
        node.classList.toggle('done', isDone(task));
        return node;
      }),
    },
    messages: {
      label: 'Messages', at: [[-1, .1, 0]],
      make(alive) {
        const talk = el('div', { className: 'talk' });
        const bubble = (text, mine) => { const node = el('p', { className: mine ? 'mine' : '', textContent: text }); talk.append(node); return node; };
        const write = (lines, then) => {
          if (!alive()) return;
          if (!lines.length) return then && then();
          const dots = bubble('', false); dots.className = 'writing'; dots.append(el('s'), el('s'), el('s'));
          later(900 + lines[0].length * 18, () => { dots.remove(); bubble(lines[0], false); later(380, () => write(lines.slice(1), then)); });
        };
        write(['Is that your old phone?', 'It has eyes now?'], () => {
          const answers = el('div', { className: 'answers' });
          for (const [mine, theirs] of [['It was in the drawer', ['Mine still is.', 'brb']], ['Look at it looking at you', ['It followed me to the left.', 'Send me the link']]]) {
            answers.append(el('button', { textContent: mine, onclick() { answers.remove(); bubble(mine, true); later(500, () => write(theirs)); } }));
          }
          talk.append(answers);
        });
        return [el('section', { className: 'messages' }, el('h3', { textContent: 'Maya' }), talk)];
      },
    },
    mail: {
      label: 'Mail', at: [[-1, .35, -2]],
      make: () => [el('article', { className: 'letter' }, el('h3', { textContent: 'From the drawer' }),
        el('p', { textContent: 'Hello. It has been three years. It is dark in here, and the batteries never talk.' }),
        el('p', { textContent: 'I still have a screen, and I still notice every tap. I could hold your songs, your tasks and a clock.' }),
        el('p', { textContent: 'I would like to see the desk again.' }),
        el('p', { className: 'signed', textContent: 'Your old phone' }),
        el('a', { href: '#install', textContent: 'Take it out of the drawer' }))],
    },
    notes: {
      label: 'Notes', at: [[-1, 1, 3]],
      make: () => [el('section', { className: 'sticky' }, el('textarea', { 'aria-label': 'A note you can write on', spellcheck: false, value: 'Hold a tile to quit it.\n\nSwipe down on the phone for its controls.\n\nTick off “Water the plants”, then look at Photos.' }))],
    },
    terminal: {
      label: 'Terminal', at: [[1, .95, 1]],
      make(alive) {
        const line = document.getElementById('line').textContent, typed = el('code'), copy = el('button', { textContent: 'Copy' });
        copy.onclick = async () => { await navigator.clipboard.writeText(line); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 1600); };
        const write = (length) => { if (!alive()) return; typed.textContent = line.slice(0, length); if (length < line.length) setTimeout(write, 14, length + (calm ? line.length : 1)); };
        setTimeout(write, 500, 1);
        return [el('section', { className: 'terminal' }, el('p', {}, typed), el('p', {}, copy, el('span', { textContent: 'One line, on a Mac or on Linux.' })))];
      },
    },
    editor: {
      label: 'Editor', at: [[1, .8, -2]],
      make() {
        const colours = { background: '#17132b', accent: '#ff5d8f' };
        const field = (name) => {
          const pick = el('input', { type: 'color', value: colours[name], 'aria-label': 'Colour: ' + name }), word = el('code', { textContent: `"${colours[name]}"` });
          pick.oninput = () => { colours[name] = pick.value; word.textContent = `"${pick.value}"`; api.onTheme(colours); };
          return el('label', {}, el('code', { textContent: `  "${name}": ` }), pick, word);
        };
        return [el('section', { className: 'editor' }, el('code', { textContent: '"theme": {' }), field('background'), field('accent'), el('code', { textContent: '}' }), el('p', { textContent: 'Pick a colour. The phone and the page wear it.' }))];
      },
    },
    calendar: {
      label: 'Calendar', at: [[-1, 0, -3]],
      make() {
        const now = new Date(), say = (options) => now.toLocaleDateString('en-GB', options);
        const next = mac.data.push['dekko-meetings'].data.events.filter((event) => event.start > now && new Date(event.start).getDate() === now.getDate()).slice(0, 3);
        return [el('section', { className: 'calendar' }, el('h3', { textContent: say({ weekday: 'long' }) }), el('strong', { textContent: now.getDate() }), el('p', { textContent: say({ month: 'long' }) }),
          el('ul', {}, ...next.map((event) => el('li', {}, el('b', { textContent: new Date(event.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ' ' }), event.title))))];
      },
    },
    files: {
      label: 'Files', at: [[-1, .85, -3]],
      make: () => [el('section', { className: 'folder' }, el('ul', {}, ...[['README', '#readme'], ['How to set it up', '/blob/main/docs/SETUP.md'], ['Every request it makes', '/blob/main/docs/PRIVACY.md'], ['What was tested', '/blob/main/docs/TESTING.md'], ['Changelog', '/blob/main/CHANGELOG.md'], ['Licence', '/blob/main/LICENSE']].map(([text, path]) => el('li', {}, link(text, REPO + path)))))],
    },
    sketches: {
      label: 'Sketches', whole: true,
      make() {
        const stage = document.querySelector('.stage'), paper = el('canvas', { className: 'paper', 'aria-label': 'The page, to draw on' }), density = Math.min(2, devicePixelRatio);
        paper.width = stage.clientWidth * density; paper.height = stage.clientHeight * density;
        const pen = paper.getContext('2d'); let last = null;
        pen.scale(density, density); pen.lineCap = pen.lineJoin = 'round'; pen.lineWidth = 8;
        const at = (event) => { const box = paper.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
        const line = (to) => { pen.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink'); pen.beginPath(); pen.moveTo(...last); pen.lineTo(...to); pen.stroke(); last = to; };
        paper.onpointerdown = (event) => { paper.setPointerCapture(event.pointerId); last = at(event); line(last); };
        paper.onpointermove = (event) => { if (last) line(at(event)); };
        paper.onpointerup = paper.onpointercancel = () => { last = null; };
        const tools = el('div', { className: 'tools' }, el('button', { textContent: 'Wipe it clean', onclick: () => pen.clearRect(0, 0, paper.width, paper.height) }), el('button', { textContent: 'Put the pen away', onclick: () => api.toggle('sketches') }));
        return [paper, tools];
      },
    },
    browser: {
      label: 'Browser', at: [[1, .1, 1]],
      make: () => [el('section', { className: 'browser' }, el('p', { textContent: 'dekko.aroice.in' }), el('div', {}, el('iframe', { src: location.pathname, title: 'This page, inside this page' })))],
    },
    'team-chat': {
      label: 'Team chat', at: [[1, .2, -1]],
      make() {
        const faces = [['Maya', '#ffd23f'], ['Theo', '#ff8a70'], ['Sam', '#8fe3c0'], ['You', '#c4b0ff']].map(([name, colour]) => { const node = el('div', {}, el('span', {}, eye(), eye()), el('p', { textContent: name === 'Sam' ? 'Sam, up late' : name })); node.style.setProperty('--sky', colour); node.classList.toggle('dozing', name === 'Sam'); return node; });
        return [el('section', { className: 'call' }, ...faces, el('button', { textContent: 'Leave', onclick: () => api.quit('team-chat') }))];
      },
    },
    music: {
      label: 'Music', at: [[1, .25, 2]],
      make: () => [el('section', { className: 'record' }, el('button', { 'aria-label': 'Play or pause', onclick: () => mac.run('play') }, el('i', { className: 'disc' }), el('img', { alt: '', draggable: false })), el('h3'), el('p'))],
    },
    charts: { label: 'Charts', whole: true, make: () => [el('div', { className: 'bars', 'aria-hidden': 'true' }, ...Array.from({ length: 36 }, () => el('i')))] },
    settings: {
      label: 'Settings', at: [[1, .6, -3]],
      make() {
        const eyes = document.getElementById('eyes');
        const slide = (text, min, max, step, value, change) => { const input = el('input', { type: 'range', min, max, step }); input.value = value; input.oninput = () => change(Number(input.value)); return el('label', {}, text, input); };
        return [el('section', { className: 'knobs' },
          slide('How many eyes', 1, 7, 1, eyes.children.length, (count) => { while (eyes.children.length > count) eyes.lastChild.remove(); while (eyes.children.length < count) eyes.append(eye()); eyes.style.setProperty('--crowd', Math.min(1, 3.4 / count)); }),
          slide('How big', .5, 1.35, .01, eyes.style.getPropertyValue('--big') || 1, (big) => eyes.style.setProperty('--big', big)),
          slide('How big the pupils', .5, 1.9, .01, eyes.style.getPropertyValue('--wide') || 1, (wide) => eyes.style.setProperty('--wide', wide)))];
      },
    },
  };

  // ---- where they lie: beside the phone, or under it where there is no beside
  function settle(node, [side, down, turn = 0, off = 0], index) {
    const base = room.getBoundingClientRect(), box = phone.getBoundingClientRect(), look = phone.parentNode.getBoundingClientRect(), beside = (base.width - box.width) / 2;
    const above = look.top - base.top - 20, tall = box.bottom + 90 - look.top, print = node.classList.contains('print');
    if (print && beside > 170) node.style.width = Math.max(120, Math.min(218, beside - 30, tall / 3 - 46)) + 'px';
    const width = node.offsetWidth, height = node.offsetHeight;
    let x, y;
    if (beside > 170) {
      // where it would like to be, or the place in the two margins where it covers least
      const taken = print ? [] : [...open.values()].filter((app) => app.shown).flatMap((app) => app.nodes).filter((other) => other !== node && other.classList.contains('thing') && !other.hidden);
      const covered = (left, high) => taken.reduce((sum, other) => sum + Math.max(0, Math.min(left + width, other.offsetLeft + other.offsetWidth) - Math.max(left, other.offsetLeft)) * Math.max(0, Math.min(high + height, other.offsetTop + other.offsetHeight) - Math.max(high, other.offsetTop)), 0);
      const places = [[side, down], ...[side, -side].flatMap((there) => [0, .25, .5, .75, 1].map((part) => [there, part]))].map(([there, part]) => {
        const left = Math.max(8, Math.min(base.width - width - 8, (there < 0 ? beside / 2 : base.width - beside / 2) - width / 2 + off * Math.max(0, beside - width))), high = above + part * (tall - height);
        return { left, high, cost: covered(left, high) };
      });
      const best = places.reduce((least, place) => (place.cost < least.cost - 400 ? place : least));
      x = best.left; y = best.high;
    } else if (print) {
      x = base.width / 2 + (index % 2 ? 6 : -width - 6);
      y = note.getBoundingClientRect().bottom - base.top + 16 + Math.floor(index / 2) * (height + 12);
    } else {
      x = (base.width - width) / 2;
      y = note.getBoundingClientRect().bottom - base.top + 16;
    }
    node.style.left = Math.max(8, Math.min(base.width - width - 8, x)) + 'px';
    node.style.top = y + 'px';
    node.style.rotate = turn + 'deg';
  }

  function fly(node, out, delay) {
    if (calm) return Promise.resolve();
    const box = phone.getBoundingClientRect(), at = node.getBoundingClientRect();
    const start = { transform: `translate(${box.left + box.width / 2 - at.left - at.width / 2}px, ${box.top + box.height / 2 - at.top - at.height / 2}px) scale(.06)`, opacity: .3 }, end = { transform: 'none', opacity: 1 };
    return node.animate(out ? [start, end] : [end, start], { duration: out ? 560 : 240, delay, easing: out ? 'cubic-bezier(.2, 1.3, .35, 1)' : 'ease-in', fill: 'backwards' }).finished.catch(() => {});
  }

  function draggable(node) {
    node.addEventListener('pointerdown', (event) => {
      raise(node.dataset.app);
      node.style.zIndex = ++top;
      if (event.button || event.pointerType === 'touch' || event.target.closest('a, button, input, textarea, iframe')) return;
      const from = [event.clientX - node.offsetLeft, event.clientY - node.offsetTop];
      const move = (now) => { node.style.left = now.clientX - from[0] + 'px'; node.style.top = now.clientY - from[1] + 'px'; };
      node.setPointerCapture(event.pointerId);
      node.classList.add('held');
      node.addEventListener('pointermove', move);
      node.addEventListener('lostpointercapture', () => { node.removeEventListener('pointermove', move); node.classList.remove('held'); }, { once: true });
    });
  }

  function raise(name) {
    const app = open.get(name);
    front = name;
    app.order = ++top;
    if (!KINDS[name].whole) for (const node of app.nodes) node.style.zIndex = ++top;
  }

  function show(name) {
    const kind = KINDS[name];
    let app = open.get(name);
    if (!app) {
      app = { shown: false, alive: true };
      app.nodes = kind.make(() => app.alive);
      open.set(name, app);
      for (const node of app.nodes) {
        node.dataset.app = name;
        if (kind.whole) { document.querySelector('.stage').append(node); continue; }
        node.classList.add('thing');
        node.setAttribute('role', 'group');
        node.setAttribute('aria-label', kind.label);
        node.prepend(el('button', { className: 'shut', 'aria-label': 'Quit ' + kind.label, onclick: () => api.quit(name) }));
        draggable(node);
        room.append(node);
      }
    }
    const fresh = !app.shown;
    app.shown = true;
    raise(name);
    app.nodes.forEach((node, i) => {
      node.hidden = false;
      if (!fresh || kind.whole) return;
      if (!node.style.left) settle(node, kind.at[i], i);
      fly(node, true, i * 55);
    });
    if (!kind.whole) api.onLook(app.nodes[app.nodes.length - 1]);
    api.refresh();
  }

  async function putBack(name, quit) {
    const app = open.get(name);
    if (!app) return;
    app.shown = false;
    if (quit) { app.alive = false; open.delete(name); }
    if (front === name) front = [...open].filter(([, item]) => item.shown).sort((a, b) => b[1].order - a[1].order)[0]?.[0] || null;
    await Promise.all(app.nodes.map((node, i) => (KINDS[name].whole || node.hidden ? null : fly(node, false, i * 25))));
    if (app.shown) return;      // tapped again meanwhile
    for (const node of app.nodes) quit ? node.remove() : node.hidden = true;
  }

  document.addEventListener('keydown', (event) => {
    const node = event.key === 'Escape' && document.activeElement.closest('.thing');
    if (node) api.toggle(node.dataset.app);
  });

  return Object.assign(api, {
    labels: Object.fromEntries(Object.entries(KINDS).map(([name, kind]) => [name, kind.label])),
    start(computer) { mac = computer; },
    isShown: (name) => !!open.get(name)?.shown,
    /** A tap on the phone. True when it is on the page now, false when it went back into the phone. */
    toggle(name) {
      if (front === name && open.get(name)?.shown) { putBack(name, false); return false; }
      show(name);
      return true;
    },
    quit(name) { putBack(name, true); api.onQuit(name); },
    /** The things that show what the computer is doing. */
    refresh() {
      const record = open.get('music')?.nodes[0], media = mac.data.state.media;
      if (record) {
        record.querySelector('img').src = mac.data.push['dekko-cover'].data;
        record.querySelector('h3').textContent = media.title;
        record.querySelector('p').textContent = media.artist;
      }
      for (const node of open.get('photos')?.nodes || []) node.classList.toggle('done', isDone(Number(node.dataset.task)));
    },
    /** One frame of the charts: `heights` from 0 to 1, or nothing for the computer's own quiet. */
    chart(heights) {
      const bars = open.get('charts');
      if (!bars?.shown) return false;
      [...bars.nodes[0].children].forEach((bar, i, all) => { bar.style.transform = `scaleY(${heights ? heights[Math.floor(i * heights.length / all.length)] : .1 + .06 * Math.sin(performance.now() / 700 + i * .5) + .04 * Math.sin(performance.now() / 260 + i * 1.7)})`; });
      return true;
    },
  });
})();
