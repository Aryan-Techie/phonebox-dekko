// The settings page. It keeps config.json as the user wrote it and changes only what is touched here.
const $ = (id) => document.getElementById(id);
const key = location.hash.slice(1);

let state, config, saved, pictures = { grid: [], dock: [], more: [] }, chosen = null, onPage = -1, view = 'shortcuts', onTablet = false;

async function ask(what, body = {}) {
  let response;
  try {
    response = await fetch('/api/' + what, { method: 'POST', headers: { 'X-Dekko-Key': key }, body: JSON.stringify(body) });
  } catch { throw new Error('This page has lost its program. Open the settings from the terminal again.'); }
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

function el(name, more = {}, ...children) {
  const node = document.createElement(name);
  for (const [k, value] of Object.entries(more)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), value);
    else if (k in node && typeof value !== 'string') node[k] = value;
    else node.setAttribute(k, value);
  }
  return fill(node, ...children);
}

/** Puts these in place of what is there. Leaves out what is null. */
function fill(node, ...children) { node.replaceChildren(...children.filter((child) => child != null)); return node; }

/** Draws a part again and leaves the keyboard where it was: on what has the same name, or else in the same place. */
function redraw(box, draw) {
  const all = () => [...box.querySelectorAll('button, input, select, textarea')];
  const name = (node) => node.tagName + (node.getAttribute('aria-label') || node.closest('.field')?.firstChild.textContent || node.textContent);
  const before = all(), at = before.indexOf(document.activeElement), was = at >= 0 && name(before[at]);
  draw();
  if (at < 0) return;
  const after = all(), alike = after.filter((node) => name(node) === was);
  (alike.length === 1 ? alike[0] : after[at])?.focus({ preventScroll: true });
}

function drawing(name) {
  const box = document.createElement('template');
  box.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + GLYPHS[name] + '</svg>';   // Dekko's own drawings
  return box.content.firstChild;
}

function iconOf(look) {
  const node = el('div', { class: 'icon' });
  if (!look) return node;
  if (look.icon) node.style.background = `url("${look.icon}") center / contain no-repeat`;
  else {
    node.style.background = `linear-gradient(160deg, ${look.colors[0]}, ${look.colors[1]})`;
    node.append(look.glyph ? drawing(look.glyph) : look.letter);
  }
  return node;
}

let noted = 0;      // when something was said that the preview, which may come a moment later, does not talk over
function say(text, wrong = false) { $('status').textContent = text; $('status').classList.toggle('wrong', wrong); }
function note(text, wrong) { noted = Date.now(); say(text, wrong); }

// ---- settings by path. What is not in the file has the default's value, and stays out of the file until it is changed.

const dig = (tree, path) => path.split('.').reduce((node, name) => (node == null ? undefined : node[name]), tree);
const get = (path) => dig(config, path) ?? dig(state.defaults, path);
function set(path, value) {
  const names = path.split('.'), last = names.pop();
  names.reduce((node, name) => (node[name] ??= {}), config)[last] = value;
  changed();
}

// ---- after every change: the buttons, and the preview a moment later

let waiting, asked = 0;
/** What is still missing, in words, or nothing. */
function unfinished() {
  const all = [-1, ...more().keys()].flatMap((n) => [...items('grid', n), ...items('dock', n)]);
  const open = all.find((item) => ['', 'https://'].includes(String(opens(item)).trim())), empty = more().find((page) => !page.grid?.length && !page.dock?.length);
  if (open) return `“${open.name}” does nothing yet. ${KINDS[kindOf(open)].missing}`;
  return more().some((page) => !page.name) ? 'A page has no name yet.' : empty && `“${empty.name}” has no tiles yet. Add one below, or drag one onto its name.`;
}
function changed() {
  const isNew = JSON.stringify(config) !== saved;
  $('apply').disabled = (!isNew && state.installed) || Boolean(unfinished());
  $('undo').hidden = !isNew;
  soon(250);
}

/** One preview at a time: the last wish counts, and one that was asked for before says nothing any more. */
function soon(ms) {
  asked++;
  clearTimeout(waiting);
  waiting = setTimeout(preview, ms);
}

async function preview() {
  const turn = ++asked, open = unfinished();
  if (open) return say(open);
  try {
    const answer = await ask('preview', { config });
    if (turn !== asked) return;
    pictures = answer.pictures;
    if ($('show').open) { drawLeftOut(); redrawPicture(); }
    if (view in answer && !answer[view]) view = 'shortcuts';
    $('preview').src = `/preview/${answer.page}?bare&page=${view === 'shortcuts' && onPage >= 0 ? 'more-' + pictures.more[onPage].id : view}`;
    if (Date.now() - noted > 5000) say(JSON.stringify(config) !== saved ? 'Changed. Nothing is on the phone until you apply.' : state.installed ? 'Everything is applied.' : 'Dekko is not installed yet. Apply installs it.');
    drawDeck();
    drawViews(answer);
    if (answer.building) { say('Building the tool that reads the icons. This takes a minute, the first time only.'); soon(3000); }
  } catch (error) { if (turn === asked) say(error.message, true); }
}

function drawViews({ stopwatch, tasks, agents }) {
  const views = [['shortcuts', 'Shortcuts'], tasks && ['tasks', 'Tasks'], stopwatch && ['stopwatch', 'Stopwatch'], ['music', 'Music'], agents && ['agents', 'Agents'], ['controls', state.linux ? 'Controls' : 'Mac controls'], ['standby', 'Standby']].filter(Boolean);
  redraw($('views'), () => $('views').replaceChildren(...views.map(([name, label]) => el('button', { 'aria-pressed': String(view === name), onclick: () => { view = name; soon(0); } }, label)),
    el('button', { id: 'tablet', 'aria-pressed': String(onTablet), onclick: () => showTablet(!onTablet) }, 'On a tablet')));
}

function fitPhone() {
  $('phone').classList.toggle('tablet', onTablet);
  $('preview').style.transform = `scale(${$('phone').clientWidth * .97 / (onTablet ? 1024 : 780)})`;
}

function showTablet(on) {
  onTablet = on;
  fitPhone();
  $('tablet')?.setAttribute('aria-pressed', String(on));
}

// ---- the grid and the dock

const more = () => config.shortcuts?.more || [];
const page = (n = onPage) => (n < 0 ? (config.shortcuts ??= {}) : more()[n]);
const ownDock = (n = onPage) => n < 0 || Boolean(page(n).dock);      // a further page without one keeps the first page's
const pageOf = (part) => (ownDock() || part === 'grid' ? onPage : -1);      // whose tiles this page shows there
const items = (part, n = onPage) => (part === 'dock' && !ownDock(n) ? [] : (page(n)[part] ??= []));
const looks = (part, n = onPage) => { const shown = n < 0 ? pictures : (pictures.more[n] ??= {}); return (shown[part] ??= []); };
const same = (a, b) => a && b && a.part === b.part && a.at === b.at;

function move(from, to) {
  if (from.part !== to.part && items(to.part).length >= state.most[to.part]) return say(`The ${to.part} holds at most ${state.most[to.part]}.`, true);
  const [item] = items(from.part).splice(from.at, 1);
  const [look] = looks(from.part).splice(from.at, 1);
  const at = Math.min(to.at, items(to.part).length);
  items(to.part).splice(at, 0, item);
  looks(to.part).splice(at, 0, look);
  chosen = { part: to.part, at };
  drawDeck();
  drawEditor();
  changed();
}

