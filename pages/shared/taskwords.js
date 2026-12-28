// What a task says and when it is due, for the pages that show tasks.

/** Todoist text without its marks: [label](url) is label, **bold** is bold. A bare link reads as its site. */
function plain(text) {
  const clean = String(text || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|__/g, '').replace(/[\u2068\u2069]/g, '').trim();
  const link = clean.match(/^https?:\/\/(?:www\.)?([^\/\s?#]+)(?:\/([^\/\s?#]*))?\S*$/i);
  return link ? link[1] + (link[2] ? ' / ' + link[2].slice(0, 40) : '') : clean;
}

/** The day a task is due, here: a time in a fixed zone comes in UTC and may fall on another day. */
const dayOf = (due) => (!due ? '' : due.length > 10 ? isoDay(new Date(due)) : due);
const isoDay = (date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());

function dueFacts(due) {
  if (!due) return null;
  const timed = due.length > 10, date = new Date(timed ? due : due + 'T00:00:00');
  const days = daysBetween(Date.now(), date), time = timed ? clockTime(date) : '';
  const day = { '-1': say('Yesterday'), 0: say('Today'), 1: say('Tomorrow') }[days] || dayStart(date).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  return { late: days < 0 || (timed && date < Date.now()), now: days === 0, label: days === 0 && time ? time : (day + ' ' + time).trim() };
}
