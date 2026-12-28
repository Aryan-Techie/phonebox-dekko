// A picture of the panel, to post or to send: the user's own icons as keys above their phone. It is drawn here and goes nowhere by itself.
// Uses $, el, fill, GLYPHS and the settings of dashboard.js.

const HIGH = 1350, WIDE = 1080, TILE = 336;
const picture = { words: 'My old phone has a new job.', names: false, night: false, out: new Set(), tiles: new Map() };

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, t) => 'rgb(' + channels(a).map((v, i) => Math.round(v + (channels(b)[i] - v) * t)) + ')';

/** A canvas nobody sees, with something drawn on it. */
function sheet(wide, high, draw) {
  const canvas = el('canvas', { width: wide, height: high });
  draw(canvas.getContext('2d'));
  return canvas;
}

async function load(address) {
  const image = new Image();
  image.src = address;
  await image.decode();
  return image;
}

/** The icon as it is on the phone, the same one in the dark for its sides, and its colour on the whole for the light it throws. */
async function tileOf(look = {}, name = '') {
  const known = JSON.stringify([look.icon?.length, look.icon?.slice(-80), look.colors, look.glyph, look.letter, name]);
  if (picture.tiles.has(known)) return picture.tiles.get(known);
  const line = look.glyph && await load('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[look.glyph]}</svg>`));
  const icon = look.icon && await load(look.icon).catch(() => null);      // one this browser cannot read gets a letter
  const front = sheet(TILE, TILE, (pen) => {
    round(pen, 0, 0, TILE, TILE, TILE * .225);      // the page on the phone cuts them to the same shape
    pen.clip();
    if (icon) return pen.drawImage(icon, 0, 0, TILE, TILE);
    const [x, y] = [.342, .94].map((part) => part * TILE * .64), middle = TILE / 2, colour = pen.createLinearGradient(middle - x, middle - y, middle + x, middle + y);
    (look.colors || ['#5e5ce6', '#3634a3']).forEach((one, i) => colour.addColorStop(i, one));
    pen.fillStyle = colour;
    pen.fillRect(0, 0, TILE, TILE);
    if (line) return pen.drawImage(line, TILE * .22, TILE * .22, TILE * .56, TILE * .56);
    pen.fillStyle = '#fff';
    pen.font = `600 ${TILE * .54}px Dekko`;
    pen.textAlign = 'center';
    pen.fillText(look.letter || (name[0] || '?').toUpperCase(), middle, TILE * .69);
  });
  const side = sheet(TILE, TILE, (pen) => { pen.drawImage(front, 0, 0); pen.globalCompositeOperation = 'source-atop'; pen.fillStyle = 'rgba(0, 0, 0, .45)'; pen.fillRect(0, 0, TILE, TILE); });
  const tile = { front, side, light: icon ? middleOf(front) : [0, 1, 2].map((i) => (look.colors || ['#5e5ce6', '#3634a3']).map(channels).reduce((sum, one, _, all) => sum + one[i] / all.length, 0)) };
  picture.tiles.set(known, tile);
  return tile;
}

/** The colour of an icon on the whole. */
function middleOf(front) {
  const small = sheet(16, 16, (pen) => { pen.imageSmoothingQuality = 'high'; pen.drawImage(front, 0, 0, 16, 16); }).getContext('2d').getImageData(0, 0, 16, 16).data, sum = [0, 0, 0, 0];
  for (let i = 0; i < small.length; i += 4) for (let c = 0; c < 4; c++) sum[c] += c < 3 ? small[i + c] * small[i + 3] : small[i + 3];
  return sum.slice(0, 3).map((v) => v / (sum[3] || 1));
}

function round(pen, x, y, w, h, r) {
  pen.beginPath();
  pen.moveTo(x + r, y);
  for (const [a, b, c, d] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) pen.arcTo(a, b, c, d, r);
  pen.closePath();
}

/** The words in lines of at most `wide`. */
function lines(pen, words, wide) {
  return words.split(/\s+/).reduce((all, word) => {
    const longer = (all.at(-1) + ' ' + word).trim();
    if (!all.at(-1) || pen.measureText(longer).width <= wide) all.splice(-1, 1, longer); else all.push(word);
    return all;
  }, ['']);
}

/** "6 apps, 3 websites and 2 commands" */
function whatIsOnIt(shown) {
  const count = (test, one, more) => { const n = shown.filter(test).length; return n && `${n} ${n === 1 ? one : more}`; };
  const parts = [count((item) => item.app, 'app', 'apps'), count((item) => item.url, 'website', 'websites'), count((item) => item.run || item.shortcut, 'command', 'commands'), count((item) => item.path, 'folder', 'folders'), count((item) => item.keys, 'key press', 'key presses')].filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1) : parts[0] || 'A clock, music and controls';
}