/** Opens a page of tiles, here and in the preview. */
function turnTo(n) {
  onPage = n;
  chosen = null;
  view = 'shortcuts';
  drawDeck();
  drawEditor();
  soon(0);
}

/** Puts a tile of this page on another one. */
function send(from, n) {
  if (n === onPage) return;
  if (items('grid', n).length >= state.most.grid) return say(`The grid of “${n < 0 ? 'First page' : page(n).name}” holds at most ${state.most.grid}.`, true);
  items('grid', n).push(...items(from.part).splice(from.at, 1));
  looks('grid', n).push(...looks(from.part).splice(from.at, 1));
  turnTo(n);
  chosen = { part: 'grid', at: items('grid').length - 1 };
  drawDeck();
  drawEditor();
  changed();
}

function drawSheets() {
  const tab = (n, name) => {
    const button = el('button', { 'aria-pressed': String(n === onPage), onclick: () => turnTo(n),
      ondragover: (event) => { if (!dragged) return; event.preventDefault(); button.classList.add('drop'); },
      ondragleave: () => button.classList.remove('drop'),
      ondrop: (event) => { event.preventDefault(); button.classList.remove('drop'); const from = dragged; dragged = null; if (from) send(from, n); } }, name || 'No name');
    return button;
  };
  redraw($('sheets'), () => fill($('sheets'), more().length ? tab(-1, 'First page') : null, ...more().map((one, n) => tab(n, one.name)),
    more().length < state.most.more ? el('button', { onclick: addPage }, 'Add a page') : null));
  $('sheet').hidden = onPage < 0;
  $('dock-name').hidden = $('dock').hidden = !ownDock();
  if (onPage < 0) return $('sheet').replaceChildren();
  const swap = (step) => { for (const list of [more(), pictures.more]) list.splice(onPage + step, 0, ...list.splice(onPage, 1)); turnTo(onPage + step); changed(); };
  redraw($('sheet'), () => fill($('sheet'),
    field('Name of this page', el('input', { value: page().name, maxLength: 200, oninput: (event) => { page().name = event.target.value.trim(); $('sheets').children[onPage + 1].textContent = page().name || 'No name'; changed(); } })),
    el('label', { class: 'switch' }, el('span', {}, el('b', {}, 'Keep the dock of the first page'), el('small', {}, 'As on the home screen of a phone. Off: this page has its own, or none')),
      el('input', { type: 'checkbox', role: 'switch', checked: !ownDock(), disabled: Boolean(page().dock?.length), onchange: (event) => { if (event.target.checked) delete page().dock; else page().dock = []; chosen = null; drawDeck(); drawEditor(); changed(); } })),
    el('div', { class: 'row' },
      el('button', { disabled: onPage === 0, onclick: () => swap(-1) }, 'Move page left'),
      el('button', { disabled: onPage === more().length - 1, onclick: () => swap(1) }, 'Move page right'),
      el('button', { class: 'danger', onclick: () => { more().splice(onPage, 1); pictures.more.splice(onPage, 1); if (!more().length) delete config.shortcuts.more; turnTo(onPage - 1); changed(); } }, 'Remove this page'))));
}

function addPage() {
  page(-1).more ??= [];
  more().push({ name: `Page ${more().length + 2}`, grid: [] });
  pictures.more[more().length - 1] = { grid: [], dock: null };
  turnTo(more().length - 1);
  changed();
  $('sheet').querySelector('input').select();
}

let dragged = null;
function drawDeck() {
  drawSheets();
  for (const part of ['grid', 'dock']) {
    $(part + '-count').textContent = `${items(part).length} of ${state.most[part]}`;
    redraw($(part), () => $(part).replaceChildren(...items(part).map((item, at) => {
      const place = { part, at };
      const clear = () => tile.classList.remove('target', 'drop');
      const tile = el('button', {
        class: 'tile', draggable: true, 'aria-pressed': String(Boolean(same(chosen, place))), title: opens(item) || '',
        onclick: () => { chosen = same(chosen, place) ? null : place; drawDeck(); drawEditor(); },
        onkeydown: (event) => {
          const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
          if (!step || !event.altKey || at + step < 0 || at + step >= items(part).length) return;
          event.preventDefault();
          move(place, { part, at: at + step });
          $(part).children[at + step].focus();
        },
        ondragstart: (event) => { dragged = place; event.dataTransfer.setData('text/plain', item.name); tile.classList.add('dragged'); },
        ondragend: () => { dragged = null; drawDeck(); },
        ondragover: (event) => { event.preventDefault(); tile.classList.add(dragged ? 'target' : 'drop'); },
        ondragleave: clear,
        ondrop: (event) => {
          event.preventDefault();
          event.stopPropagation();
          clear();
          if (!dragged) return takePicture(item, event.dataTransfer.files[0]);
          const from = dragged, after = from.part === part && from.at < at;
          dragged = null;
          if (!same(from, place)) move(from, { part, at: after ? at - 1 : at });
        },
      }, iconOf(looks(part)[at]), el('span', {}, item.name || 'No name'));
      return tile;
    })));
  }
}
for (const part of ['grid', 'dock']) {      // the free room after the last one
  $(part).addEventListener('dragover', (event) => event.preventDefault());
  $(part).addEventListener('drop', (event) => {
    event.preventDefault();
    if (dragged) move(dragged, { part, at: items(part).length - (dragged.part === part ? 1 : 0) });
    dragged = null;
  });
}

function add(item) {
  const part = items('grid').length < state.most.grid || !ownDock() ? 'grid' : 'dock';
  if (items(part).length >= state.most[part]) return say(`This page is full. Remove one first${more().length < state.most.more ? ', or add a page' : ''}.`, true);
  items(part).push(item);
  chosen = { part, at: items(part).length - 1 };
  drawDeck();
  drawEditor();
  changed();
}

async function takePicture(item, file) {
  if (!file) return;
  const data = await new Promise((done) => { const reader = new FileReader(); reader.onload = () => done(reader.result.split(',')[1]); reader.readAsDataURL(file); });
  try {
    item.icon = (await ask('icon', { data })).path;
    delete item.glyph;
    drawEditor();
    changed();
  } catch (error) { say(error.message, true); }
}

// ---- one shortcut

const KINDS = {
  app: { add: 'App' },
  url: { add: 'Website', make: () => ({ name: 'New site', url: 'https://' }), missing: 'Type its address.' },
  run: { add: 'Command', make: () => ({ name: 'New command', run: '' }), missing: 'Type its command.', label: 'Command', placeholder: 'cd ~/Projects/site && make publish',
    hint: () => 'As you would type it in a terminal. A tap runs it, the phone shows a dot until it ends and then a tick or a cross, and a hold stops it. Only its name goes to the phone.' },
  keys: { add: 'Keys', make: () => ({ name: 'New keys', keys: '' }), missing: 'Press or type its keys.', label: 'Keys', placeholder: 'ctrl+shift+m', hint: () => 'A tap presses them in the app you are working in. For several, one after another, type commas between them.' },
  path: { add: 'File or folder', make: () => ({ name: 'New folder', path: '~/' }), missing: 'Type its path.', label: 'File or folder', placeholder: '~/Projects', hint: () => 'Its full path. ~ is your home folder.' },
  shortcut: { add: 'Apple Shortcut', mac: true, make: () => ({ name: 'New shortcut', shortcut: '' }), missing: 'Type or pick its name.', label: 'Shortcut', placeholder: 'Its name in the Shortcuts app', hint: () => 'A tap runs it, a hold stops it.' },
};
const kindOf = (item) => Object.keys(KINDS).find((kind) => kind in item);
const opens = (item) => item[kindOf(item)];

