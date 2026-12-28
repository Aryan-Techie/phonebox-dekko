// Shortcuts: tap an app to open it or bring it forward, tap again to hide it, hold to close it. Key combinations have
// nothing to close: a tap that takes a little longer presses them too.
// The page knows only an id, a name and a picture for each. What an id opens stays on the Mac.

const { grid, dock } = CONFIG;
const appNodes = new Map();
const keys = new Set([...grid, ...dock].filter((app) => app.keys).map((app) => app.id));

function appIcon(app) {
  if (app.icon) return el('div', { class: 'icon', style: { 'background-image': 'url("' + app.icon + '")' } });
  const [from, to] = app.colors;
  return el('div', { class: 'icon', style: { background: 'linear-gradient(160deg, ' + from + ', ' + to + ')' } },
    app.glyph ? glyph(app.glyph) : app.letter);
}

function addApp(app, parent) {
  const node = el('div', { class: 'app', 'data-id': app.id, 'aria-label': app.name },
    appIcon(app), el('div', { class: 'name clip' }, app.name), el('div', { class: 'dot' }));
  appNodes.set(app.id, node);
  parent.append(node);
}

grid.forEach((app) => addApp(app, $('grid')));
dock.forEach((app) => addApp(app, $('dock')));

pressable($('deck'), '.app', {
  tap: (node) => run('open-' + node.dataset.id),
  hold(node) {
    if (keys.has(node.dataset.id)) return run('open-' + node.dataset.id);
    node.classList.add('closing');
    setTimeout(() => node.classList.remove('closing'), 600);
    run('close-' + node.dataset.id);
  },
});

onPush('running', (ids) => {
  appNodes.forEach((node, id) => node.classList.toggle('running', ids.includes(id)));
});

// A command of your own has ended: a tick or a cross on it for a moment.
onPush('ran', ({ id, ok }, fresh) => {
  const node = appNodes.get(id);
  if (!node || !fresh) return;
  const badge = el('div', { class: ok ? 'badge' : 'badge failed' }, glyph(ok ? 'check' : 'cross'));
  node.querySelectorAll('.badge').forEach((old) => old.remove());
  node.append(badge);
  setTimeout(() => badge.remove(), ok ? 1800 : 4000);
});

// Which page of tiles this is, where there are several
if (CONFIG.more.length) $('dots').append(...['shortcuts', ...CONFIG.more].map((name) => el('i', name === PAGE ? { class: 'here' } : {})));

// Only counts, no sizes: a frame can start without a size, so anything measured here could be 0. page.css does the rest.
const columns = Math.max(Math.min(4, grid.length), Math.ceil(grid.length / 2), 1), upright = grid.length > 4 ? 3 : 2;
for (const [name, value] of Object.entries({ columns, widest: Math.max(CONFIG.widest, dock.length), upright, rows: Math.ceil(grid.length / upright), docked: dock.length })) {
  document.documentElement.style.setProperty('--' + name, value);
}
document.documentElement.classList.toggle('no-dock', !dock.length);