async function drawPicture() {
  const theme = get('theme'), look = typeof theme === 'string' ? state.themes.find((one) => one.id === theme) : theme;
  const back = look?.background || '#000000', ink = look?.foreground || '#ffffff', dark = channels(back).reduce((sum, v) => sum + v) < 384;
  const [grid, dock] = await Promise.all(['grid', 'dock'].map((part) => Promise.all(items(part, pageOf(part)).map(async (item, at) => ({ item, id: pageOf(part) + part + at, name: item.name, ...await tileOf(looks(part, pageOf(part))[at], item.name) })))));
  await Promise.all(['800 90px Dekko', '500 24px Dekko'].map((font) => document.fonts.load(font)));
  const logo = await load('logo.webp'), pen = $('panel').getContext('2d'), page = picture.night ? ['#26282e', '#0b0b0d', '#f5f5f7', '#a1a1a8'] : ['#f1f2f4', '#dcdfe3', '#0c0c0e', '#5b5d63'];
  pen.setTransform(1, 0, 0, 1, 0, 0);
  const ground = pen.createRadialGradient(540, 770, 60, 540, 770, 980);
  page.slice(0, 2).forEach((colour, i) => ground.addColorStop(i, colour));
  pen.fillStyle = ground;
  pen.fillRect(0, 0, WIDE, HIGH);

  // the words
  pen.fillStyle = page[2];
  pen.letterSpacing = '-3px';
  let size = 136, rows;
  do { size -= 4; pen.font = `800 ${size}px Dekko`; rows = lines(pen, picture.words.trim(), 936); } while (size > 48 && (rows.length > 3 || rows.some((row) => pen.measureText(row).width > 936)));
  rows.slice(0, 4).forEach((row, i) => pen.fillText(row, 72, 78 + size * (.8 + i * 1.02)));
  pen.letterSpacing = '0px';
  pen.font = '500 32px Dekko';
  pen.fillStyle = page[3];
  const shown = [...grid, ...dock].filter((one) => !picture.out.has(one.id));
  pen.fillText(whatIsOnIt(shown.map((one) => one.item)) + ', one tap away', 74, 78 + size * (.8 + (Math.min(4, rows.length) - 1) * 1.02) + 60);
  pen.drawImage(logo, 72, 1240, 52, 52);
  pen.fillStyle = page[2];
  pen.font = '700 34px Dekko';
  pen.fillText('Dekko', 138, 1278);
  pen.font = '500 28px Dekko';
  pen.fillStyle = page[3];
  pen.textAlign = 'right';
  pen.fillText('dekko.aroice.in', 1008, 1276);

  // the phone lies on the desk, turned a little and seen from above. What is on it has a place across, one down and a height above it
  const turn = -24 * Math.PI / 180, flat = .72, scale = 1.09, cos = Math.cos(turn) * scale, sin = Math.sin(turn) * scale, up = Math.sqrt(1 - flat * flat) * scale;
  const at = (z) => pen.setTransform(cos, sin * flat, -sin, cos * flat, 540, 786 - z * up);
  const slab = (x, y, w, h, r, from, to, colour) => { for (let z = from; z <= to; z += .8) { at(z); round(pen, x, y, w, h, r); pen.fillStyle = colour((z - from) / (to - from)); pen.fill(); } };
  const shade = (colour, blur, y) => Object.assign(pen, { shadowColor: colour, shadowBlur: blur, shadowOffsetX: 0, shadowOffsetY: y });
  const none = () => shade('transparent', 0, 0);
  at(-26);
  shade(picture.night ? 'rgba(0, 0, 0, .8)' : 'rgba(28, 34, 48, .5)', 90, 70);
  round(pen, -404, -194, 808, 388, 60);
  pen.fillStyle = '#17171a';
  pen.fill();
  none();
  slab(-404, -194, 808, 388, 60, -26, -1, (t) => (t > .16 && t < .84 ? `rgb(${[70, 71, 77].map((v) => Math.round(v + 40 * t))})` : '#2c2c31'));
  at(0);
  round(pen, -404, -194, 808, 388, 60);
  pen.fillStyle = '#060607';
  pen.fill();
  round(pen, -390, -180, 780, 360, 48);
  pen.fillStyle = back;
  pen.fill();

  // the screen is laid out as the page on the phone does it, but a few icons stand in the middle
  const columns = grid.length < 4 ? Math.max(1, grid.length) : Math.max(4, Math.ceil(grid.length / 2)), widest = Math.max(columns, dock.length), icon = dock.length ? Math.min(72, 390 / widest) : Math.min(90, 390 / widest), many = Math.ceil(grid.length / columns);
  const label = picture.names ? 26 : 0, cell = Math.min(740 / columns, icon * 2.2), below = dock.length ? icon + 34 : 0, step = icon + label + (many > 1 ? 24 : 0), first = -180 + (360 - below - many * step + (many > 1 ? 24 : 0)) / 2;
  const keys = grid.map((one, i) => ({ ...one, x: (i % columns + .5 - columns / 2) * cell, y: first + Math.floor(i / columns) * step + icon / 2, lift: 34 }));
  if (dock.length) {
    slab(-374, 180 - icon - 34, 748, icon + 22, icon * .225 + 12, 0, 9, (t) => blend(back, ink, t < 1 ? .05 + .05 * t : .12));
    dock.forEach((one, i) => keys.push({ ...one, x: -374 + (i + .5) * 748 / dock.length, y: 180 - icon / 2 - 23, lift: 40, docked: true }));
  }
  pen.textAlign = 'center';
  for (const key of keys.sort((a, b) => (sin * a.x + cos * a.y) - (sin * b.x + cos * b.y))) {      // the far ones first
    if (picture.out.has(key.id)) continue;
    const draw = (what, z) => { at(z); pen.drawImage(what, key.x - icon / 2, key.y - icon / 2, icon, icon); };
    if (picture.names && !key.docked) {
      at(key.lift);
      pen.font = '500 17px Dekko';
      pen.fillStyle = ink;
      pen.globalAlpha = .9;
      let name = key.name || '';
      while (name.length > 1 && pen.measureText(name).width > cell - 6) name = name.slice(0, -2).trimEnd() + '…';
      pen.fillText(name, key.x, key.y + icon / 2 + 24);
      pen.globalAlpha = 1;
    }
    const under = key.docked ? 10 : 1;
    shade(dark ? `rgba(${key.light}, .75)` : 'rgba(20, 24, 34, .5)', dark ? 34 : 24, (key.lift - under) * up * .8);
    draw(key.side, key.lift);
    none();
    for (let z = key.lift; z < key.lift + 13; z += .8) draw(key.side, z);
    draw(key.front, key.lift + 13);
  }
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.textAlign = 'left';
  $('panel').setAttribute('aria-label', `“${picture.words}” Your phone with ${shown.length} icons above it.`);
}