/** What a tap opens, as something to change. */
function target(item) {
  const kind = kindOf(item);
  if (kind === 'app') return field('App', el('div', {}, el('span', {}, item.app), el('button', { onclick: () => pickApp((name) => { if (item.name === item.app) item.name = name; item.app = name; drawEditor(); changed(); }) }, 'Choose another')),
    state.apps.some((app) => app.name === item.app) || /[/.]/.test(item.app) ? null : 'There is no app with this name on this ' + state.computer + '.');
  if (kind === 'url') return field('Address', el('input', { type: 'url', value: item.url, placeholder: 'https://', oninput: (event) => { item.url = event.target.value.trim(); changed(); } }),
    state.linux ? 'A tap shows its window, or opens it. A hold closes it.' : 'A tap shows its open tab, or opens it. A hold closes that tab.');
  const { label, placeholder, hint } = KINDS[kind];
  const input = el('input', { value: item[kind], placeholder, spellcheck: 'false', autocomplete: 'off', oninput: () => { item[kind] = input.value; changed(); } });
  if (kind === 'keys') return field(label, el('div', { class: 'keys' }, input, keysFrom(input)), hint());
  if (kind !== 'shortcut') return field(label, input, hint());
  const names = el('datalist', { id: 'apple-shortcuts' });
  input.setAttribute('list', names.id);
  ask('shortcuts').then((answer) => names.replaceChildren(...answer.names.map((value) => el('option', { value }))), () => {});
  return field(label, el('div', {}, input, names), hint());
}

// ---- keys, taken from the keyboard

const KEY_NAMES = { ' ': 'space', Escape: 'esc', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const KEY_CODES = { Minus: 'minus', Equal: 'equals', Comma: 'comma', Period: 'period', Slash: 'slash', Semicolon: 'semicolon', BracketLeft: 'bracketleft', BracketRight: 'bracketright',
  NumpadAdd: 'numpadadd', NumpadSubtract: 'numpadsubtract', NumpadMultiply: 'numpadmultiply', NumpadDivide: 'numpaddivide', NumpadDecimal: 'numpaddecimal', NumpadEnter: 'numpadenter' };
/** The combination of a keydown as config.json has it, or null while only Shift and the like are down. */
function combination(event) {
  if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) return null;
  const number = /^(?:Digit|(Numpad))(\d)$/.exec(event.code);
  const key = KEY_CODES[event.code] || (number && (number[1] ? 'numpad' : '') + number[2]) || KEY_NAMES[event.key]
    || (/^[a-z]$/i.test(event.key) ? event.key : event.key.length > 1 ? event.key : event.code.replace(/^Key/, ''));      // Alt makes other letters of them
  const held = [event.ctrlKey && 'ctrl', event.altKey && 'alt', event.shiftKey && 'shift', event.metaKey && (state.computer === 'Mac' ? 'cmd' : 'win')];
  return [...held.filter(Boolean), key.toLowerCase()].join('+');
}
function keysFrom(input) {
  const button = el('button', { 'aria-pressed': 'false' }, 'Press them');
  const listen = (on) => { button.setAttribute('aria-pressed', String(on)); button.textContent = on ? 'Press the keys now' : 'Press them'; };
  button.addEventListener('click', () => listen(true));
  button.addEventListener('blur', () => listen(false));
  button.addEventListener('keydown', (event) => {
    if (button.getAttribute('aria-pressed') !== 'true') return;
    event.preventDefault();
    const pressed = combination(event);
    if (!pressed) return;
    listen(false);
    input.value = pressed;
    input.dispatchEvent(new Event('input'));
  });
  return button;
}

function field(label, control, hint) {
  const name = el('label', {}, label);
  const first = control.matches('input, select, textarea') ? control : control.querySelector('input, select, textarea');
  if (first) { first.id ||= 'f' + Math.random().toString(36).slice(2); name.htmlFor = first.id; }
  return el('div', { class: 'field' }, name, control, hint ? el('p', { class: 'hint' }, hint) : null);
}

function drawEditor() {
  const box = $('editor'), item = chosen && items(chosen.part)[chosen.at];
  box.hidden = !item;
  if (!item) return box.replaceChildren();
  const { part, at } = chosen, other = part === 'grid' ? 'dock' : 'grid';
  const put = (name, value) => { if (value === '' || value == null) delete item[name]; else item[name] = value; changed(); };
  const file = el('input', { type: 'file', accept: state.iconFiles.join(), hidden: true, onchange: () => takePicture(item, file.files[0]) });
  const colours = item.colours || ['#5e5ce6', '#3634a3'];
  const colour = (i, name) => el('input', { type: 'color', value: colours[i], 'aria-label': name, oninput: (event) => { colours[i] = event.target.value; put('colours', [...colours]); } });
  redraw(box, () => fill(box,
    field('Name', el('input', { value: item.name || '', maxLength: 200, oninput: (event) => { item.name = event.target.value; $(part).children[at].lastChild.textContent = item.name; changed(); } })),
    target(item),
    'url' in item ? field('Open when the address has', el('input', { value: item.match || '', placeholder: 'left empty: the same site', oninput: (event) => put('match', event.target.value.trim()) })) : null,
    'url' in item && get('browsers').length > 1 ? field('Browser', el('select', { onchange: (event) => put('browser', event.target.value) },
      ...get('browsers').map((name) => el('option', { selected: name === (item.browser || get('browsers')[0]) }, name)))) : null,
    field('Icon', el('div', {}, file, el('button', { onclick: () => file.click() }, 'Choose a picture'),
      item.icon || item.glyph ? el('button', { onclick: () => { delete item.icon; delete item.glyph; delete item.colours; drawEditor(); changed(); } }, item.app ? 'Back to the app’s own' : 'Back to the usual one') : null),
      `PNG, ${{ Mac: 'ICNS', PC: 'ICO' }[state.computer] || 'SVG'}, JPEG or WebP, any size. macosicons.com has many, free for personal use.`),
    field('Or a drawing', el('div', { class: 'glyphs' }, ...state.glyphs.map((name) => el('button', { title: name, 'aria-label': name, 'aria-pressed': String(item.glyph === name),
      onclick: () => { item.glyph = name; delete item.icon; drawEditor(); changed(); } }, drawing(name))))),
    item.icon || (('app' in item || 'path' in item) && !item.glyph) ? null : field('Its colours', el('div', {}, colour(0, 'Top colour'), colour(1, 'Bottom colour'))),
    more().length ? field('On page', el('select', { onchange: (event) => send(chosen, Number(event.target.value)) }, ...[-1, ...more().keys()].map((n) => el('option', { value: String(n), selected: n === onPage }, n < 0 ? 'First page' : page(n).name || 'No name')))) : null,
    el('div', { class: 'row' },
      el('button', { disabled: at === 0, onclick: () => move(chosen, { part, at: at - 1 }) }, 'Move left'),
      el('button', { disabled: at === items(part).length - 1, onclick: () => move(chosen, { part, at: at + 1 }) }, 'Move right'),
      ownDock() ? el('button', { onclick: () => move(chosen, { part: other, at: items(other).length }) }, `Move to the ${other}`) : null,
      el('button', { class: 'danger', onclick: () => { items(part).splice(at, 1); looks(part).splice(at, 1); chosen = null; drawDeck(); drawEditor(); changed(); } }, 'Remove'))));
}

