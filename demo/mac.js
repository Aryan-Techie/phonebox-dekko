// An invented Mac: every name, song, task and meeting here is made up. It keeps the state the pages read and reacts to
// the shortcuts they run, the way dekko-mac and PhoneBox do on a real one.

const MINUTE = 60e3;
const svg = (body) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">' + body + '</svg>');

const COVERS = {
  tide: svg('<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb65c"/><stop offset=".5" stop-color="#f0566b"/><stop offset="1" stop-color="#5a2a82"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c9"/><stop offset="1" stop-color="#ffc06a"/></linearGradient></defs><rect width="600" height="600" fill="url(#a)"/><circle cx="300" cy="300" r="150" fill="url(#b)"/>'
    + [0, 1, 2, 3, 4, 5].map((i) => '<path d="M-40 ' + (330 + i * 48) + 'q80 -' + (34 - i * 3) + ' 160 0t160 0t160 0t160 0t160 0V640H-40z" fill="' + ['#e2476f', '#c43c78', '#a2347f', '#7d2d80', '#592777', '#3a1f63'][i] + '"/>').join('')),
  planets: svg('<defs><radialGradient id="a" cx=".35" cy=".3" r="1"><stop offset="0" stop-color="#1c6e7d"/><stop offset="1" stop-color="#07222e"/></radialGradient></defs><rect width="600" height="600" fill="url(#a)"/><circle cx="235" cy="330" r="165" fill="#f4e3c1"/><circle cx="235" cy="330" r="165" fill="#e8825a" opacity=".85" transform="translate(120 -95) scale(.72)"/><path d="M40 392c120 60 330 44 440-70" fill="none" stroke="#ffd98a" stroke-width="12" stroke-linecap="round"/><circle cx="478" cy="120" r="34" fill="#7fd6c2"/><circle cx="100" cy="110" r="12" fill="#f4e3c1"/>'),
  bus: svg('<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#101a3f"/><stop offset="1" stop-color="#3b1c5c"/></linearGradient></defs><rect width="600" height="600" fill="url(#a)"/>'
    + [['#ffd166', 90, 330], ['#ef476f', 170, 420], ['#4cc9f0', 250, 260], ['#ffd166', 330, 470], ['#9b5de5', 410, 350], ['#4cc9f0', 490, 420]].map(([c, x, w]) => '<path d="M' + (x - 140) + ' ' + (x + 60) + 'l' + w + ' -' + w * .62 + '" stroke="' + c + '" stroke-width="22" stroke-linecap="round" opacity=".9"/>').join('')
    + '<rect x="180" y="395" width="240" height="118" rx="28" fill="#f7f3ff"/><path d="M204 422h54v36h-54zM273 422h54v36h-54zM342 422h54v36h-54z" fill="#101a3f"/><circle cx="238" cy="512" r="22" fill="#101a3f" stroke="#f7f3ff" stroke-width="8"/><circle cx="362" cy="512" r="22" fill="#101a3f" stroke="#f7f3ff" stroke-width="8"/>'),
};
const SONGS = [
  { title: 'Slow Tide', artist: 'The Quiet Meridian', album: 'Harbour Hours', durMs: 214000, cover: COVERS.tide },
  { title: 'Paper Planets', artist: 'Nova Lindqvane', album: 'Small Orbits', durMs: 187000, cover: COVERS.planets },
  { title: 'Night Bus Home', artist: 'Juniper Statica', album: 'Last Stop, First Light', durMs: 243000, cover: COVERS.bus },
];

const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const at = (minutes) => Math.ceil(Date.now() / (5 * MINUTE)) * 5 * MINUTE + minutes * MINUTE;

function firstTasks() {
  const task = (n, text, priority, due, more) => Object.assign({ n, text, note: '', priority, due, again: '', project: '', colour: '#808080', labels: [], child: false }, more);
  const studio = { project: 'Studio', colour: '#4073ff' }, house = { project: 'Home', colour: '#299438' }, trip = { project: 'Trip', colour: '#ff9933' };
  return {
    today: [
      task(1, 'Send the poster to the printer', 1, day(-1), studio),
      task(2, 'Reply to Maya about the workshop', 2, day(0) + 'T' + '17:30:00', studio),
      task(3, 'Water the plants', 4, day(0), Object.assign({ again: 'every 3 days' }, house)),
      task(4, 'Book the train to the coast', 3, day(0), Object.assign({ note: 'Window seat, morning' }, trip)),
      task(5, 'Read two chapters', 4, day(0), Object.assign({ again: 'every day', labels: ['evening'] }, house)),
      task(6, 'Back up the photo drive', 3, day(0), studio),
    ],
    inbox: [
      task(11, 'Ideas for the spring window', 4, null),
      task(12, 'Return the library books', 2, day(2)),
      task(13, 'Fix the squeaky door', 4, null, { note: 'Oil is in the hall cupboard' }),
      task(14, 'Try the lentil recipe', 4, null, { labels: ['cooking'] }),
      task(15, 'New strings for the guitar', 3, day(4)),
      task(16, 'Call the bike shop', 4, null),
    ],
  };
}

