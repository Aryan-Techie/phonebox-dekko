// An invented computer: every name, song, task and meeting here is made up. It keeps the state the pages read and reacts to
// the shortcuts they run, the way dekko-mac and PhoneBox do on a real one.

const MINUTE = 60e3;
const COVERS = __COVERS__;   // demo/covers, by name
const SONGS = __SONGS__.concat([   // before these, the songs tools/pictures.py adds
  { title: 'Slow Tide', artist: 'The Quiet Meridian', album: 'Harbour Hours', durMs: 214000, cover: COVERS.tide },
  { title: 'Paper Planets', artist: 'Nova Lindqvane', album: 'Small Orbits', durMs: 187000, cover: COVERS.planets },
  { title: 'Night Bus Home', artist: 'Juniper Statica', album: 'Last Stop, First Light', durMs: 243000, cover: COVERS.bus },
]);

const WALLPAPER = __WALLPAPER__;   // of the desktop, in a preview of somebody's own settings
const COMMANDS = __COMMANDS__;   // shortcuts that run something and come to an end
const KEYS = __KEYS__;   // shortcuts that press keys: nothing opens, nothing runs
const UNDATED = __UNDATED__;     // the tasks are from notes or Apple's Reminders: the second list has only those without a day
const NAMES = __NAMES__;     // the user's own for the stopwatch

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
    ].map((one) => (UNDATED ? Object.assign(one, house, { due: null }) : one)),
  };
}