// ---- the apps on this computer. An icon is read when its app comes into view, a few at a time.

const known = new Map(), queue = [];
let reading = 0;
async function read() {
  while (reading < 4 && queue.length) {
    const [name, tile] = queue.shift();
    reading++;
    ask('picture', { app: name }).then(({ icon }) => { known.set(name, icon); if (icon) tile.firstChild.replaceWith(iconOf({ icon })); }, () => {}).finally(() => { reading--; read(); });
  }
}
const seen = new IntersectionObserver((entries) => {
  for (const entry of entries.filter((item) => item.isIntersecting)) {
    seen.unobserve(entry.target);
    queue.push([entry.target.title, entry.target]);
  }
  read();
});

let take = () => {};
function pickApp(then) { take = then; $('search').value = ''; listApps(); $('apps').showModal(); }
function listApps() {
  const wanted = $('search').value.trim().toLowerCase();
  seen.disconnect();
  queue.length = 0;
  $('found').replaceChildren(...state.apps.filter((app) => app.name.toLowerCase().includes(wanted)).map(({ name }) => {
    const tile = el('button', { class: 'tile', title: name, onclick: () => { $('apps').close(); take(name); } }, iconOf(known.get(name) && { icon: known.get(name) }), el('span', {}, name));
    if (!known.has(name)) seen.observe(tile);
    return tile;
  }));
}

// ---- everything else

function lever(name, hint, checked, then) {
  const input = el('input', { type: 'checkbox', role: 'switch', checked, onchange: () => then(input.checked) });
  return el('label', { class: 'switch' }, el('span', {}, el('b', {}, name), el('small', {}, hint)), input);
}
const flick = (path, name, hint, then) => lever(name, hint, get(path), (on) => { set(path, on); then?.(); });
const text = (path, label, hint, more = {}) => field(label, el('input', { value: get(path) ?? '', ...more, onchange: (event) => set(path, event.target.value.trim() || (more.empty === undefined ? null : more.empty)) }), hint);
const minutes = (path, label, hint, most) => field(label, el('input', { type: 'number', min: '0', max: String(most), value: String(get(path)), onchange: (event) => set(path, Number(event.target.value)) }), hint);
function list(path, label, hint, button, kind = String) {
  const input = el('input', { value: get(path).join(', '), onchange: () => set(path, input.value.split(',').map((part) => part.trim()).filter(Boolean).map(kind)) });
  return field(label, button ? el('div', {}, input, button) : input, hint);
}
const choice = (path, label, options, then, hint) => field(label, el('select', { onchange: (event) => { set(path, event.target.value); then?.(); } }, ...options.map(([value, name]) => el('option', { value, selected: get(path) === value }, name))), hint);
const section = (name, ...children) => fill(el('section', {}), el('h2', {}, name), ...children);

let answers = null;      // which agents may ask on the phone, once PhoneBox has said it
/** PhoneBox's own switches: they stand in no file of Dekko's and work at once, without Apply. */
function asking() {
  const change = (agent, done) => async (on) => {
    try { answers = await ask('answers', { agent, on }); note(on ? done : 'Done. It asks only on the computer again.'); } catch (error) { note(error.message, true); }
    drawParts();
  };
  return !answers ? [] : [
    lever('Allow or deny Claude Code on the phone', 'What it wants to run comes up over every page, with two buttons. If nobody taps, it asks in the terminal as before. Works at once, and only in PhoneBox’s Android app, not on an iPhone or iPad',
      answers.claude, change('claude', 'Done. Sessions of Claude Code that you start from now on ask on the phone, too.')),
    lever('Allow or deny Codex on the phone', 'The same for Codex. It wants you to trust the hook once: type /hooks in a new session', answers.codex, change('codex', 'Done. Now start a new session of Codex, type /hooks and trust the hook of PhoneBox.')),
  ];
}

function token() {
  if (state.token) return field('Todoist token', el('div', {}, el('span', {}, 'Saved on this ' + state.computer), el('button', { onclick: () => { state.token = false; drawParts(); } }, 'Replace')));
  const input = el('input', { type: 'password', autocomplete: 'off', placeholder: 'API token' });
  return field('Todoist token', el('div', {}, input, el('button', { onclick: async () => { try { await ask('token', { token: input.value }); state.token = true; drawParts(); say('Token saved.'); } catch (error) { say(error.message, true); } } }, 'Save')),
    `In Todoist: Settings, Integrations, Developer. It is kept in a file on this ${state.computer} that only you can read, and never goes to the phone.`);
}

/** A file or a folder, with the vaults Obsidian knows to choose from. */
function whereNotes() {
  const input = el('input', { value: get('tasks.notes') ?? '', placeholder: '~/Notes', spellcheck: 'false', autocomplete: 'off', onchange: () => set('tasks.notes', input.value.trim() || null) });
  input.setAttribute('list', 'vaults');
  return field('File or folder', el('div', {}, input, el('datalist', { id: 'vaults' }, ...state.vaults.map((value) => el('option', { value })))),
    'A Markdown file, a todo.txt or a folder of notes, such as an Obsidian vault. A task is a line that begins with “- [ ]”. Dates, priorities and repeats work as in Obsidian’s Tasks plugin. Nothing leaves this ' + state.computer + ' but the texts for your phone.');
}

const lists = () => list('tasks.lists', 'Only these lists', 'Their names in Reminders, with commas between them. Empty shows all. macOS asks for your reminders once, after you press Apply. Nothing leaves this Mac but the texts for your phone.');

/** macOS asks before anything reads these folders, and that question must not come out of nowhere. Windows tells nobody which folder a program works in. */
const branch = () => (state.linux ? choice('agents.branch', 'Git branch', [['auto', 'Shown'], ['never', 'Not shown']])
  : choice('agents.branch', 'Git branch', [['auto', 'Shown'], ['always', 'Shown, also for projects in Documents'], ['never', 'Not shown']], drawParts,
    { auto: 'Not for projects in Documents, Desktop, Downloads or on another disk: macOS would ask you first', always: 'macOS asks once whether dekko-mac may read these folders, and maybe again after an update' }[get('agents.branch')]));

