(() => {
    const $ = (id) => document.getElementById(id);
    const startButton = $('start-button');
    const bigBall = $('pingo-number');
    const historiesList = $('histories');
    const board = $('board');
    const checkInput = $('number-check-input');
    const checkResult = $('number-check-result');
    const resetDialog = $('reset-dialog');
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const maxNumber = 90;
    const removedKey = 'partybingo.removedlist';
    const colors = ['#cf1b30', '#0c7a55', '#f5ac1d', '#2f9fc0'];
    const colorOf = (n) => colors[Math.floor((n - 1) / 10) % colors.length];
    const random = (min, max) => min + Math.random() * (max - min);

    /* ---------- Spielstand ---------- */
    const loadDrawn = () => {
        try {
            const list = JSON.parse(localStorage.getItem(removedKey)) || [];
            return [...new Set(list)].filter((n) => Number.isInteger(n) && n >= 1 && n <= maxNumber);
        } catch {
            return [];
        }
    };
    const saveDrawn = () => {
        // Privatmodus oder voller Speicher darf die laufende Show nicht stoppen
        try { localStorage.setItem(removedKey, JSON.stringify(drawn)); } catch {}
    };
    let drawn = loadDrawn();
    let rolling = false;

    /* ---------- Lostrommel: Kugeln in einer Einheitskugel, y zeigt nach unten ---------- */
    const ballRadius = 0.128;
    const wall = 0.95 - ballRadius;
    const step = 1 / 120;
    let balls = [];

    const fillDrum = () => {
        balls = [];
        for (let n = 1; n <= maxNumber; n++) {
            if (drawn.includes(n)) continue;
            const x = random(-0.45, 0.45), y = random(-0.65, 0.3), z = random(-0.45, 0.45);
            balls.push({ n, x, y, z, px: x, py: y, pz: z, angle: random(-0.6, 0.6) });
        }
    };

    const simulate = () => {
        const damping = rolling ? 0.997 : 0.985;
        for (const b of balls) {
            let ax = 0, ay = 5, az = 0;
            if (rolling) {
                // Luftstrahl in der Mitte plus Wirbel um die Hochachse
                ay -= 26 * Math.max(0, 1 - Math.hypot(b.x, b.z) / 0.7);
                ax = -b.z * 7 + random(-22, 22);
                az = b.x * 7 + random(-22, 22);
                ay += random(-22, 22);
            }
            const move = (now, before, a) =>
                Math.max(-0.035, Math.min(0.035, (now - before) * damping + a * step * step));
            const dx = move(b.x, b.px, ax), dy = move(b.y, b.py, ay), dz = move(b.z, b.pz, az);
            b.px = b.x; b.py = b.y; b.pz = b.z;
            b.x += dx; b.y += dy; b.z += dz;
            if (Math.abs(dx) > 0.0004) b.angle += dx / ballRadius;
        }
        for (let i = 0; i < balls.length; i++) {
            const a = balls[i];
            for (let j = i + 1; j < balls.length; j++) {
                const b = balls[j];
                const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
                const d2 = dx * dx + dy * dy + dz * dz;
                if (d2 >= 4 * ballRadius * ballRadius || d2 === 0) continue;
                const d = Math.sqrt(d2);
                const push = (2 * ballRadius - d) / d / 2;
                a.x -= dx * push; a.y -= dy * push; a.z -= dz * push;
                b.x += dx * push; b.y += dy * push; b.z += dz * push;
            }
        }
        for (const b of balls) {
            const d = Math.hypot(b.x, b.y, b.z);
            if (d > wall) { b.x *= wall / d; b.y *= wall / d; b.z *= wall / d; }
        }
    };

    // Kamera schaut leicht von oben auf den Kugelhaufen
    const tiltCos = Math.cos(0.3), tiltSin = Math.sin(0.3);
    const project = (b) => ({
        x: b.x,
        y: b.y * tiltCos + b.z * tiltSin,
        depth: b.z * tiltCos - b.y * tiltSin,
    });

    /* ---------- Zeichnen ---------- */
    const drumCanvas = $('drum-canvas'), drum = drumCanvas.getContext('2d');
    const snowCanvas = $('snowfall'), snow = snowCanvas.getContext('2d');
    const confettiCanvas = $('confetti'), confetti = confettiCanvas.getContext('2d');
    let size, dpr, sprites, shade, fog, scenery, glass;

    const layer = (px, paint) => {
        const c = document.createElement('canvas');
        c.width = c.height = Math.ceil(px);
        const g = c.getContext('2d');
        g.scale(c.width / 2, c.width / 2);
        g.translate(1, 1);
        paint(g);
        return c;
    };
    const disc = (g, x, y, r, fill) => {
        g.fillStyle = fill;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
    };
    const gradient = (g, stops) => {
        stops.forEach(([at, color]) => g.addColorStop(at, color));
        return g;
    };
    const pine = (x, y, h) => {
        const w = h * 0.24;
        return `M${x} ${y - h}Q${x + w * 0.2} ${y - h * 0.75} ${x + w * 0.6} ${y - h * 0.62}L${x + w * 0.3} ${y - h * 0.62}` +
            `Q${x + w * 0.5} ${y - h * 0.42} ${x + w * 0.85} ${y - h * 0.32}L${x + w * 0.45} ${y - h * 0.32}Q${x + w * 0.7} ${y - h * 0.1} ${x + w * 1.1} ${y}` +
            `L${x - w * 1.1} ${y}Q${x - w * 0.7} ${y - h * 0.1} ${x - w * 0.45} ${y - h * 0.32}L${x - w * 0.85} ${y - h * 0.32}` +
            `Q${x - w * 0.5} ${y - h * 0.42} ${x - w * 0.3} ${y - h * 0.62}L${x - w * 0.6} ${y - h * 0.62}Q${x - w * 0.2} ${y - h * 0.75} ${x} ${y - h}Z`;
    };

    const paintForest = () => {
        const rows = [
            { fill: '#dc3c42', y: 700, h: 120, gap: 34 },
            { fill: '#a81530', y: 760, h: 180, gap: 62 },
            { fill: '#6b0a20', y: 825, h: 250, gap: 118 },
        ];
        $('forest').innerHTML = rows.map(({ fill, y, h, gap }) => {
            let d = `M0 ${y - 12}Q400 ${y - 45} 800 ${y - 8}T1600 ${y - 18}V900H0Z`;
            let snowy = '', lights = '';
            for (let x = -20; x < 1640; x += gap * random(0.6, 1.4)) {
                const height = h * random(0.6, 1.15);
                d += pine(x, y, height);
                snowy += treeSnow(x, y, height);
                if (h > 200) lights += treeLights(x, y, height);
            }
            return `<path fill="${fill}" d="${d}"/><path fill="#fff4ec" opacity="${h / 270}" d="${snowy}"/>${lights}`;
        }).join('');
    };

    // Schnee auf der Spitze und auf den Astenden
    const treeSnow = (x, y, h) => {
        const w = h * 0.24, top = y - h;
        const tier = (reach, at) => [-1, 1].map((side) =>
            `M${x + side * w * reach} ${y - h * at}q${-side * w * 0.14} ${-h * 0.09} ${-side * w * 0.3} ${-h * 0.13}q${side * w * 0.02} ${h * 0.09} ${side * w * 0.3} ${h * 0.13}Z`).join('');
        return `M${x} ${top}Q${x + w * 0.12} ${top + h * 0.12} ${x + w * 0.32} ${top + h * 0.2}q${-w * 0.14} ${h * 0.05} ${-w * 0.22} 0q${-w * 0.1} ${h * 0.07} ${-w * 0.2} 0` +
            `q${-w * 0.1} ${h * 0.05} ${-w * 0.22} 0Q${x - w * 0.12} ${top + h * 0.12} ${x} ${top}Z` + tier(0.6, 0.62) + tier(0.85, 0.32);
    };
    const lightColors = ['#ffd463', '#ff6a5e', '#7fe0b0', '#8fdcf2'];
    const treeLights = (x, y, h) => [[-0.2, 0.68], [0.15, 0.6], [-0.35, 0.45], [0.1, 0.4], [0.42, 0.36], [-0.55, 0.16], [-0.1, 0.2], [0.35, 0.12], [0.7, 0.08]]
        .map(([dx, up], i) => `<circle class="light" style="animation-delay:${-i * 0.45}s" cx="${x + dx * h * 0.24}" cy="${y - up * h}" r="4" fill="${lightColors[i % 4]}"/>`).join('');

    /* ---------- Girlande, Lichterkette und Schneehauben ---------- */
    const needles = (x, y, length) => {
        let d = '';
        for (let i = 0; i < 7; i++) {
            const a = random(0, Math.PI * 2);
            d += `M${x} ${y}l${Math.cos(a) * length * random(0.6, 1)} ${Math.sin(a) * length * random(0.6, 1)}`;
        }
        return d;
    };
    const paintGarland = () => {
        const w = innerWidth, unit = Math.max(14, Math.min(innerHeight * 0.024, w * 0.03));
        const swags = Math.max(2, Math.round(w / (unit * 13))), span = w / swags;
        const back = [], front = [];
        let bulbs = '', index = 0;
        for (let x = 0; x <= w; x += unit * 0.24) {
            const t = (x % span) / span;
            const y = unit * 0.25 + unit * 4.4 * t * (1 - t);
            back.push(needles(x, y, unit * 0.85));
            front.push(needles(x, y, unit * 0.6));
        }
        for (let s = 0; s < swags; s++) {
            for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
                const x = (s + t) * span, y = unit * 0.75 + unit * 4.4 * t * (1 - t), color = lightColors[index % 4];
                bulbs += `<g class="light" style="animation-delay:${-(index++ % 4) * 0.5}s"><circle cx="${x}" cy="${y + unit * 0.4}" r="${unit * 0.95}" fill="${color}" opacity=".28"/>` +
                    `<path fill="${color}" d="M${x - unit * 0.2} ${y}Q${x - unit * 0.55} ${y + unit * 0.6} ${x} ${y + unit}Q${x + unit * 0.55} ${y + unit * 0.6} ${x + unit * 0.2} ${y}Z"/></g>` +
                    `<rect x="${x - unit * 0.2}" y="${y - unit * 0.28}" width="${unit * 0.4}" height="${unit * 0.32}" rx="2" fill="#d9921c"/>`;
            }
        }
        $('garland').innerHTML = `<g fill="none" stroke-linecap="round"><path stroke="#07382a" stroke-width="${unit * 0.13}" d="${back.join('')}"/>` +
            `<path stroke="#1c8a5c" stroke-width="${unit * 0.1}" d="${front.join('')}"/></g>${bulbs}`;
    };
    const paintWreath = () => {
        let back = '', front = '', berries = '';
        for (let x = 54; x <= 346; x += 4) {
            const y = 20 + 14 * (1 - ((x - 200) / 146) ** 2);
            back += needles(x, y, 15);
            front += needles(x, y, 11);
            if (x % 28 === 2) berries += `<circle cx="${x}" cy="${y - 3}" r="4.6" fill="#e0263c"/><circle cx="${x + 7}" cy="${y + 3}" r="4.6" fill="#b01226"/>`;
        }
        $('wreath').innerHTML = `<g fill="none" stroke-linecap="round"><path stroke="#07382a" stroke-width="2.4" d="${back}"/><path stroke="#1c8a5c" stroke-width="2" d="${front}"/></g>${berries}`;
    };
    // Schneehaube auf der Oberkante eines Elements, inset spart runde Ecken aus
    const paintSnowcap = (el, inset, thick) => {
        const left = inset, right = el.offsetWidth - inset;
        const cap = (drop) => {
            let d = `M${left} ${thick * 0.4}Q${left} ${-thick * 0.6} ${left + thick * 1.6} ${-thick * 0.6}H${right - thick * 1.6}Q${right} ${-thick * 0.6} ${right} ${thick * 0.4}`;
            let x = right, i = 0;
            while (x > left) {
                const width = Math.min(x - left, thick * [1.7, 2.6, 1.4, 3.2, 2][i % 5]);
                const depth = drop * [1.5, 0.5, 1.1, 0.3, 1.9, 0.6, 0.9][i++ % 7];
                d += `C${x - width * 0.1} ${thick * 0.4 + depth} ${x - width * 0.9} ${thick * 0.4 + depth} ${x - width} ${thick * 0.4}`;
                x -= width;
            }
            return d + 'Z';
        };
        el.querySelector('.snowcap').innerHTML = `<path fill="#e3b3b2" d="${cap(thick * 1.25)}"/><path fill="#fff" d="${cap(thick)}"/>`;
    };

    const paintScenery = (g) => {
        disc(g, 0, 0, 0.97, gradient(g.createLinearGradient(0, -1, 0, 1), [[0, '#062c3d'], [0.55, '#1d7487'], [0.8, '#8fd0d2']]));
        g.beginPath(); g.arc(0, 0, 0.97, 0, Math.PI * 2); g.clip();
        disc(g, 0.42, -0.52, 0.2, '#ffffff14');
        disc(g, 0.42, -0.52, 0.13, '#fff3d0');
        for (let i = 0; i < 40; i++) disc(g, random(-0.9, 0.9), random(-0.95, -0.2), random(0.003, 0.008), '#ffffffb0');
        const trees = (fill, y, h, gap) => {
            g.fillStyle = fill;
            for (let x = -1; x < 1; x += gap) g.fill(new Path2D(pine(x + random(0, gap / 2), y, h * random(0.7, 1.2))));
        };
        trees('#2b8290', 0.12, 0.32, 0.11);
        g.fillStyle = '#b9e2e2'; g.beginPath(); g.ellipse(-0.3, 0.55, 1.2, 0.5, 0, 0, 7); g.fill();
        trees('#0b4a50', 0.2, 0.42, 0.33);
        // Häuschen mit Licht im Fenster
        [[-0.36, 0.2, 0.24, '#a81530'], [0.1, 0.23, 0.3, '#7c0a22'], [0.52, 0.2, 0.2, '#a81530']].forEach(([x, y, w, wallColor]) => {
            g.fillStyle = wallColor; g.fillRect(x - w / 2, y - w * 0.55, w, w * 0.6);
            g.fillStyle = '#fff'; g.beginPath();
            g.moveTo(x - w * 0.66, y - w * 0.5); g.lineTo(x, y - w * 1.12); g.lineTo(x + w * 0.66, y - w * 0.5); g.fill();
            g.fillStyle = '#ffd463';
            g.fillRect(x - w * 0.32, y - w * 0.36, w * 0.2, w * 0.22); g.fillRect(x + w * 0.12, y - w * 0.36, w * 0.2, w * 0.22);
        });
        g.fillStyle = '#eefafa'; g.beginPath(); g.ellipse(0.1, 0.85, 1.4, 0.65, 0, 0, 7); g.fill();
    };

    const paintGlass = (g) => {
        disc(g, 0, 0, 0.985, gradient(g.createRadialGradient(-0.12, -0.14, 0.55, 0, 0, 0.985),
            [[0, '#ffffff00'], [0.72, '#d8f6ff1c'], [0.93, '#d8f6ff66'], [1, '#ffffffd0']]));
        g.lineCap = 'round';
        const shine = (r, from, to, width, color) => {
            g.strokeStyle = color; g.lineWidth = width;
            g.beginPath(); g.arc(0, 0, r, from, to); g.stroke();
        };
        shine(0.84, 3.55, 4.35, 0.075, '#ffffffa6');
        shine(0.84, 4.55, 4.62, 0.075, '#ffffffa6');
        shine(0.88, 0.35, 1.05, 0.03, '#ffffff59');
    };

    // Die Kugel füllt nur diesen Teil des Bildes, der Rest ist Platz für die Aufhängung
    const ballPart = 0.82;
    const paintBall = (n) => (g) => {
        g.scale(ballPart, ballPart);
        g.strokeStyle = '#d9921c';
        g.lineWidth = 0.06;
        g.beginPath(); g.arc(0, -1.12, 0.09, 0, 7); g.stroke();
        g.fillStyle = gradient(g.createLinearGradient(-0.24, 0, 0.24, 0), [[0, '#c27a12'], [0.35, '#ffe9a6'], [1, '#a86410']]);
        g.fillRect(-0.24, -1.1, 0.48, 0.24);
        disc(g, 0, 0, 1, colorOf(n));
        disc(g, 0, 0, 0.7, '#fffaf4');
        g.fillStyle = '#3b0713';
        g.textAlign = 'center';
        // Browser runden Schriftgrößen unter 1px, deshalb groß setzen und verkleinern
        g.scale(0.01, 0.01);
        g.font = '800 68px Unbounded, "Arial Black", sans-serif';
        g.fillText(n, 0, 24, 116);
        if (/[69]/.test(n)) g.fillRect(-22, 36, 44, 7);
    };

    const resize = () => {
        dpr = Math.min(devicePixelRatio || 1, 2);
        size = Math.round(drumCanvas.clientWidth * dpr);
        drumCanvas.width = drumCanvas.height = size;
        for (const c of [snowCanvas, confettiCanvas]) {
            c.width = innerWidth * dpr;
            c.height = innerHeight * dpr;
        }
        const px = size * ballRadius * 1.15;
        sprites = Array.from({ length: maxNumber + 1 }, (_, n) => n && layer(px / ballPart, paintBall(n)));
        shade = layer(px, (g) => {
            disc(g, 0, 0, 1, gradient(g.createRadialGradient(-0.3, -0.4, 0.1, 0, 0, 1), [[0, '#ffffff30'], [0.45, '#00000000'], [1, '#00000080']]));
            disc(g, -0.4, -0.5, 0.3, gradient(g.createRadialGradient(-0.4, -0.5, 0, -0.4, -0.5, 0.3), [[0, '#ffffffe6'], [1, '#ffffff00']]));
        });
        fog = layer(px, (g) => disc(g, 0, 0, 1, '#0b4a5a'));
        scenery = layer(size, paintScenery);
        glass = layer(size, paintGlass);
        paintGarland();
        paintSnowcap($('card'), 0, parseFloat(getComputedStyle($('card')).fontSize) * 0.85);
        paintSnowcap(startButton, startButton.offsetHeight * 0.36, startButton.offsetHeight * 0.13);
        drawDrum();
    };

    const flakes = Array.from({ length: 90 }, () => ({ x: random(-1, 1), y: random(-1, 1), r: random(0.004, 0.011), v: random(0.05, 0.16) }));
    const drawDrum = (dt = 0) => {
        const half = size / 2;
        drum.clearRect(0, 0, size, size);
        drum.drawImage(scenery, 0, 0);
        const order = balls.map((b) => ({ b, ...project(b) })).sort((a, b) => a.depth - b.depth);
        for (const { b, x, y, depth } of order) {
            const r = ballRadius * half * (1 + depth * 0.12);
            drum.save();
            drum.translate(half + x * half, half + y * half);
            drum.rotate(b.angle);
            const full = r / ballPart;
            drum.drawImage(sprites[b.n], -full, -full, full * 2, full * 2);
            drum.rotate(-b.angle);
            drum.drawImage(shade, -r, -r, r * 2, r * 2);
            drum.globalAlpha = Math.max(0, 0.16 - depth * 0.34);
            drum.drawImage(fog, -r, -r, r * 2, r * 2);
            drum.restore();
        }
        drum.fillStyle = '#ffffffd9';
        drum.beginPath();
        for (const f of flakes) {
            if (rolling) {
                f.x += (-f.y * 3 + random(-1, 1)) * dt;
                f.y += (f.x * 3 + random(-1, 1)) * dt;
            } else {
                f.y += f.v * dt;
            }
            if (Math.hypot(f.x, f.y) > 0.95) {
                f.x = random(-0.8, 0.8);
                f.y = rolling ? random(-0.6, 0.6) : -Math.sqrt(0.9 - f.x * f.x);
            }
            const r = f.r * half;
            drum.moveTo(half + f.x * half + r, half + f.y * half);
            drum.arc(half + f.x * half, half + f.y * half, r, 0, Math.PI * 2);
        }
        drum.fill();
        drum.drawImage(glass, 0, 0);
    };

    /* ---------- Schneefall und Konfetti ---------- */
    const drops = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), z: random(0.3, 1), phase: random(0, 6) }));
    let wind = 0;
    const drawSnow = (dt, time) => {
        const { width: w, height: h } = snowCanvas;
        wind += ((rolling ? 0.55 : 0.02) - wind) * dt * 2;
        snow.clearRect(0, 0, w, h);
        snow.fillStyle = '#fffd';
        snow.beginPath();
        for (const d of drops) {
            d.y += d.z * 0.09 * dt * (1 + wind * 2);
            d.x += (Math.sin(time / 1500 + d.phase) * 0.012 + wind * d.z) * dt;
            if (d.y > 1.02) { d.y = -0.02; d.x = Math.random(); }
            if (d.x > 1.02) d.x = -0.02;
            const r = d.z * 3.4 * dpr;
            snow.moveTo(d.x * w + r, d.y * h);
            snow.arc(d.x * w, d.y * h, r, 0, Math.PI * 2);
        }
        snow.fill();
    };

    let pieces = [], rings = [];
    const starShape = new Path2D('M0-1Q.12-.12 1 0Q.12.12 0 1Q-.12.12-1 0Q-.12-.12 0-1Z');
    // Sternenschweif hinter der fliegenden Kugel
    const trail = () => {
        const box = bigBall.getBoundingClientRect();
        for (let i = 0; i < 4; i++) {
            const angle = random(0, Math.PI * 2), speed = random(10, 90);
            pieces.push({
                x: box.left + box.width * (0.5 + Math.cos(angle) * 0.42), y: box.top + box.height * (0.5 + Math.sin(angle) * 0.42),
                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                size: random(5, 15), spin: random(-3, 3), angle: random(0, 6), life: random(0.35, 0.9), fall: 0.12,
                color: ['#ffe08a', '#ffffff', '#ffc53d'][i % 3], star: true,
            });
        }
    };
    const burst = () => {
        const box = drumCanvas.getBoundingClientRect();
        const power = box.width * 2.6;
        rings = [0, 0.12].map((wait) => ({
            x: box.left + box.width / 2, y: box.top + box.height / 2, from: box.width * 0.33, to: box.width * 1.15, age: -wait,
        }));
        for (let i = 0; i < 230; i++) {
            const angle = random(0, Math.PI * 2), speed = random(0.25, 1) * power;
            pieces.push({
                x: box.left + box.width * (0.5 + Math.cos(angle) * 0.34), y: box.top + box.height * (0.5 + Math.sin(angle) * 0.34),
                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - power * 0.3,
                size: random(0.012, 0.026) * box.width, spin: random(-9, 9), angle, life: random(1.6, 2.8), fall: 0.9, star: i % 5 === 0,
                color: ['#ffc53d', '#ffffff', '#ff5a5f', '#1c9a6c'][i % 4], round: i % 3 === 0,
            });
        }
    };
    // Konfettikanonen aus beiden unteren Ecken
    const cannons = () => {
        for (let i = 0; i < 110; i++) {
            const side = i % 2 ? 1 : -1, power = innerHeight * random(1.4, 3.4);
            const angle = random(0.9, 1.45);
            pieces.push({
                x: side < 0 ? 0 : innerWidth, y: innerHeight,
                vx: -side * Math.cos(angle) * power, vy: -Math.sin(angle) * power,
                size: random(9, 22), spin: random(-9, 9), angle, life: random(1.8, 3.2), fall: 0.9, star: i % 5 === 0,
                color: ['#ffc53d', '#ffffff', '#ff5a5f', '#1c9a6c'][i % 4], round: i % 3 === 0,
            });
        }
    };
    const drawConfetti = (dt) => {
        if (reveal && document.body.classList.contains('revealing')) trail();
        if (!pieces.length && !rings.length) return;
        confetti.setTransform(dpr, 0, 0, dpr, 0, 0);
        confetti.clearRect(0, 0, innerWidth, innerHeight);
        rings = rings.filter((ring) => (ring.age += dt) < 0.7);
        for (const { x, y, from, to, age } of rings) {
            if (age < 0) continue;
            const progress = 1 - (1 - age / 0.7) ** 3;
            confetti.globalAlpha = 1 - progress;
            confetti.strokeStyle = '#fff3cf';
            confetti.lineWidth = from * 0.13 * (1 - progress);
            confetti.beginPath();
            confetti.arc(x, y, from + (to - from) * progress, 0, Math.PI * 2);
            confetti.stroke();
        }
        confetti.globalAlpha = 1;
        pieces = pieces.filter((p) => (p.life -= dt) > 0);
        for (const p of pieces) {
            const drag = Math.exp(-2.2 * dt);
            p.vx *= drag; p.vy = p.vy * drag + innerHeight * p.fall * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.angle += p.spin * dt;
            confetti.save();
            confetti.globalAlpha = Math.min(1, p.life * 2);
            confetti.translate(p.x, p.y);
            confetti.rotate(p.angle);
            if (p.star) {
                confetti.scale(p.size * 0.8, p.size * 0.8);
                confetti.fillStyle = p.color;
                confetti.fill(starShape);
            } else if (p.round) disc(confetti, 0, 0, p.size / 2, p.color);
            else {
                confetti.scale(1, Math.cos(p.angle * 1.7));
                confetti.fillStyle = p.color;
                confetti.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.5);
            }
            confetti.restore();
        }
    };

    let lastTime = 0, backlog = 0;
    const frame = (time) => {
        const dt = Math.min(0.05, (time - lastTime) / 1000);
        lastTime = time;
        for (backlog += dt; backlog >= step; backlog -= step) simulate();
        drawDrum(dt);
        drawSnow(dt, time);
        drawConfetti(dt);
        requestAnimationFrame(frame);
    };
    const settle = () => { for (let i = 0; i < 500; i++) simulate(); };

    /* ---------- Oberfläche ---------- */
    const makeBall = (n) => {
        const el = document.createElement('div');
        el.className = 'ball';
        el.style.setProperty('--c', colorOf(n));
        el.append(document.createElement('span'));
        el.firstChild.textContent = n;
        return el;
    };
    const cellOf = (n) => board.children[n - 1];
    const clearHighlight = () => board.querySelector('.highlighted')?.classList.remove('highlighted');

    const markDrawn = (n) => {
        const cell = cellOf(n);
        cell.replaceChildren(makeBall(n));
        cell.setAttribute('aria-label', `${n}, gezogen`);
        const item = document.createElement('li');
        item.append(makeBall(n));
        historiesList.prepend(item);
        historiesList.scrollLeft = 0;
    };
    const showBigBall = (n) => {
        bigBall.style.setProperty('--c', colorOf(n));
        bigBall.firstChild.textContent = n;
        bigBall.hidden = false;
        document.body.classList.add('drawn');
    };
    const hideBigBall = () => {
        bigBall.hidden = true;
        document.body.classList.remove('drawn');
    };
    const updateControls = () => {
        const left = maxNumber - drawn.length;
        document.body.classList.toggle('rolling', rolling);
        startButton.disabled = left === 0;
        startButton.firstElementChild.textContent = rolling ? 'Stopp!' : !left ? 'Alle gezogen!' : drawn.length ? 'Nächste Zahl' : 'Los geht’s!';
        $('remaining').textContent = left === 1 ? 'Noch 1 Kugel' : `Noch ${left} Kugeln`;
    };
    const renderGame = () => {
        board.replaceChildren(...Array.from({ length: maxNumber }, (_, i) => {
            const cell = document.createElement('li');
            cell.textContent = i + 1;
            return cell;
        }));
        historiesList.replaceChildren();
        drawn.forEach(markDrawn);
        if (drawn.length) showBigBall(drawn.at(-1)); else hideBigBall();
        fillDrum();
        if (reduceMotion) settle();
        updateControls();
    };

    /* ---------- Spielablauf ---------- */
    // Sekunden vom Klick bis zur Landung der großen Kugel, Bild und Ton richten sich danach
    const landing = reduceMotion ? 0 : 0.45;

    // Laufende Enthüllung. finishReveal() bringt sie jederzeit sofort in den Endzustand.
    let reveal = null;
    const finishReveal = () => {
        if (!reveal) return;
        const { timers, animations, flyer, place } = reveal;
        reveal = null;
        timers.forEach(clearTimeout);
        animations.forEach((a) => a.cancel());
        flyer?.remove();
        document.body.classList.remove('revealing');
        place();
    };

    const playReveal = (ball) => {
        const half = drumCanvas.clientWidth / 2;
        const { x, y } = project(ball);
        const small = (ballRadius * 2 * half) / bigBall.offsetWidth;
        const duration = landing * 1000;
        const current = reveal;
        const animate = (el, keyframes, options) => current.animations.push(el.animate(keyframes, options));
        const after = (ms, action) => current.timers.push(setTimeout(action, ms));

        document.body.classList.remove('drawn');
        document.body.classList.add('revealing');

        // Aus dem Haufen aufsteigen, kurz schweben, dann auf die Zuschauer zu
        animate(bigBall, [
            { translate: `${x * half}px ${y * half}px`, scale: small, easing: 'cubic-bezier(.3, 0, .2, 1)' },
            { translate: `${x * half * 0.3}px ${-half * 0.62}px`, scale: small * 1.5, offset: 0.48, easing: 'cubic-bezier(.6, 0, .9, .6)' },
            { translate: '0 0', scale: 1.14, offset: 0.97 },
            { translate: '0 0', scale: 1.14 },
        ], { duration });
        // Das Zahlenfeld wandert über die Kugel, als würde sie sich um die Hochachse drehen
        animate(bigBall.firstChild, Array.from({ length: 61 }, (_, i) => {
            const angle = -Math.PI * 4 * (1 - i / 60) ** 1.6;
            const facing = Math.cos(angle);
            return {
                transform: `translateX(${Math.sin(angle) * 73}%) scaleX(${Math.max(0, facing)})`,
                opacity: facing > 0 ? 1 : 0,
            };
        }), { duration });

        after(duration, () => {
            document.body.classList.remove('revealing');
            document.body.classList.add('drawn');
            burst();
            // Der Aufprall lässt die Kugeln im Glas hochspringen
            for (const b of balls) { b.py = b.y + random(0.012, 0.03); b.px = b.x + random(-0.012, 0.012); }
            animate(bigBall, [{ scale: 1.14 }, { scale: 0.95 }, { scale: 1.03 }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
            animate($('globe'), [{ scale: 1 }, { scale: 1.035 }, { scale: 0.99 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
            // Auspendeln wie am Christbaum
            animate($('pingo-live'), [0, 8, -6, 4, -2.4, 1.2, 0].map((deg) => ({ rotate: `${deg}deg`, easing: 'ease-in-out' })), { duration: 1300 });
        });
        after(duration + 200, () => {
            const from = bigBall.getBoundingClientRect(), to = cellOf(ball.n).getBoundingClientRect();
            const flyer = current.flyer = makeBall(ball.n);
            flyer.classList.add('flyer');
            flyer.style.setProperty('--s', `${to.width * 0.9}px`);
            document.body.append(flyer);
            const dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2;
            flyer.style.left = `${to.left + to.width * 0.05}px`;
            flyer.style.top = `${to.top + to.height * 0.05}px`;
            animate(flyer, [
                { transform: `translate(${dx}px, ${dy}px) scale(3.4)`, opacity: 0 },
                { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - innerHeight * 0.16}px) scale(2.6)`, opacity: 1, offset: 0.4 },
                { transform: 'none', opacity: 1 },
            ], { duration: 350, easing: 'ease-in', fill: 'forwards' });
        });
        after(duration + 550, () => {
            current.flyer.remove();
            current.place();
            current.place = () => {};
        });
        after(duration + 1350, finishReveal);
    };

    const startGame = () => {
        closeBingo();
        finishReveal();
        rolling = true;
        clearHighlight();
        hideBigBall();
        sounds.startRoll();
        updateControls();
    };

    const stopGame = () => {
        rolling = false;
        sounds.stopRoll();
        sounds.fanfare(landing);

        const [ball] = balls.splice(Math.floor(Math.random() * balls.length), 1);
        drawn.push(ball.n);
        saveDrawn();
        // Tafel und Verlauf verraten die Zahl erst nach der Landung
        const place = () => {
            markDrawn(ball.n);
            board.querySelector('.fresh')?.classList.remove('fresh');
            cellOf(ball.n).classList.add('fresh');
        };
        showBigBall(ball.n);
        updateControls();
        if (!balls.length) sounds.finale(landing + 1.1);

        if (reduceMotion) { place(); settle(); drawDrum(); return; }
        reveal = { timers: [], animations: [], flyer: null, place };
        playReveal(ball);
    };

    /* ---------- Bingo! ---------- */
    const bingo = $('bingo');
    let bingoTimers = [];
    const closeBingo = () => {
        if (bingo.hidden) return;
        bingoTimers.forEach(clearTimeout);
        bingo.hidden = true;
        document.body.classList.remove('celebrating');
        sounds.stopFinale();
    };
    const celebrate = () => {
        closeBingo();
        finishReveal();
        // Wird gerade gemischt, hält die Trommel an, ohne eine Zahl zu ziehen
        rolling = false;
        sounds.stopRoll();
        updateControls();
        bingo.querySelector('.letters').replaceChildren(...[...'BINGO'].map((letter, i) => {
            const string = document.createElement('div');
            string.style.setProperty('--i', i);
            const ball = makeBall(letter);
            ball.style.setProperty('--c', colors[i % colors.length]);
            string.append(ball);
            return string;
        }));
        bingo.hidden = false;
        document.body.classList.add('celebrating');
        sounds.finale(0);
        bingoTimers = [setTimeout(closeBingo, 7000)];
        if (!reduceMotion) [250, 900, 1700, 2600, 3500].forEach((ms) => bingoTimers.push(setTimeout(cannons, ms)));
    };
    $('bingo-button').addEventListener('click', celebrate);
    bingo.addEventListener('click', closeBingo);
    addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBingo(); });

    startButton.addEventListener('click', () => (rolling ? stopGame() : startGame()));

    $('reset-button').addEventListener('click', () => {
        resetDialog.returnValue = '';
        resetDialog.showModal();
    });
    resetDialog.addEventListener('close', () => {
        if (resetDialog.returnValue !== 'reset') return;
        finishReveal();
        rolling = false;
        sounds.stopRoll();
        drawn = [];
        saveDrawn();
        checkResult.textContent = '';
        renderGame();
        if (reduceMotion) drawDrum();
        startButton.focus();
    });

    $('number-check-form').addEventListener('submit', (e) => {
        e.preventDefault();
        finishReveal();
        const n = Number(checkInput.value);
        clearHighlight();
        if (!Number.isInteger(n) || n < 1 || n > maxNumber) {
            checkResult.className = 'no';
            checkResult.textContent = `Bitte eine Zahl von 1 bis ${maxNumber} eingeben.`;
            return;
        }
        const wasDrawn = drawn.includes(n);
        sounds.check(wasDrawn);
        checkResult.className = wasDrawn ? 'yes' : 'no';
        checkResult.textContent = wasDrawn ? `Ja, die ${n} wurde gezogen!` : `Nein, die ${n} fehlt noch.`;
        if (wasDrawn) cellOf(n).classList.add('highlighted');
        checkInput.value = '';
    });
    board.addEventListener('click', (e) => e.target.closest('.highlighted')?.classList.remove('highlighted'));

    /* ---------- Los ---------- */
    paintForest();
    paintWreath();
    renderGame();
    resize();
    addEventListener('resize', resize);
    document.fonts.load('800 20px Unbounded').then(resize, () => {});
    startButton.focus({ preventScroll: true });
    if (!reduceMotion) requestAnimationFrame((t) => { lastTime = t; frame(t); });
})();