function weather() {
  const hour = new Date(); hour.setMinutes(0, 0, 0);
  const hours = Array.from({ length: 24 }, (_, i) => new Date(hour.getTime() + i * 60 * MINUTE));
  const isDay = (d) => (d.getHours() >= 6 && d.getHours() < 19 ? 1 : 0);
  const warmth = (d) => 18 + 6 * Math.sin((d.getHours() - 9) / 24 * 2 * Math.PI);
  const codes = [1, 1, 0, 0, 2, 2, 3, 3, 61, 61, 2, 1, 0, 0, 0, 1, 1, 2, 2, 3, 3, 2, 1, 0];
  return {
    current: { temperature_2m: warmth(hour), weather_code: 1, is_day: isDay(hour) },
    hourly: { time: hours.map((d) => d.toISOString()), temperature_2m: hours.map(warmth), weather_code: codes, is_day: hours.map(isDay) },
    daily: { temperature_2m_max: [24.2], temperature_2m_min: [12.4] },
  };
}

const mac = {
  data: {},
  onChange() {},
  openPage() {},
  locked: false,
  song: 0, playing: true, position: 61000, since: Date.now(),
  volume: 42, muted: false,

  start() {
    this.running = new Set(['messages', 'mail', 'notes', 'editor', 'browser', 'music', 'sketches']);
    this.tasks = firstTasks();
    this.outputs = [{ n: 1, name: 'MacBook speakers', kind: 'laptop', on: true }, { n: 2, name: 'Studio headphones', kind: 'headphones', on: false }, { n: 3, name: 'Desk monitor', kind: 'monitor', on: false }];
    this.data.weather = weather();
    this.data.work = { sessions: [
      { id: 'demo:1', tool: 'claude', name: 'garden-planner', project: 'garden-planner', status: 'busy', since: Date.now() - 6 * MINUTE, turnStartedAt: Date.now() - 6 * MINUTE },
      { id: 'demo:2', tool: 'codex', name: 'photo-index', project: 'photo-index', status: 'idle', since: Date.now() - 48 * MINUTE },
    ] };
    this.data.push = {};
    this.push('running', [...this.running]);
    this.push('locked', false);
    this.push('music', true);
    this.push('cover', SONGS[0].cover);
    this.push('lyrics', false);
    this.push('outputs', this.outputs);
    this.push('dnd', { on: false });
    this.push('recording', { on: false });
    this.push('tasks', this.tasks);
    const event = (n, calendar, colour, title, start, minutes, join) => ({ n, calendar, colour, title, start, end: start + minutes * MINUTE, allDay: false, join });
    const morning = new Date(); morning.setDate(morning.getDate() + 1); morning.setHours(9, 30, 0, 0);
    this.push('meetings', { calendars: ['Work', 'Home'], events: [
      event(21, 'Work', '#0a84ff', 'Poster review', at(10), 30, 'Meet'),
      event(22, 'Work', '#bf5af2', 'Coffee with Maya', at(95), 45),
      event(31, 'Home', '#30d158', 'Pick up the parcel', at(150), 20),
      event(23, 'Work', '#0a84ff', 'Weekly plan', +morning, 30, 'Zoom'),
      event(24, 'Work', '#ff9f0a', 'Print shop visit', +morning + 150 * MINUTE, 60),
      event(32, 'Home', '#30d158', 'Dinner at Theo’s', +morning + 600 * MINUTE, 120),
    ] });
    this.tick();
    setInterval(() => this.tick(), 1000);
    this.onChange('push');
  },

  push(key, value) {
    this.data.push = Object.assign({}, this.data.push, { ['dekko-' + key]: { data: value, at: Date.now() } });
    this.onChange('push');
  },

  now() { return Math.min(this.position + (this.playing ? Date.now() - this.since : 0), SONGS[this.song].durMs); },

  tick() {
    const wave = (period, low, high, phase = 0) => low + (high - low) * (.5 + .5 * Math.sin(Date.now() / 1000 / period * 2 * Math.PI + phase));
    const { title, artist, album, durMs } = SONGS[this.song];
    if (this.now() >= durMs) this.change(1);
    this.data.state = {
      ts: Date.now(),
      media: { app: 'Music', title, artist, album, durMs, posMs: this.now(), playing: this.playing, canSeek: true, artId: this.song + 1 },
      audio: { volume: this.volume, muted: this.muted, canControl: true },
      pc: {
        cpu: wave(37, 9, 34), ramUsedGb: wave(120, 13.2, 14.6), ramTotalGb: 24, netDownBps: wave(23, 2e5, 6.4e6), netUpBps: wave(17, 4e4, 5e5, 1),
        battery: { percent: 86, status: 'battery' }, disks: [{ name: '/', usedGb: 292, totalGb: 494, isSystem: true }],
      },
    };
    this.onChange('state');
  },

  change(step) {
    this.song = (this.song + step + SONGS.length) % SONGS.length;
    this.position = 0;
    this.since = Date.now();
    this.push('cover', SONGS[this.song].cover);
  },

  lock(on) { this.locked = on; this.push('locked', on); if (on) this.openPage('shortcuts'); },
  go(page) { this.push('go', { to: page, id: Date.now() }); },
  finishSession() {
    const sessions = this.data.work.sessions, busy = sessions.find((item) => item.status === 'busy');
    if (!busy) {   // the next press has one to finish again
      sessions[0].status = 'busy';
      sessions[0].since = sessions[0].turnStartedAt = Date.now() - 6 * MINUTE;
      this.onChange('work');
      setTimeout(() => this.finishSession(), 300);
      return;
    }
    Object.assign(busy, { status: 'idle', since: Date.now(), model: 'Example model', lastTool: 'Ran 42 tests', totalTokens: 187000 });
    this.onChange('work');
  },
  announceMeeting() {
    this.push('notify', { id: Date.now(), kind: 'meeting', badge: 'video', title: 'Poster review', text: 'Starts in 2 min', ms: 15000, join: 21, joinLabel: 'Join Meet',
      details: [['Calendar', 'Work'], ['With', 'Maya, Theo'], ['Where', 'Meet']] });
  },

  run(id, value) {
    const task = this.tasks.today.concat(this.tasks.inbox).find((item) => item.n === value);
    if (id.startsWith('open-')) this.running.add(id.slice(5));
    if (id.startsWith('close-')) this.running.delete(id.slice(6));
    if (/^(open|close)-/.test(id)) return setTimeout(() => this.push('running', [...this.running]), 250);
    if (id.startsWith('task-') && id !== 'task-open') return setTimeout(() => this.changeTask(id.slice(5), task), 500);
    switch (id) {
      case 'volume': this.volume = value; this.muted = false; break;
      case 'mute': this.muted = !this.muted; break;
      case 'play': this.position = this.now(); this.since = Date.now(); this.playing = !this.playing; this.push('music', this.playing); break;
      case 'next': this.change(1); break;
      case 'previous': this.change(-1); break;
      case 'seek': this.position = value; this.since = Date.now(); break;
      case 'lyrics': this.push('lyrics', value === 1); break;
      case 'output': this.outputs = this.outputs.map((item) => Object.assign({}, item, { on: item.n === value })); this.push('outputs', this.outputs); break;
      case 'dnd': this.push('dnd', { on: !this.data.push['dekko-dnd'].data.on }); break;
      case 'record': {
        const on = this.data.push['dekko-recording'].data.on;
        this.push('recording', on ? { on: false, saved: true } : { on: true, since: Date.now(), microphone: true });
        break;
      }
      case 'lock': this.lock(true); break;
    }
    this.tick();
  },

  changeTask(what, task) {
    if (what === 'sync' || !task) return this.push('tasks', Object.assign({}, this.tasks));
    if (what === 'done') this.tasks = { today: this.tasks.today.filter((item) => item !== task), inbox: this.tasks.inbox.filter((item) => item !== task) };
    else if (/^p\d$/.test(what)) task.priority = Number(what[1]);
    else {
      const weekday = (new Date().getDay() + 6) % 7;
      const offset = { today: 0, tomorrow: 1, weekend: ((5 - weekday + 7) % 7) || 7, 'next-week': 7 - weekday }[what];
      task.due = what === 'no-date' ? null : day(offset) + (task.due || '').slice(10);
    }
    this.push('tasks', Object.assign({}, this.tasks));
  },
};