function calendars() {
  const groups = get('meetings.calendars').map((group) => ({ ...group }));
  const write = () => set('meetings.calendars', groups.filter((group) => group.name && group.include.length));
  const redraw = () => { rows.replaceChildren(...groups.map((group, i) => el('div', { class: 'row' },
    el('input', { value: group.name, placeholder: 'Name, such as Work', 'aria-label': 'Name of the group', style: 'flex:1', onchange: (event) => { group.name = event.target.value.trim(); write(); } }),
    el('input', { value: group.include.join(', '), placeholder: (state.linux ? 'Calendars' : 'Calendars or accounts') + ', with commas', 'aria-label': 'Calendars in the group', style: 'flex:2', onchange: (event) => { group.include = event.target.value.split(',').map((part) => part.trim()).filter(Boolean); write(); } }),
    el('button', { onclick: () => { groups.splice(i, 1); redraw(); write(); } }, 'Remove'))),
    el('button', { onclick: () => { groups.push({ name: '', include: [] }); redraw(); } }, 'Add a group')); };
  const rows = el('div', {});
  redraw();
  return field('Groups of calendars', rows, 'Swipe between them on Standby. Without a group all calendars are shown together.');
}

function quotes() {
  const now = get('standby.quotes'), kind = now === 'built-in' ? 'built-in' : now.length ? 'own' : 'none';
  const box = el('textarea', { placeholder: 'One quote on each line | Who said it', onchange: () => set('standby.quotes', box.value.split('\n').map((line) => line.split('|').map((part) => part.trim())).filter(([words]) => words).map(([words, by]) => [words, by || ''])) });
  box.value = kind === 'own' ? now.map((quote) => quote.join(' | ')).join('\n') : '';
  const own = field('Your quotes', box);
  own.hidden = kind !== 'own';
  const pick = el('select', { onchange: () => {
    own.hidden = pick.value !== 'own';
    if (pick.value === 'own') { if (box.value) box.dispatchEvent(new Event('change')); else box.focus(); } else set('standby.quotes', pick.value === 'none' ? [] : 'built-in');
  } }, ...[['built-in', 'Dekko’s own'], ['own', 'Mine'], ['none', 'None']].map(([value, name]) => el('option', { value, selected: value === kind }, name)));
  return [field('Quotes', pick), own];
}

/** What is behind the pages. PhoneBox's picture is chosen over there; this page only says whether there is one. */
function behindPages(box = el('div', { id: 'behind' })) {
  const now = get('wallpaper'), { all, pages = [] } = state.behind || {}, has = all ? 'every page' : new Intl.ListFormat('en').format(pages);
  const kinds = [[false, 'Nothing'], ['phonebox', 'PhoneBox’s picture'], ...(state.wallpapers && get('theme') === 'desktop' ? [[true, 'My desktop’s wallpaper']] : [])];
  const pick = el('select', { onchange: () => { set('wallpaper', kinds[pick.selectedIndex][0]); redraw(box, () => behindPages(box)); } }, ...kinds.map(([value, name]) => el('option', { selected: value === now }, name)));
  const hint = {
    'PhoneBox’s picture': () => el('span', {}, state.behind && !has ? 'It has none yet. Choose one in ' : 'You choose it in ', el('a', { href: get('phonebox') + '/#s/device/display', target: '_blank', rel: 'noreferrer' }, 'PhoneBox’s settings'),
      ': under Display (Wallpaper) for every page, or under Pages (Photo background) for one. How dark it is, you set there too. Music keeps its cover.'),
    'My desktop’s wallpaper': () => 'Dimmed, behind every page but Music',
    Nothing: () => has && `PhoneBox has a picture behind ${has}. Dekko covers it.`,
  };
  return fill(box, field('Behind the pages', pick, hint[pick.value]()));
}

/** Looks at PhoneBox again: what is connected, and whether it has another picture now. */
async function lookAgain() {
  const { connected, behind, cable } = await ask('here'), other = behind?.mark !== state.behind?.mark;
  Object.assign(state, { behind, cable, connected });
  drawConnected(connected);
  if (!other) return;
  redraw($('behind'), () => behindPages($('behind')));
  if (get('wallpaper') === 'phonebox') soon(0);
}

/** A small phone in the colours of each theme. */
function themes() {
  const now = get('theme'), own = typeof now === 'object';
  const swatch = (id, name, look) => el('button', { class: 'theme', 'aria-pressed': String(own ? id === 'own' : id === now), onclick: () => { if (id !== 'own') { set('theme', id); drawParts(); } } },
    el('i', { style: `background:${look.background};color:${look.foreground}` }, 'Aa', ...['accent', 'green', 'red'].map((part) => el('u', { style: `background:${look[part]}` }))), name);
  return el('div', { class: 'themes' }, ...state.themes.map(({ id, ...look }) => swatch(id, look.name, look)), own ? swatch('own', 'Your own', { ...state.themes[0], ...now }) : '');
}

