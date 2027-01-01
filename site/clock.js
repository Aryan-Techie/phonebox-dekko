// Only the clock: the visitor's language, clock and degrees go into the file for PhoneBox, and the same page works in the preview.
const form = document.getElementById('choose').elements, file = document.getElementById('file'), preview = document.getElementById('preview');

// ---- what this browser says about its owner. Dekko speaks three languages; English days and months are written as in their country

const own = navigator.language || 'en';
const speaks = [...form.language.options].map((option) => option.value).find((tag) => tag.split('-')[0] === own.split('-')[0]) || 'en';
form.language.value = speaks;
form.clock.value = /^h1/.test(new Intl.DateTimeFormat(own, { hour: 'numeric' }).resolvedOptions().hourCycle) ? '12' : '24';
form.weather.value = /-(US|BS|BZ|KY|LR|PW)$/.test(own) ? 'f' : 'c';
/** The day a week starts with there, as the page counts them: 0 is Sunday. An older browser does not know it, then the file keeps the day it has. */
const firstDay = (tag) => {
  const place = new Intl.Locale(tag).maximize(), week = place.getWeekInfo?.() || place.weekInfo;
  return week ? { firstDay: { 6: 6, 7: 0 }[week.firstDay] ?? 1 } : {};
};
const locale = () => (form.language.value !== 'en' ? form.language.value : /^en-/.test(own) ? own : 'en-GB');

// ---- the preview: the page in a frame, with a bridge like PhoneBox's that knows an invented day

const HOUR = 3600e3, now = Date.now(), hours = [...Array(24).keys()], bright = (at) => { const hour = new Date(at).getHours(); return +(hour > 6 && hour < 20); };
const weather = {
  current: { temperature_2m: 21, weather_code: 2, is_day: bright(now) },
  daily: { temperature_2m_max: [24], temperature_2m_min: [13] },
  hourly: { time: hours.map((i) => now + i * HOUR), temperature_2m: hours.map((i) => Math.round(18 + 5 * Math.sin((new Date(now + i * HOUR).getHours() - 9) / 24 * 2 * Math.PI))), weather_code: hours.map((i) => [2, 2, 3, 61, 3, 0][i >> 2]), is_day: hours.map((i) => bright(now + i * HOUR)) },
};
const around = `<!doctype html><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%;overflow:hidden}</style><script>
window.phonebox = { on(name, tell) { const known = { weather: ${JSON.stringify(weather)} }[name]; if (known) tell(known); }, run() {}, goto() {}, attention() {} };</script>`;

// ---- the file

const plain = {};      // language: the file as the website has it
let asked = 0;

async function make() {
  const turn = ++asked, tag = form.language.value;
  const pages = structuredClone(plain[tag] ??= await (await fetch(tag === 'en' ? '/clock/dekko-clock.json' : `/clock/dekko-clock-${tag}.json`)).json());
  if (turn !== asked) return;      // they chose something else meanwhile
  const { options } = pages.pages[0].widgets[0];
  options.html = options.html.replace(/^const CONFIG = (.*);$/m, (line, config) => {
    const chosen = { locale: JSON.stringify(locale()), ...firstDay(locale()), clock24: form.clock.value === '24', fahrenheit: form.weather.value === 'f' };
    return 'const CONFIG = ' + Object.entries(chosen).reduce((text, [name, value]) => text.replace(new RegExp(`"${name}": ("[^"]*"|true|false|\\d)`), () => `"${name}": ${value}`), config) + ';';
  });
  URL.revokeObjectURL(file.href);
  file.href = URL.createObjectURL(new Blob([JSON.stringify(pages)], { type: 'application/json' }));
  preview.srcdoc = around + options.html;
}

for (const part of form) part.addEventListener('change', make);
make();
