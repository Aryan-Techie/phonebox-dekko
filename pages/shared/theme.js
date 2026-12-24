// Colours. As they stand in base.css they are Dekko's own. A theme is a handful of colours, from config.json or, with
// "desktop", pushed by the computer whenever its desktop changes its look; the shades in between are worked out here.

const ACCENTS = ['red', 'orange', 'yellow', 'green', 'cyan', 'purple', 'indigo'];
const isColour = (text) => /^#[0-9a-f]{6}$/i.test(text);
const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (from, to, share) => from.map((value, i) => Math.round(value + (to[i] - value) * share));
const rgb = (colour) => 'rgb(' + colour.join(', ') + ')';
const brightness = ([r, g, b]) => (r * 299 + g * 587 + b * 114) / 1000;

function themeValues(theme) {
  const values = {};
  if (!theme || !isColour(theme.background) || !isColour(theme.foreground)) return values;
  for (const name of ACCENTS) if (isColour(theme[name])) values['--' + name] = theme[name];
  if (isColour(theme.accent)) values['--blue'] = theme.accent;
  if (isColour(theme.purple) && !isColour(theme.indigo)) values['--indigo'] = theme.purple;
  if (PAGE === 'music') return values;   // its background is made from the cover, and white is right on that
  const back = channels(theme.background), ink = channels(theme.foreground), dark = brightness(back) < 128;
  const shade = (share) => rgb(mix(back, ink, share));
  return Object.assign(values, {
    '--ink': ink.join(', '), '--text': rgb(ink), '--text-2': 'rgba(' + ink + ', .68)', '--text-3': 'rgba(' + ink + ', .48)',
    '--bg': rgb(back), '--card': shade(.08), '--card-clear': 'rgba(' + mix(back, ink, .08) + ', 0)',
    '--raised': shade(.14), '--pressed': shade(.21), '--strong': shade(.28), '--popup': rgb(mix(back, dark ? [0, 0, 0] : [255, 255, 255], .4)),
    '--fill': 'rgba(' + ink + ', .13)', '--line': 'rgba(' + ink + ', .16)',
  });
}

let themed = [];
function paintTheme(theme) {
  const values = themeValues(theme), style = document.documentElement.style;
  themed.forEach((name) => style.removeProperty(name));
  themed = Object.keys(values);
  themed.forEach((name) => style.setProperty(name, values[name]));
}

paintTheme(CONFIG.theme);
onPush('theme', (theme) => paintTheme(theme || CONFIG.theme));