function drawParts() {
  const on = (path, ...more) => (get(path) ? more : []);
  redraw($('parts'), () => $('parts').replaceChildren(
    section('Colours', themes(), behindPages()),
    section('Tasks', flick('tasks.enabled', 'Tasks page', state.linux ? 'From Todoist, or from your own notes' : 'From Todoist, Apple’s Reminders, or your own notes', drawParts), ...on('tasks.enabled',
      choice('tasks.from', 'Your tasks are in', [['todoist', 'Todoist'], ...(state.linux ? [] : [['reminders', 'Apple’s Reminders']]), ['notes', 'My notes']], () => { if (get('tasks.from') === 'notes' && !get('tasks.notes') && state.vaults[0]) set('tasks.notes', state.vaults[0]); drawParts(); }),
      { notes: whereNotes, reminders: lists, todoist: token }[get('tasks.from')]?.(),
      choice('tasks.refresh', 'Refresh', [['pull', 'Pull a list down'], ['tap', 'Only with a tap']], drawParts, get('tasks.from') === 'todoist'
        ? { pull: 'Let go once the phone buzzes, or tap the number beside a title. Controls does not open from this page', tap: 'Tap the number beside a title, or Today. A swipe down opens Controls, as on every page' }[get('tasks.refresh')]
        : { pull: 'Let go once the phone buzzes, or tap the number beside a title. Controls does not open from this page', tap: 'Tap a title or the number beside it. A swipe down opens Controls, as on every page' }[get('tasks.refresh')]))),
    section('Stopwatch',
      flick('stopwatch.enabled', 'Stopwatch page', 'How long you really worked, today and in the last seven days', drawParts),
      ...on('stopwatch.enabled', list('stopwatch.names', 'Names of your own', 'What you spend your time on, with commas between them, such as Writing, Study. A tap on one starts the stopwatch for it. With + New on the phone you add one, too. '
        + (get('tasks.enabled') ? 'The tasks of today stand beside them' : 'Without any there is only Start')),
        list('stopwatch.lengths', 'Lengths of a timer', 'In minutes, up to six, with commas between them. On the page you choose between the stopwatch and a timer', null, (part) => (/^\d+$/.test(part) ? Number(part) : part)),
        field('Goal for a day', el('select', { onchange: (event) => set('stopwatch.goal', Number(event.target.value)) }, ...Array.from({ length: 13 }, (_, i) => el('option', { value: String(i), selected: get('stopwatch.goal') === i }, i ? i + (i > 1 ? ' hours' : ' hour') : 'None'))),
          'The page draws a line there, and a ring says how far today is'),
        flick('stopwatch.sound', 'Sound at the end', 'Your computer plays one when a timer or a break is over'),
        flick('stopwatch.line', 'Names and tasks on it', 'And the question what the time was for. Off: only the stopwatch and the timer'),
        ...on('tasks.enabled', flick('stopwatch.tasks', 'Tasks of today on it', 'A tap on one starts the time for it'), flick('stopwatch.inbox', 'Tasks of the inbox, too', 'After those of today')))),
    section('Music',
      flick('music.openPage', 'Open when music starts', 'The phone goes to Music by itself'),
      flick('music.island', 'Music on every page', 'The song, small at the upper edge. A tap pauses it or goes on, a hold opens Music'),
      flick('music.lyrics', 'Lyrics', 'Asks lrclib.net for the words, only while they are open'),
      text('music.coverSearch', 'Better covers', 'A country code, such as US, looks covers up in Apple’s song search. Empty uses what the player gives.', { maxLength: 2, placeholder: 'Off' }),
      list('music.ignore', 'Not music', 'Players that show films or talks, with commas between them. The phone does not go to Music for them'),
      list('music.always', 'Always music', 'Players that open the Music page whatever they play, with commas between them')),
    section('AI agents',
      flick('agents.enabled', 'Agents page', 'Which session of Claude Code, Codex and others waits for you, works or is done. A tap shows its window', drawParts),
      ...on('agents.enabled',
        choice('agents.show', 'It shows', [['both', 'Sessions and limits'], ['sessions', 'Sessions'], ['limits', 'Limits']], drawParts),
        choice('agents.count', 'The rings show', [['used', 'What you have used'], ['left', 'What is left']]),
        ...(get('agents.show') === 'limits' || state.computer === 'PC' ? [] : [branch()]),
        ...(get('agents.show') === 'limits' ? [] : [minutes('agents.clear', 'Finished sessions leave after', 'In minutes. They come back when they work again. 0 keeps them for as long as PhoneBox lists them.', 600)]),
        list('agents.hide', 'Leave out', 'Agents, accounts or limits by their names, with commas between them, such as Codex or Week')),
      ...asking()),
    section('Meetings',
      flick('meetings.enabled', 'Meetings', 'On Standby, with a popup before one starts. ' + (state.linux ? 'From the calendars in PhoneBox’s settings' : 'macOS asks for your calendars once'), drawParts),
      ...on('meetings.enabled',
        minutes('meetings.minutesBefore', 'Popup before a meeting', 'In minutes. 0 turns it off.', 30),
        calendars())),
    section('Standby and popups',
      flick('standby.onLock', `Standby while the ${state.computer} is locked`, 'The phone turns into a clock'),
      minutes('standby.whenAway', 'Standby when you are away', `In minutes without a touch of the ${state.computer}, and not while something plays or you are in a call. 0 turns it off.`, 600),
      minutes('standby.darkAfter', 'Dark screen after', 'In minutes. The phone shows a dim clock, which saves its screen. A touch wakes it. 0 turns it off.', 600),
      flick('popups.sessions', 'AI sessions', 'Say when one has finished or waits for you'),
      ...quotes()),
    ...(state.linux ? [section('Notifications of your apps',
      flick('notifications.enabled', 'On the phone too', 'What an app says in a notification, as a popup. Not while the computer is locked or on Do Not Disturb', drawParts),
      ...on('notifications.enabled',
        choice('notifications.show', 'It shows', [['app', 'Only the app'], ['title', 'App and title'], ['all', 'Everything at once']], drawParts,
          { app: 'Such as Slack, New notification', title: 'Such as Maria, Slack. A tap shows the text', all: 'Whoever sees the phone can read the text' }[get('notifications.show')]),
        choice('notifications.from', 'From', [['picked', 'Only the apps I name'], ['every', 'Every app']], drawParts),
        ...(get('notifications.from') === 'picked' ? [list('notifications.apps', 'Apps', 'By their names or a part of them, with commas between them, such as Slack, Telegram. None are taken while this is empty',
          el('button', { onclick: () => pickApp((name) => { set('notifications.apps', [...new Set([...get('notifications.apps'), name])]); drawParts(); }) }, 'Choose an app'))] : [])))] : []),
    section('On a tablet',
      choice('tablet.beside', 'Beside your shortcuts', [['auto', 'Music while it plays, else ' + (get('tasks.enabled') ? 'tasks' : 'the clock')], ...(get('tasks.enabled') ? [['tasks', 'Tasks']] : []), ['music', 'Music'], ...(get('agents.enabled') ? [['agents', 'Agents']] : []), ['clock', 'The clock'], ['none', 'Nothing, one page at a time']], () => showTablet(true)),
      el('p', { class: 'hint' }, 'A tablet shows two pages at once' + (get('tasks.enabled') ? ', and has your tasks beside the music too.' : '.') + ' Swipe on that half for the next page. Phones stay as they are.')),
    section('Microphone and camera',
      flick('live.show', 'Light while they are in use', 'Red, at the upper edge of every page. A tap mutes the microphone for all apps', drawParts),
      ...on('live.show', list('live.ignore', 'No light for', 'Apps that may listen, such as one for dictation, with commas between them'))),
    section(state.linux ? 'Controls' : 'Mac controls',
      flick('recorder.enabled', 'Record button', 'Screen and sound. Needs ' + ({ Mac: 'macOS 15', PC: 'Windows 11, or 10 from version 1903 on' }[state.computer] || 'gpu-screen-recorder or wf-recorder'), drawParts),
      ...on('recorder.enabled', flick('recorder.microphone', 'Record your voice too', 'With the microphone in use'), text('recorder.folder', 'Recordings go to', null, { empty: state.defaults.recorder.folder })),
      state.linux ? null : text('controls.focusShortcut', 'Do Not Disturb shortcut', 'The name of your shortcut in the Shortcuts app. Empty hides the button.', { placeholder: 'None' }),
      text('controls.screenshot', 'Screenshot tool', '“system”, or an app link such as shottr://grab/area', { empty: 'system' }),
      text('controls.screenshotFolder', 'Screenshots are in', null, { empty: state.defaults.controls.screenshotFolder }),
      list('controls.hideOutputs', 'Hide sound outputs', 'A part of their names, with commas between them')),
    section('General',
      choice('clock', 'Clock', [['12h', '12 hours'], ['24h', '24 hours']]),
      choice('weekStarts', 'A week starts on', [['auto', 'The day it does in my country'], ['monday', 'Monday'], ['sunday', 'Sunday'], ['saturday', 'Saturday']]),
      text('locale', 'Language and dates', 'A language tag, such as en-GB or de-DE. With pt-BR or zh-CN the words on the phone are Portuguese or Chinese too', { empty: 'en-GB' }),
      list('browsers', 'Browsers', (state.linux ? '“default”, or browsers by name. A Chromium one shows each website in a window of its own.' : 'Safari and Chromium browsers, by the name of the app.') + ' The first opens your websites.'),
      text('font', 'Font', 'The name of a Google font. The phone then loads it from Google. Empty uses its own.', { placeholder: 'The phone’s own' }),
      flick('updates.check', 'Look for new versions', 'When this page opens, once a day at most. Asks github.com, and says nothing about you. Nothing is fetched or changed by it.')),
    el('p', { class: 'hint' }, `All of this is in ${state.file}, which you can edit by hand as well.`)));
}

function drawAdd() {
  fill($('add'), el('span', { class: 'hint' }, 'Add'), ...Object.values(KINDS).filter((kind) => !kind.mac || !state.linux).map(({ add: label, make }) => el('button', {
    onclick: () => { if (!make) return pickApp((name) => add({ name, app: name })); add(make()); $('editor').querySelector('input')?.select(); } }, label)));
}

