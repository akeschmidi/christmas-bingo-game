// Alle Klänge entstehen live per Web Audio: keine Dateien, keine Ladezeit, keine Startlücke.
const sounds = (() => {
    // Ohne Web Audio läuft das Spiel stumm weiter
    if (!window.AudioContext) return { wake() {}, startRoll() {}, stopRoll() {}, fanfare() {}, finale() {}, stopFinale() {}, check() {} };

    // iPhone: auch bei stummgeschaltetem Klingelton abspielen
    if (navigator.audioSession) navigator.audioSession.type = 'playback';

    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const makeNoise = (seconds, shape) => {
        const buffer = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const data = buffer.getChannelData(c);
            for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * shape(i / data.length);
        }
        return buffer;
    };
    const noise = makeNoise(2, () => 1);

    const master = new GainNode(ctx, { gain: 0.55 });
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 12, attack: 0.002, release: 0.15 });
    const hall = new ConvolverNode(ctx, { buffer: makeNoise(1.8, (x) => (1 - x) ** 4) });
    const hallSend = new GainNode(ctx, { gain: 0.22 });
    master.connect(limiter).connect(ctx.destination);
    hallSend.connect(hall).connect(master);
    // Nimmt allen Klängen die grellen Höhen
    const music = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200, Q: 0.5 });
    music.connect(master);
    music.connect(hallSend);

    const envelope = (at, volume, attack, length, target) => {
        const gain = new GainNode(ctx, { gain: 0 });
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volume, at + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        gain.connect(target);
        return gain;
    };
    const tone = (at, frequency, volume, length, target, type = 'sine') => {
        const osc = new OscillatorNode(ctx, { type, frequency });
        osc.connect(envelope(at, volume, 0.007, length, target));
        osc.start(at);
        osc.stop(at + length);
        return osc;
    };
    const hiss = (at, volume, length, target, filter) => {
        const source = new AudioBufferSourceNode(ctx, { buffer: noise });
        source.connect(new BiquadFilterNode(ctx, filter)).connect(envelope(at, volume, 0.001, length, target));
        source.start(at, Math.random() * 1.5, length);
    };

    const note = (midi) => 440 * 2 ** ((midi - 69) / 12);
    const bell = (at, midi, volume, target = music) => {
        [[1, 1, 1.8], [2, 0.18, 1], [2.76, 0.08, 0.4]].forEach(([ratio, level, length]) =>
            tone(at, note(midi) * ratio, volume * level, length, target));
    };
    const sleighBell = (at, volume, target = music) => {
        hiss(at, volume, 0.13, target, { type: 'highpass', frequency: 7000 });
        [5320, 6710, 8130].forEach((f) => tone(at, f * (0.98 + Math.random() * 0.04), volume * 0.22, 0.16, target));
    };
    const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };

    let roll = null;
    const stopRoll = () => {
        if (!roll) return;
        clearInterval(roll.timer);
        roll.bus.gain.cancelScheduledValues(ctx.currentTime);
        roll.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
        roll = null;
    };
    // C-Dur-Pentatonik: klingt in jeder Reihenfolge harmonisch und löst sich im Tusch auf
    const scale = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
    const tinkle = (at, midi, volume, target = music) => {
        [[1, 1, 0.9], [2, 0.12, 0.5], [2.76, 0.07, 0.25]].forEach(([ratio, level, length]) =>
            tone(at, note(midi) * ratio, volume * level, length, target));
    };

    const startRoll = () => {
        wake();
        stopRoll();
        const now = ctx.currentTime;
        const bus = new GainNode(ctx, { gain: 0.7 });
        bus.gain.setValueAtTime(0.7, now);
        bus.gain.linearRampToValueAtTime(1, now + 4);
        bus.connect(music);
        // Glöckchen etwas vorplanen, damit sie auch bei Rucklern gleichmäßig klingeln
        let beat = 0, next = now, step = 3;
        const plan = () => {
            next = Math.max(next, ctx.currentTime);
            for (; next < ctx.currentTime + 0.2; next += 0.11, beat++) {
                step += Math.floor(Math.random() * 5) - 2;
                step = Math.max(0, Math.min(scale.length - 1, step));
                tinkle(next, scale[step], beat % 4 ? 0.15 : 0.24, bus);
                if (beat % 2 === 0) sleighBell(next, beat % 4 ? 0.05 : 0.09, bus);
            }
        };
        plan();
        roll = { bus, timer: setInterval(plan, 50) };
    };

    // Glitzern sofort beim Klick, Glockenschlag genau zur Landung der großen Kugel
    const fanfare = (landing) => {
        wake();
        const now = ctx.currentTime, hit = now + landing;
        [72, 76, 79, 84, 88].forEach((midi, i) => tinkle(now + (landing * i) / 5, midi, 0.1 + i * 0.012));
        // Große Glocke
        [[0.5, 0.7, 2.8], [1, 1, 2.4], [1.5, 0.25, 1.2], [2, 0.3, 1], [3, 0.06, 0.4]].forEach(([ratio, level, length]) =>
            tone(hit, note(72) * ratio, 0.2 * level, length, music));
    };

    // Letzte Kugel: Refrain von "Jingle Bells" (1857, gemeinfrei)
    let song = null;
    const stopFinale = () => {
        song?.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        song = null;
    };
    const finale = (delay) => {
        wake();
        stopFinale();
        const start = ctx.currentTime + delay;
        song = new GainNode(ctx);
        song.connect(music);
        [[76, 0], [76, 1], [76, 2], [76, 4], [76, 5], [76, 6], [76, 8], [79, 9], [72, 10], [74, 11.5], [76, 12]].forEach(([midi, beat]) => {
            bell(start + beat * 0.21, midi, 0.2, song);
            bell(start + beat * 0.21, midi - 12, 0.1, song);
        });
        for (let beat = 0; beat < 16; beat++) sleighBell(start + beat * 0.21, beat % 2 ? 0.05 : 0.09, song);
    };

    const check = (found) => {
        wake();
        const now = ctx.currentTime;
        if (found) [72, 76, 79].forEach((midi, i) => bell(now + i * 0.07, midi, 0.15));
        else [58, 53].forEach((midi, i) => tone(now + i * 0.13, note(midi), 0.18, 0.24, music, 'triangle'));
    };

    // Schon beim Drücken aufwecken, dann ist der Ton beim Loslassen bereit
    addEventListener('pointerdown', wake);
    addEventListener('keydown', wake);

    return { wake, startRoll, stopRoll, fanfare, finale, stopFinale, check };
})();
