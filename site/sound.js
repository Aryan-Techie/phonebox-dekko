// The songs of the demo, played for real. The phone says what should be heard, this makes it so.
// Every song is a loop of about 50 seconds with a quarter of a second of itself on both ends (tools/songs.py makes them),
// so the seam cannot be heard whatever silence a browser's decoder adds.
const sound = (() => {
  const LOOPS = [
    { file: '/songs/tide.mp3', beat: 60 / 76, beats: 64 },
    { file: '/songs/planets.mp3', beat: 60 / 112, beats: 96 },
    { file: '/songs/bus.mp3', beat: 60 / 92, beats: 80 },
  ];
  const EDGE = .25;
  // the three sound outputs of the demo: a laptop has no bass, headphones have plenty, a monitor sounds like a box
  const OUTPUTS = { 1: { low: 130, warm: 0, high: 15000 }, 2: { low: 20, warm: 5, high: 20000 }, 3: { low: 320, warm: -3, high: 4200 } };

  let context, volume, low, warm, high, meter, levels, playing = null, wanted = 0, last = { song: -1, buffer: null }, lastTick = 0;
  let onBlocked = () => {}, ready = false;

  function wake() {
    if (!context) {
      try { navigator.audioSession.type = 'playback'; } catch { /* only Safari has it: play although the phone is on silent */ }
      context = new AudioContext();
      const filter = (type, frequency) => { const node = context.createBiquadFilter(); node.type = type; node.frequency.value = frequency; return node; };
      low = filter('highpass', OUTPUTS[1].low); warm = filter('lowshelf', 120); high = filter('lowpass', OUTPUTS[1].high);
      volume = context.createGain();
      meter = context.createAnalyser(); meter.fftSize = 512; meter.smoothingTimeConstant = .78; levels = new Uint8Array(meter.frequencyBinCount);
      meter.connect(low).connect(warm).connect(high).connect(volume).connect(context.destination);
      context.addEventListener('statechange', () => { if (context.state === 'running') { onBlocked(false); if (playing) begin(playing.mac); } });
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    return context;
  }

  const place = (mac) => (mac.now() / 1000) % (LOOPS[mac.song].beat * LOOPS[mac.song].beats);

  async function load(song) {
    if (last.song === song) return last.buffer;
    const data = await (await fetch(LOOPS[song].file)).arrayBuffer();
    const buffer = await context.decodeAudioData(data);
    last = { song, buffer };
    return buffer;
  }

  function end() {
    if (!playing) return;
    const { source, fade } = playing;
    fade.gain.setTargetAtTime(0, context.currentTime, .04);
    source.stop(context.currentTime + .3);
    playing = null;
  }

  async function begin(mac) {
    const mine = ++wanted;
    let buffer;
    try { buffer = await load(mac.song); } catch { return; }      // no network: the phone still shows the song
    if (mine !== wanted || !mac.playing) return;
    end();
    const loop = LOOPS[mac.song], source = context.createBufferSource(), fade = context.createGain(), at = place(mac);
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = EDGE;
    source.loopEnd = EDGE + loop.beat * loop.beats;
    fade.gain.setValueAtTime(0, context.currentTime);
    fade.gain.linearRampToValueAtTime(1, context.currentTime + .06);
    source.connect(fade).connect(meter);
    source.start(0, EDGE + at);
    playing = { mac, source, fade, song: mac.song, beat: loop.beat, zero: context.currentTime - at };
    setTimeout(() => onBlocked(context.state !== 'running'), 400);
  }

  return {
    /** Makes what is heard what the phone shows: call it after anything changed. */
    follow(mac) {
      if (!context && !mac.playing) return;
      wake();
      const loud = mac.muted ? 0 : (mac.volume / 100) ** 1.7;
      volume.gain.setTargetAtTime(loud, context.currentTime, .03);
      const out = OUTPUTS[mac.outputs.find((item) => item.on).n];
      low.frequency.setTargetAtTime(out.low, context.currentTime, .05);
      warm.gain.setTargetAtTime(out.warm, context.currentTime, .05);
      high.frequency.setTargetAtTime(out.high, context.currentTime, .05);
      if (!mac.playing) { wanted++; end(); return; }
      const length = playing && playing.beat * LOOPS[playing.song].beats;
      const off = playing && Math.abs(((context.currentTime - playing.zero) % length) - place(mac));
      if (!playing || playing.song !== mac.song || Math.min(off, length - off) > .25) begin(mac);
    },
    /** Fetches the first song when somebody comes near it, so that the first tap is heard at once. It is larger than the rest of the page. */
    prepare() { if (!ready && !navigator.connection?.saveData) fetch(LOOPS[0].file).catch(() => {}); ready = true; },
    /** The short sound a computer makes when its volume changes while nothing plays. */
    tick() {
      wake();
      const now = context.currentTime;
      if (playing || now - lastTick < .11) return;
      lastTick = now;
      const tone = context.createOscillator(), shape = context.createGain();
      tone.frequency.setValueAtTime(620, now); tone.frequency.exponentialRampToValueAtTime(310, now + .05);
      shape.gain.setValueAtTime(.5, now); shape.gain.exponentialRampToValueAtTime(.001, now + .09);
      tone.connect(shape).connect(meter); tone.start(now); tone.stop(now + .1);
    },
    /** Air: a camera's click, or a rocket. */
    puff(seconds, from, to, strength) {
      wake();
      const now = context.currentTime, noise = context.createBufferSource(), shape = context.createGain(), colour = context.createBiquadFilter();
      const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;
      colour.type = 'lowpass'; colour.frequency.setValueAtTime(from, now); colour.frequency.exponentialRampToValueAtTime(to, now + seconds);
      shape.gain.setValueAtTime(strength, now); shape.gain.exponentialRampToValueAtTime(.001, now + seconds);
      noise.connect(colour).connect(shape).connect(meter); noise.start();
      return () => shape.gain.setTargetAtTime(0, context.currentTime, .05);
    },
    /** How far into a beat the music is, from 0 to 1, and which beat. Null while nothing is heard. */
    beat() {
      if (!playing || context.state !== 'running') return null;
      const beats = (context.currentTime - playing.zero) / playing.beat;
      return { count: Math.floor(beats), part: beats % 1 };
    },
    /** The spectrum in `count` steps from 0 to 1, low notes first. Null while nothing is heard. */
    spectrum(count) {
      if (!playing || context.state !== 'running') return null;
      meter.getByteFrequencyData(levels);
      return Array.from({ length: count }, (_, i) => {
        const from = Math.floor(1 + 150 * (i / count) ** 2), to = Math.max(from + 1, Math.floor(1 + 150 * ((i + 1) / count) ** 2));
        return levels.subarray(from, to).reduce((sum, level) => sum + level, 0) / (to - from) / 255;
      });
    },
    resume() { if (context) wake(); },
    set onBlocked(told) { onBlocked = told; },
    get state() { return { heard: !!playing && context.state === 'running', song: playing?.song, volume: volume?.gain.value }; },
  };
})();