// ---- an iPhone, an iPad or any other browser: PhoneBox makes the code, this shows it and says when it was used

let pairing = 0;      // counts up, so that only the newest code is waited for
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function trustPhone(serial) {
  try { await ask('trust', { serial }); } catch (error) { note(error.message, true); }
  for (let i = 0; i < 10; i++) {      // it takes a few seconds until the phone is there
    await lookAgain().catch(() => {});
    if (state.connected?.phone) return;
    await pause(2000);
  }
}

/** What a phone on the cable still waits for, and what helps: [words, a button]. PhoneBox leaves a phone alone until somebody at the computer has said that it is theirs. */
function onCable(now) {
  const { allow, trust = [], app } = (now && !now.phone && state.cable) || {}, [phone] = trust;
  if (phone) return [`${phone.name ? `“${phone.name}”` : 'A phone'} is on the cable. PhoneBox leaves it alone until you say that it is yours. You are asked once.`,
    el('button', { class: 'main', onclick: () => trustPhone(phone.serial) }, 'Yes, it is mine')];
  if (allow) return ['A phone is on the cable and asks whether it may be used from here. Unlock it and tap Allow.'];
  if (app) return ['PhoneBox’s app is not on the phone yet. PhoneBox’s own page puts it there.', el('a', { href: get('phonebox'), class: 'button', target: '_blank', rel: 'noreferrer' }, 'Open PhoneBox')];
  return null;
}

function drawConnected(now) {
  const some = Object.entries(now || {}).filter(([, count]) => count).map(([kind, count]) => `${count} ${kind === 'phone' ? 'phone' : 'browser'}${count > 1 ? 's' : ''}`);
  const [missing, help] = onCable(now) || [];
  if (now) redraw($('connected'), () => fill($('connected'), some.length ? `Connected now: ${some.join(' and ')}. ` : missing ? null : 'Nothing is connected now.', missing, leading || !help ? null : el('span', { class: 'help' }, help)));      // the first steps have the button themselves
  else fill($('connected'), `PhoneBox does not answer at ${get('phonebox')}. Start it, or `, el('a', { href: 'https://github.com/ersinkoc/phonebox/releases', target: '_blank', rel: 'noreferrer' }, 'get it on GitHub'), '. This page looks again by itself.');
  if (now && !answers) ask('answers').then((found) => { answers = found; drawParts(); }, () => {});      // PhoneBox went in this moment: asked again with the next look
  $('pair').disabled = !now || !state.installed;
  $('pair').title = state.installed ? '' : 'Apply first, so that there is something to show';
  drawFirst(now);
}

// ---- the first steps: what is still missing between somebody new and a phone with Dekko on it. Each one ticks itself off.

let leading = false;      // only who had no Dekko when this page opened is led, and then until the end

const WHICH = {
  Mac: 'Take the file that ends in osx-arm64.dmg, or in osx-x64.dmg for a Mac with an Intel chip. macOS stops it once, because Apple has not checked it: System Settings, Privacy & Security, Open Anyway.',
  PC: 'Take the file that ends in win-x64-setup.exe. If Windows says that it protected your PC, that is because the file is not signed yet: More info, then Run anyway.',
  computer: 'Take the .deb or the .rpm file for your system.',
};

function drawFirst(now) {
  $('first').hidden = !leading;
  if (!leading) return;
  const done = [Boolean(now), state.installed, Boolean(now && now.phone + now.browser)], next = done.indexOf(false);
  const step = (n, name, hint, ...buttons) => el('li', { class: done[n] ? 'done' : n === next ? 'next' : '' }, el('b', {}, name), el('span', { class: 'hint' }, hint), done[n] ? null : el('div', { class: 'row' }, ...buttons.filter(Boolean)));
  const link = (href, name, quiet) => el('a', { href, class: quiet ? 'button quiet' : 'button', target: '_blank', rel: 'noreferrer' }, name);
  const [missing, help] = onCable(now) || [];
  $('first-name').textContent = next < 0 ? 'Your old phone has a new job' : 'Three steps, and your old phone has a new job';
  redraw($('first-steps'), () => fill($('first-steps'),
    step(0, `PhoneBox on this ${state.computer}`, `The free app that connects a phone to this ${state.computer}. Dekko is its set of pages. ${WHICH[state.computer] || WHICH.computer}`,
      link('https://github.com/ersinkoc/phonebox/releases/latest', 'Get PhoneBox')),
    step(1, 'Dekko in PhoneBox', 'Choose your apps below, or leave them as they are: you can change everything later.',
      el('button', { class: 'main', disabled: !done[0] || $('apply').disabled, onclick: () => $('apply').click() }, 'Apply')),
    step(2, 'Your phone or tablet', missing || 'Android: PhoneBox’s own page brings its app to the phone, over a cable or Wi-Fi. An iPhone or iPad needs no app.',
      help || (done[0] ? link(get('phonebox'), 'Open PhoneBox', true) : null), el('button', { disabled: $('pair').disabled, onclick: () => pairDevice() }, 'Add an iPhone or iPad'))));
  $('first-end').hidden = next >= 0;
  const time = new Date(), minute = time.getHours() * 60 + time.getMinutes();
  $('first-night').hidden = minute < 30 || minute >= 450;      // PhoneBox's own hours, unless somebody has changed them
}

$('first-show').addEventListener('click', () => $('picture').click());
$('first-close').addEventListener('click', () => { leading = false; $('first').hidden = true; });
setInterval(() => { if (leading && $('first-end').hidden) lookAgain().catch(() => {}); }, 3e3);

async function pairDevice(turnOn = false) {
  const turn = ++pairing, still = () => turn === pairing && $('pairing').open;
  if (!$('pairing').open) { fill($('steps')); $('pairing').classList.remove('done'); $('pairing').showModal(); }
  $('waiting').textContent = turnOn ? 'Turning it on. PhoneBox restarts, which takes a few seconds…' : '';
  try {
    const offer = await ask('pair', { turnOn });
    if (!still()) return;
    if (!offer.enabled) return askToOpen(offer.port);
    drawCode(offer);
    while (still() && Date.now() < offer.expiresAt) {
      const left = Math.max(0, Math.round((offer.expiresAt - Date.now()) / 1000));
      $('waiting').textContent = `Waiting for the device. The code works for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} more.`;
      const answer = await ask('paired', { claims: offer.claims });
      if (still() && answer.paired) return drawPaired(answer.name);
      await pause(1000);
    }
    if (still()) { $('waiting').textContent = 'The code has ended.'; $('steps').append(el('button', { class: 'main', onclick: () => pairDevice() }, 'New code')); }
    else ask('cancel', { attempt: offer.attempt }).catch(() => {});
  } catch (error) { if (still()) $('waiting').textContent = error.message; }
}

function askToOpen(port) {
  $('waiting').textContent = '';
  fill($('steps'),
    el('p', {}, 'They show Dekko in their browser. For that, PhoneBox has to answer in your network, and it does not yet.'),
    el('p', { class: 'hint' }, `It would then listen on port ${port} of this ${state.computer}, encrypted, and let in only devices you pair with a code. It restarts once. Uninstalling Dekko turns it off again.`),
    el('button', { class: 'main', onclick: () => { fill($('steps')); pairDevice(true); } }, 'Turn it on'));
}