/** What Todoist has beside the inbox: [{ n, name, colour, in }], and the tasks in each. */
const PROJECTS = [{ n: 71, name: 'Studio', colour: '#4073ff' }, { n: 72, name: 'Spring exhibition', colour: '#884dff', in: 'Studio' }, { n: 73, name: 'Home', colour: '#299438' }, { n: 74, name: 'Trip', colour: '#ff9933' }, { n: 75, name: 'Someday', colour: '#808080' }];
function projectTasks() {
  const task = (n, text, priority, due, more) => Object.assign({ n, text, note: '', priority, due, again: '', project: '', colour: '#808080', labels: [], child: false }, more);
  return {
    71: [task(31, 'Order new paper', 3, day(3)), task(32, 'Archive last year’s files', 4, null)],
    72: [task(33, 'Write the wall text', 2, day(5)), task(34, 'Ask Theo for the ladder', 4, null, { section: 'Setting up' }), task(35, 'Measure the long wall', 3, day(1), { section: 'Setting up' }),
      task(36, 'Mark the hooks', 4, null, { section: 'Setting up', child: true }), task(37, 'Print the invitations', 1, day(2), { section: 'Opening' }), task(38, 'Choose the music', 4, null, { section: 'Opening' })],
    73: [task(39, 'Descale the kettle', 4, null), task(40, 'Oil the garden gate', 4, day(6))],
    74: [task(41, 'Find the big suitcase', 4, null), task(42, 'Reserve a table by the harbour', 3, day(9))],
    75: [],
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
  live: { microphone: [], camera: false, muted: false, canMute: false },

  start() {
    this.running = new Set([   // of demo/config.json and of tools/pictures.json
      'messages', 'mail', 'notes', 'editor', 'browser', 'music', 'sketches',
      'whatsapp', 'claude', 'youtube-music', 'vs-code', 'safari', 'todoist',
    ]);
    this.tasks = firstTasks();
    this.boxes = Object.assign({ 0: this.tasks.inbox }, projectTasks());      // the second list, by the number of its project
    if (!UNDATED) this.tasks.projects = PROJECTS;
    this.outputs = [{ n: 1, name: 'MacBook speakers', kind: 'laptop', on: true }, { n: 2, name: 'Studio headphones', kind: 'headphones', on: false }, { n: 3, name: 'Desk monitor', kind: 'monitor', on: false }];
    this.data.weather = weather();
    this.data.work = { sessions: [
      { id: 'demo:1', pid: 501, tool: 'claude', name: 'garden-planner', project: 'garden-planner', status: 'busy', since: Date.now() - 6 * MINUTE, turnStartedAt: Date.now() - 6 * MINUTE, startedAt: Date.now() - 95 * MINUTE, lastTool: 'Running the tests', contextPercent: 41 },
      { id: 'demo:2', pid: 502, tool: 'codex', name: 'photo-index', project: 'photo-index', status: 'idle', since: Date.now() - 48 * MINUTE, startedAt: Date.now() - 170 * MINUTE },
      { id: 'demo:3', pid: 503, tool: 'claude', name: 'recipe-site', project: 'recipe-site', status: 'waiting', waitingFor: 'May it change 3 files?', since: Date.now() - 2 * MINUTE, startedAt: Date.now() - 40 * MINUTE },
      { id: 'demo:4', pid: 504, tool: 'codex', name: 'tide-clock', project: 'tide-clock', status: 'busy', since: Date.now() - 1 * MINUTE, turnStartedAt: Date.now() - 1 * MINUTE, startedAt: Date.now() - 12 * MINUTE, lastTool: 'Reading main.c' },
      { id: 'demo:5', pid: 505, tool: 'claude', name: 'letter-to-the-council', project: 'letters', status: 'idle', since: Date.now() - 4 * MINUTE, startedAt: Date.now() - 25 * MINUTE },
    ] };
    const limit = (label, percent, days, hoursLeft) => ({ label, percent, windowSec: days * 86400, resetsAt: Date.now() + hoursLeft * 60 * MINUTE, severity: 'normal' }), session = 5 / 24;
    this.data.quotas = { providers: [
      { id: 'claude', name: 'Claude', plan: 'Max', updatedAt: Date.now(), limits: [limit('5-hour session', 34, session, 2.6), limit('Weekly', 52, 7, 76)] },
      { id: 'codex', name: 'Codex', plan: 'Pro', updatedAt: Date.now(), limits: [limit('5-hour', 12, session, 4.1), limit('Weekly', 81, 7, 44)] },
    ] };
    this.data.push = {};
    this.push('go', { to: 'shortcuts', id: 0 });      // hotkeys are in use here, so the pages say which one is on screen
    this.push('running', [...this.running]);
    this.push('locked', false);
    this.tellMusic();
    this.push('cover', SONGS[0].cover);
    this.push('lyrics', false);
    this.push('outputs', this.outputs);
    this.push('dnd', { on: false });
    this.push('live', this.live);
    this.push('away', false);
    this.push('recording', { on: false });
    if (WALLPAPER) this.push('wallpaper', WALLPAPER);
    this.push('checkouts', { 501: { repo: 'garden-planner', branch: 'main', folder: '~/code/garden-planner' }, 503: { repo: 'recipe-site', branch: 'new-search', folder: '~/code/recipe-site' }, 504: { repo: 'tide-clock', branch: 'moon-phase', folder: '~/code/tide-clock' } });
    this.push('tasks', this.tasks);
    this.watch = { state: 'idle', name: '', task: 0, since: 0, before: 0, length: 0, asked: 0, choice: 0, timed: 0, custom: 0, times: [], sound: true, line: true, tasks: true, inbox: false, own: [...NAMES], asking: null, opened: 0, rest: null, day: day(0), days: [125, 190, 75, 0, 45, 260, 155], undo: null,
      names: [['Client work', 310], ['Write the wall text', 265], ['Writing', 140], ['', 90], ['Study', 45]],
      parts: [[[0, 60], [1, 45], [3, 20]], [[0, 130], [2, 60]], [[1, 50], [4, 25]], [], [[2, 45]], [[0, 120], [1, 100], [3, 40]], [[1, 70], [2, 35], [3, 30], [4, 20]]],
      sessions: [[[540, 600, 0], [630, 675, 1], [840, 860, 3]], [[545, 675, 0], [780, 840, 2]], [[600, 650, 1], [900, 925, 4]], [], [[1080, 1125, 2]],
        [[520, 640, 0], [660, 700, 1], [790, 850, 1], [930, 970, 3]], [[485, 555, 1], [570, 605, 2], [612, 642, 3], [650, 670, 4]]],
      last: 710, goal: 240, facts: { streak: 9, longest: 130, hours: [9, 12] },
      weeks: Array.from({ length: 70 }, (_, i) => (i > 44 && i < 54 ? 245 + i % 3 * 10 : new Date(Date.now() - (83 - i) * 24 * 60 * MINUTE).getDay() % 6 ? Math.round(60 + 175 * Math.abs(Math.sin(i * 1.3))) : i % 4 ? 0 : 45)) };
    this.watch.weeks.push(100, 150, 120, 0, 40, 180, 120, ...this.watch.days);      // together what `last` says
    this.watch.year = [...Array.from({ length: 287 }, (_, i) => (i < 60 || (i > 200 && i < 211) ? 0 : new Date(Date.now() - (370 - i) * 24 * 60 * MINUTE).getDay() % 6 ? Math.round(40 + 215 * Math.abs(Math.sin(i * 1.7 + i * i * .01))) : i % 5 ? 0 : 50)), ...this.watch.weeks];      // since spring, with a holiday
    this.watch.yearFacts = { streak: 14, longest: 161, hours: [9, 12] };
    this.tellWatch();
    const event = (n, calendar, colour, title, start, minutes, join) => ({ n, calendar, colour, title, start, end: start + minutes * MINUTE, allDay: false, join });
    const morning = new Date(); morning.setDate(morning.getDate() + 1); morning.setHours(9, 30, 0, 0);
    this.push('meetings', { calendars: ['Work', 'Home'], events: [
      event(21, 'Work', '#0a84ff', 'Design review', at(10), 30, 'Meet'),
      event(22, 'Work', '#bf5af2', 'Lunch with Maya', at(130), 45),
      event(31, 'Home', '#30d158', 'Pick up the parcel', at(150), 20),
      event(23, 'Work', '#0a84ff', 'Team standup', +morning, 15, 'Meet'),
      event(24, 'Work', '#ff9f0a', 'Sprint planning', +morning + 90 * MINUTE, 60, 'Zoom'),
      event(25, 'Work', '#0a84ff', 'Product demo', +morning + 330 * MINUTE, 30, 'Meet'),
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

  // ---- the stopwatch, as dekko-stopwatch keeps it

  tellWatch() {
    const { watch } = this;
    clearTimeout(this.ringing);
    const zero = watch.state === 'running' && watch.length ? watch.since + watch.length - watch.before : watch.rest;
    if (zero) this.ringing = setTimeout(() => this.changeWatch('ring'), zero - Date.now());
    this.push('stopwatch', Object.assign({}, watch, { days: [...watch.days] }));
  },
  /** What runs began so many ms ago. For films, which cannot wait. */
  beganBefore(ms) { this.watch.since = Date.now() - ms; this.tellWatch(); },
  changeWatch(what, value) {
    const { watch } = this, now = Math.floor(Date.now() / 1000) * 1000, ran = watch.since ? now - watch.since : 0;
    const before = watch.before + ran, days = [...watch.days.slice(0, 6), watch.days[6] + Math.round(ran / MINUTE)];
    if (what === 'length') Object.assign(watch, { choice: value, timed: value || watch.timed });
    const task = (n) => this.tasks.today.concat(this.tasks.inbox).find((item) => item.n === n), called = (name) => { if (name) watch.times = [[name, watch.asked || (watch.times.find(([one]) => one === name) || [])[1] || 0], ...watch.times.filter(([one]) => one !== name)]; };
    if (what === 'goal') watch.goal = value * 60;
    if (['sound', 'line', 'tasks', 'inbox'].includes(what)) watch[what] = value === 1;
    if (what === 'forget') watch.own = watch.own.filter((_, i) => i !== value - 1);
    if (what === 'cancel-new') watch.asking = null;
    if (what === 'new' || what === 'for-new') {      // the window on the computer. Here nobody sees it, so a name comes by itself
      watch.opened = Date.now();
      watch.asking = { at: watch.opened, why: this.why };
      this.newOne = { minutes: what === 'new' ? value : null };
      const { at } = watch.asking;
      if (this.types && !this.why) setTimeout(() => { if (watch.asking && watch.asking.at === at) this.typed(this.types); }, 2600);
    }
    if (what === 'for-task' || what === 'for-name') {
      const name = !value ? '' : what === 'for-name' ? watch.own[value - 1] : task(value).text, number = what === 'for-task' ? value : 0;
      if (watch.state !== 'idle') Object.assign(watch, { name, task: number });
      else if (watch.undo) { watch.undo = Object.assign({}, watch.undo, { name }); Object.assign(this.unfinished, { name, task: number }); }
      called(name);
    }
    if (['start', 'name', 'timer', 'task', 'named'].includes(what)) {
      const [n, minutes] = what === 'timer' ? [0, value] : what === 'start' || what === 'name' ? [value, watch.choice] : [Math.floor(value / 1000), value % 1000], byName = what === 'name' || what === 'named', length = minutes * MINUTE, found = byName ? null : task(n);
      Object.assign(watch, { choice: minutes, timed: minutes || watch.timed, asked: minutes, task: found ? n : 0 });
      if (minutes && ![15, 25, 45, 60, 90].includes(minutes)) watch.custom = minutes;
      Object.assign(watch, { state: 'running', name: byName ? watch.own[n - 1] : found ? found.text : '', since: now, before: 0, length, rest: null, undo: null });
      called(watch.name);
    }
    if (what === 'ring') {
      if (watch.state === 'running') Object.assign(watch, { state: 'over', since: 0, before: watch.length, days: [...days.slice(0, 6), watch.days[6] + Math.round((watch.length - watch.before) / MINUTE)] });
      watch.rest = null;
    }
    if (what === 'more') Object.assign(watch, { length: watch.length + 5 * MINUTE }, watch.state === 'over' ? { state: 'running', since: now } : {});
    if (what === 'again') Object.assign(watch, { state: 'running', since: now, before: 0, length: watch.asked * MINUTE, days: watch.state === 'over' ? watch.days : days });
    if (what === 'pause') Object.assign(watch, { state: 'paused', since: 0, before, days });
    if (what === 'resume') Object.assign(watch, { state: 'running', since: now, length: watch.state === 'over' ? 0 : watch.length });
    if (what === 'finish' || what === 'break') {
      this.unfinished = Object.assign({}, watch);
      const kept = before >= MINUTE;
      Object.assign(watch, { state: 'idle', name: '', task: 0, since: 0, before: 0, length: 0, rest: what === 'break' ? now + 5 * MINUTE : null, undo: { name: watch.name, minutes: kept ? Math.round(before / MINUTE) : 0, until: now + MINUTE } }, kept && ran ? { days } : {});
    }
    if (what === 'undo' && this.unfinished) Object.assign(watch, this.unfinished, { undo: null });
    this.tellWatch();
  },

  types: 'Learn guitar', why: '',
  /** What somebody typed in the window on the computer; nothing if they closed it. */
  typed(name) {
    const { watch } = this, { minutes } = this.newOne;
    watch.asking = null;
    if (!name) return this.tellWatch();
    if (!watch.own.includes(name)) watch.own = [...watch.own, name];
    const n = watch.own.indexOf(name) + 1;
    if (minutes === null) this.changeWatch('for-name', n);
    else this.changeWatch('named', n * 1000 + minutes);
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
        cpu: wave(37, 9, 34), cpuTemp: wave(61, 46, 53), ramUsedGb: wave(120, 13.2, 14.6), ramTotalGb: 24, netDownBps: wave(23, 2e5, 6.4e6), netUpBps: wave(17, 4e4, 5e5, 1),
        battery: { percent: 86, status: 'battery' }, disks: [{ name: '/', usedGb: 292, totalGb: 494, isSystem: true }],
      },
    };
    this.onChange('state');
  },

  tellMusic(fromIsland = false, since = Date.now()) {
    this.push('music', this.playing);
    this.push('open-music', this.playing && !fromIsland);
    this.push('paused', this.playing ? 0 : since);
  },
  pauseSince(time) { this.playing = false; this.tellMusic(false, time); this.tick(); },
  rename(title, artist) { Object.assign(SONGS[this.song], { title, artist }); this.tick(); },

  change(step) {
    this.song = (this.song + step + SONGS.length) % SONGS.length;
    this.position = 0;
    this.since = Date.now();
    this.push('cover', SONGS[this.song].cover);
  },

  lock(on) { this.locked = on; this.push('locked', on); if (on) this.openPage('shortcuts'); this.onLock(on); },
  onLock() {},
  leave(on) { this.push('away', on); if (on) this.openPage('shortcuts'); },
  /** A call begins or ends: its app uses the microphone and, if it is one with pictures, the camera. */
  call(on, camera = true) {
    this.live = on ? { microphone: ['Meet'], camera, muted: false, canMute: true } : { microphone: [], camera: false, muted: false, canMute: false };
    this.push('live', this.live);
    this.onCall(on);
  },
  onCall() {},
  /** A hotkey, as the helpers do it: a page of ours on the screen acts itself, and pressed again it goes back. */
  go(page) {
    const shown = this.data.push['dekko-page'];
    if (page === 'next' || page === 'previous' || (shown && shown.data % 10)) return this.push('go', { to: page, id: Date.now() });
    this.turn(page);
  },
  /** To this page, wherever the phone is, and to nothing above or below it. */
  turn(page) {
    this.push('go', { to: page, id: Date.now(), turn: true });
    this.openPage(['controls', 'standby'].includes(page) ? 'shortcuts' : page);
  },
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
  asksAgain() {
    Object.assign(this.data.work.sessions[0], { status: 'waiting', since: Date.now(), waitingFor: 'May it change 3 files?', lastTool: null });
    this.onChange('work');
  },
  announceMeeting() {
    const clock = (minutes) => new Date(Date.now() + minutes * MINUTE).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    this.push('notify', { id: Date.now(), kind: 'meeting', badge: 'video', title: 'Design review', text: 'Starts in 2 min', ms: 15000, join: 21, joinLabel: 'Join Meet',
      details: [['Time', clock(2) + ' to ' + clock(32)], ['Calendar', 'Work'], ['Where', 'Meet']] });
  },

  run(id, value) {
    const task = this.tasks.today.concat(this.tasks.inbox).find((item) => item.n === value);
    if (id === 'shown') {
      const now = this.data.push['dekko-page'], on = now ? now.data % 10 : 0;
      if (value % 10 || !on || on === Math.floor(value / 10)) this.push('page', value);      // as the helpers: one that notices late that it is gone does not hide the one that came
      return;
    }
    if (id.startsWith('stopwatch-')) return setTimeout(() => this.changeWatch(id.slice(10), value), 250);
    if (id === 'task-project') return setTimeout(() => {
      this.tasks = Object.assign({}, this.tasks, { inbox: this.boxes[value], project: PROJECTS.find((project) => project.n === value) });
      this.push('tasks', this.tasks);
    }, 600);
    if (id.startsWith('open-')) {
      const name = id.slice(5);
      if (KEYS.includes(name)) return;
      if (COMMANDS.includes(name) && !this.running.has(name)) setTimeout(() => {
        if (!this.running.delete(name)) return;   // stopped by a hold
        this.push('running', [...this.running]);
        this.push('ran', { id: name, ok: true });
      }, 2600);
      this.running.add(name);
    }
    if (id.startsWith('close-')) this.running.delete(id.slice(6));
    if (/^(open|close)-/.test(id)) return setTimeout(() => this.push('running', [...this.running]), 250);
    if (id === 'task-split') return this.push('tasks-split', value);
    if (id.startsWith('task-') && id !== 'task-open') return setTimeout(() => this.changeTask(id.slice(5), task), 500);
    if (id === 'session') return setTimeout(() => {      // its window came up, and the question in it was answered
      const session = this.data.work.sessions.find((item) => item.pid === value);
      if (!session || session.status !== 'waiting') return;
      Object.assign(session, { status: 'busy', since: Date.now(), turnStartedAt: Date.now(), waitingFor: null, lastTool: 'Changing 3 files' });
      this.onChange('work');
    }, 1500);
    switch (id) {
      case 'volume': this.volume = value; this.muted = false; break;
      case 'mute': this.muted = !this.muted; break;
      case 'play': case 'play-here': this.position = this.now(); this.since = Date.now(); this.playing = !this.playing; this.tellMusic(id === 'play-here'); break;
      case 'next': this.change(1); break;
      case 'previous': this.change(-1); break;
      case 'seek': this.position = value; this.since = Date.now(); break;
      case 'lyrics': this.push('lyrics', value === 1); break;
      case 'output': this.outputs = this.outputs.map((item) => Object.assign({}, item, { on: item.n === value })); this.push('outputs', this.outputs); break;
      case 'dnd': this.push('dnd', { on: !this.data.push['dekko-dnd'].data.on }); break;
      case 'microphone': this.live = Object.assign({}, this.live, { muted: !this.live.muted }); this.push('live', this.live); break;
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
    if (what === 'done') {
      for (const n in this.boxes) this.boxes[n] = this.boxes[n].filter((item) => item !== task);
      this.tasks = Object.assign({}, this.tasks, { today: this.tasks.today.filter((item) => item !== task), inbox: this.tasks.inbox.filter((item) => item !== task) });
    }
    else if (/^p\d$/.test(what)) task.priority = Number(what[1]);
    else {
      const weekday = (new Date().getDay() + 6) % 7;
      const offset = { today: 0, tomorrow: 1, weekend: ((5 - weekday + 7) % 7) || 7, 'next-week': 7 - weekday }[what];
      task.due = what === 'no-date' ? null : day(offset) + (task.due || '').slice(10);
      if (UNDATED) this.tasks.inbox = this.tasks.inbox.filter((item) => !item.due);
    }
    this.push('tasks', Object.assign({}, this.tasks));
  },
};