/** Draws again, and after a slower drawing that began before this one. */
let last = Promise.resolve();
const redrawPicture = () => (last = last.then(drawPicture).catch((error) => { $('made').textContent = 'The picture cannot be drawn: ' + error.message; }));
const file = () => new Promise((done, fail) => $('panel').toBlob((blob) => (blob ? done(blob) : fail(new Error('The picture could not be made.'))), 'image/png'));

function drawLeftOut() {
  redraw($('leave-out'), () => fill($('leave-out'), ...['grid', 'dock'].flatMap((part) => items(part, pageOf(part)).map((item, i) => {
    const id = pageOf(part) + part + i;
    return el('button', { 'aria-pressed': String(!picture.out.has(id)), 'aria-label': item.name || 'No name', title: item.name || '',
      onclick: () => { if (!picture.out.delete(id)) picture.out.add(id); drawLeftOut(); redrawPicture(); } }, iconOf(looks(part, pageOf(part))[i]));
  }))));
}

$('picture').addEventListener('click', () => { picture.out.clear(); $('made').textContent = ''; drawLeftOut(); redrawPicture(); $('show').showModal(); });
$('words').addEventListener('input', () => { picture.words = $('words').value; redrawPicture(); });
$('names').addEventListener('change', () => { picture.names = $('names').checked; redrawPicture(); });
$('night').addEventListener('change', () => { picture.night = $('night').checked; redrawPicture(); });
$('done').addEventListener('click', () => $('show').close());
$('save').addEventListener('click', async () => {
  await last;
  const address = URL.createObjectURL(await file());
  el('a', { href: address, download: 'my-old-phone.png' }).click();
  setTimeout(() => URL.revokeObjectURL(address), 60e3);
  $('made').textContent = 'Saved with your downloads.';
});
$('copy').addEventListener('click', async () => {
  $('made').textContent = 'Your browser may ask whether it may copy.';
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': last.then(file) })]);
    $('made').textContent = 'Copied. Paste it where you like.';
  } catch { $('made').textContent = 'This browser does not copy pictures. Save it instead.'; }
});