function drawCode({ urls, qr, code, check }) {
  const [address, ...others] = urls;
  fill($('steps'), el('div', { class: 'code' },
    el('img', { src: 'data:image/svg+xml,' + encodeURIComponent(qr || ''), alt: 'QR code of the address', width: 220, height: 220 }),
    el('ol', {},
      el('li', {}, 'Point the camera of the device at the picture, or open ', el('b', {}, address), others.length ? el('small', {}, ` If that does not open: ${others.join(' or ')}`) : null),
      el('li', {}, 'The browser warns once, because the certificate is PhoneBox’s own. In Safari: Show Details, visit this website.', el('small', {}, ` The certificate’s fingerprint starts with ${check}.`)),
      el('li', {}, 'Type this code:', el('strong', {}, code)))),
    state.mayAsk ? el('p', { class: 'hint' }, state.mayAsk) : null);
}

function drawPaired(name) {
  $('waiting').textContent = `“${name}” is paired, and Dekko is on it.`;
  $('pairing').classList.add('done');
  fill($('steps'),
    el('p', {}, 'For the full screen: Share, Add to Home Screen.'),
    el('p', {}, 'So that it stays on: Settings, Display & Brightness, Auto-Lock, Never.'),
    el('p', { class: 'hint' }, 'It works upright and lying down. PhoneBox’s own settings list every paired browser, and can end it: General, Wi-Fi & Tailscale.'));
  ask('here').then((answer) => { state.cable = answer.cable; drawConnected(answer.connected); }, () => {});
}

$('pair').addEventListener('click', () => pairDevice());
$('leave').addEventListener('click', () => $('pairing').close());

// ---- a newer version. Shown here and nowhere else; it is fetched only after a click on its button

const plain = (news) => news.replace(/^## (\S+) \((.*)\)$/gm, '$1, $2').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^- /gm, '• ');

function drawVersion({ newer, problem }, looked = false) {
  $('now').textContent = newer ? `Dekko ${newer.version} came out on ${newer.date}. You have ${state.version}.` : problem || `Dekko ${state.version}${looked ? ' is the newest version.' : ''}`;
  $('newer').hidden = $('update').hidden = $('news').hidden = !newer;
  $('look').hidden = Boolean(newer);
  if (!newer) return;
  $('newer').textContent = `${newer.version} is out`;
  $('update').textContent = `Update to ${newer.version}`;
  $('update').onclick = () => update(newer.version);
  $('news').textContent = plain(newer.news);
}

async function update(version) {
  if (JSON.stringify(config) !== saved && state.installed) return say('Apply or undo your changes first.', true);
  $('update').disabled = $('apply').disabled = true;
  $('now').textContent = `Getting Dekko ${version}. That can take a minute…`;
  try {
    const answer = await ask('update', { version });
    if (answer.done) return drawUpdated(version);
    $('news').textContent = answer.said;
    $('now').textContent = `You still have ${state.version}.`;
  } catch (error) {
    $('news').textContent = error.message;
    $('now').textContent = '';
  }
  $('news').classList.add('wrong');
  $('update').disabled = false;
}

/** This page and its program are the older version: they have nothing more to do. */
function drawUpdated(version) {
  saved = JSON.stringify(config);
  clearTimeout(waiting);
  clearInterval(looking);
  for (const id of ['apply', 'undo', 'newer']) $(id).hidden = true;
  say('');
  const main = document.querySelector('main');
  main.className = 'over';
  fill(main, el('section', {}, el('h2', {}, `Dekko ${version} is here`),
    el('p', {}, state.installed ? 'It is on your phone, and your settings are as they were.' : 'Open the settings again to go on.'),
    el('p', { class: 'hint' }, `You can close this page: it is still ${state.version}. If you do not like the new one, type dekko rollback in a terminal, and ${state.version} is back.`)));
}

$('newer').addEventListener('click', () => { $('version').scrollIntoView({ block: 'nearest' }); $('version').focus({ preventScroll: true }); });
$('look').addEventListener('click', async () => {
  $('look').disabled = true;
  $('now').textContent = 'Asking GitHub…';
  try { drawVersion(await ask('look', { now: true }), true); } catch (error) { $('now').textContent = error.message; }
  $('look').disabled = false;
});

// ---- apply, undo and the start

async function apply(untested) {
  const box = $('result'), first = !state.installed;
  $('apply').disabled = true;
  asked++;      // a preview on its way would write over what this says
  clearTimeout(waiting);
  say(first ? 'Installing. The first time takes a minute…' : 'Applying…');
  try {
    const answer = await ask('apply', { config, stamp: state.stamp, recommended: first && $('suit').querySelector('input').checked, untested });
    Object.assign(state, { stamp: answer.stamp, installed: answer.installed });
    saved = JSON.stringify(config);
    $('suit').hidden = state.installed;
    await lookAgain();
    box.textContent = answer.problem ? 'Saved, but not on the phone yet.\n' + answer.problem : answer.lines.join('\n');
    box.classList.toggle('wrong', Boolean(answer.problem));
    if (answer.untested) {
      box.append(el('p', {}, 'It is newer than this Dekko, which nobody has tried with it yet. A copy of PhoneBox’s settings is saved first, and uninstalling Dekko puts back what was there.'),
        el('button', { class: 'main', onclick: () => apply(true) }, `Try it with ${answer.untested}`));
    }
    say(answer.problem ? 'Saved, but not on the phone yet.' : 'Applied.', Boolean(answer.problem));
    $('undo').hidden = true;
    $('apply').disabled = !answer.problem;
  } catch (error) {
    box.textContent = error.message;
    box.classList.add('wrong');
    say('Not applied.', true);
    $('apply').disabled = false;
  }
  box.hidden = false;
  if (box.classList.contains('wrong')) box.scrollIntoView({ block: 'center' });      // the first steps may have pushed it off the screen
}
$('apply').addEventListener('click', () => apply(false));
$('undo').addEventListener('click', () => { config = JSON.parse(saved); chosen = null; onPage = -1; drawDeck(); drawParts(); drawEditor(); changed(); });
$('search').addEventListener('input', listApps);
addEventListener('resize', fitPhone);
for (const name of ['dragover', 'drop']) addEventListener(name, (event) => event.preventDefault());      // a picture beside a tile must not replace the page
addEventListener('beforeunload', (event) => { if (config && JSON.stringify(config) !== saved && state.installed) event.preventDefault(); });
const looking = setInterval(() => lookAgain().catch((error) => say(error.message, true)), 30e3);
addEventListener('focus', () => { if ($('behind')) lookAgain().catch(() => {}); });      // from PhoneBox's settings, perhaps, where the picture is chosen

(async () => {
  try {
    state = await ask('state');
    config = state.config;
    unfinished();      // puts in the lists that are left out, which is no change of the user's
    saved = JSON.stringify(config);
    document.querySelector('main').hidden = false;
    $('suit').hidden = state.installed;
    fitPhone();
    drawAdd();
    drawParts();
    drawDeck();
    leading = !state.installed;
    changed();
    drawConnected(state.connected);
    drawVersion({});
    ask('look').then(drawVersion, () => {});
  } catch (error) { say(error.message, true); }
})();
