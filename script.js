// ================= 1. PROJECTS: edit this list to change the Projects section =================
// "picture" is the name of a drawing function in part 4
const projects = [
  { name: "SignalAlpha", repo: "SignalAlpha", picture: "signal", tools: "Python, NumPy, Streamlit",
    text: "Breaks stock returns into frequencies with a Fourier transform to look for hidden cycles, then compares them before and after geopolitical events." },
  { name: "Cloud Optimus", repo: "Cloud-Optimus", picture: "servers", tools: "C++, Python",
    text: "Five algorithms compete to balance 15 virtual machines across 4 servers, from a fast greedy rule to an exact search. A hybrid method is still experimental." },
  { name: "TradeQuest", repo: "TradeQuest", picture: "candles", tools: "Java, Swing",
    text: "A paper-trading desk for 50 Indian stocks, with a portfolio, a trade log and a leaderboard of simulated traders. Virtual money only." },
  { name: "Polyglot Capital Intelligence", repo: "Polyglot-Capital-Intelligence", picture: "network", tools: "MySQL, Node.js, React",
    text: "A 23-table database for private capital that connects investors, commitments, deals, valuations and exits, with a dashboard on top." },
  { name: "FinSight", repo: "FinSight-Financial-Statement-Intelligence-Performance-Analytics-Platform", picture: "statement", tools: "Python, FastAPI, SQLite, Next.js",
    text: "Turns company statements into growth, profitability and leverage ratios, and keeps the source of every number. Early stage: no company data is loaded yet." },
  { name: "FinAdviso", repo: "FinAdviso", picture: "chat", tools: "Java, Android, Firebase",
    text: "An Android app that connects people with financial advisors and adds an AI assistant for learning about money. Payments are simulated." }
];

document.getElementById("cards").innerHTML = projects.map(p => {
  const link = "https://github.com/ryanconquers/" + p.repo;
  return `<article class="card">
    <canvas data-picture="${p.picture}" aria-hidden="true"></canvas>
    <h3><a href="${link}">${p.name}</a></h3>
    <p>${p.text}</p><p class="tools">${p.tools}</p>
  </article>`;
}).join("");

// ---------- Shared helpers ----------
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CORAL = "#ff6a3d", GOLD = "#ffd166", TEXT = "#fbeee6", SOFT = "#c3adc0", DIM = "#5b3a66";

// Makes a canvas sharp on every screen and returns its pen and size
function prepare(canvas) {
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
    canvas.width = Math.round(w * sharp);
    canvas.height = Math.round(h * sharp);
  }
  const pen = canvas.getContext("2d");
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, w, h);
  return { pen, w, h };
}

// Runs draw(seconds) on every frame, but only while the canvas is on screen
function animate(canvas, draw) {
  let frame = 0, visible = false;
  const loop = now => { draw(now / 1000); if (visible && !calm) frame = requestAnimationFrame(loop); };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frame);
    if (visible) frame = requestAnimationFrame(loop);
  }).observe(canvas);
  new ResizeObserver(() => { if (calm || !visible) draw(4); }).observe(canvas);
}

// ================= 2. THE 3D VOLATILITY SURFACE =================
const RAMP = [[38, 16, 74], [92, 20, 110], [150, 38, 104], [206, 66, 74], [245, 118, 44], [252, 178, 62], [255, 232, 160]];
function heat(t) {
  t = Math.max(0, Math.min(0.999, t)) * (RAMP.length - 1);
  const i = Math.floor(t), f = t - i;
  return RAMP[i].map((c, n) => c + (RAMP[i + 1][n] - c) * f);
}

const surface = document.getElementById("surface");
let turn = 0, dragFrom = null, shockTime = -99, clock = 0;

// Volatility for a log-strike k and an expiry T in years. The smile is the SVI formula.
function volatility(k, T, seconds) {
  const shift = 0.12 * Math.sin(seconds * 0.5);
  const x = k - shift;
  const smile = -0.45 * x + Math.sqrt(x * x + 0.05);
  const since = seconds - shockTime;
  const jump = since > 0 ? 1.5 * Math.exp(-since * 0.9) * Math.sin(Math.min(1, since * 5) * Math.PI / 2) : 0;
  const ripple = jump * 0.16 * Math.sin(k * 7 - since * 9);
  return 0.13 + (0.3 * smile * (1 + jump) + ripple + 0.1 * jump) / Math.pow(0.3 + T, 0.75)
    + 0.015 * Math.sin(k * 4 + seconds) * Math.cos(T * 3 - seconds * 0.7);
}

function drawSurface(seconds) {
  clock = seconds;
  const { pen, w, h } = prepare(surface);
  const wide = w > 860;
  const across = wide ? 58 : 38, back = wide ? 40 : 28;
  const angle = -0.62 + 0.16 * Math.sin(seconds * 0.17) + turn;
  const cos = Math.cos(angle), sin = Math.sin(angle), tilt = 0.5;
  const scale = wide ? Math.min(w * 0.36, h * 0.66) : w * 0.5;
  const centreX = wide ? w * 0.6 : w * 0.5, centreY = wide ? h * 0.47 : h * 0.4;

  // Turn every grid point into a position on the screen
  const points = [];
  for (let j = 0; j <= back; j++) for (let i = 0; i <= across; i++) {
    const u = i / across * 2 - 1, v = j / back * 2 - 1;
    const vol = volatility(u * 0.9, (v + 1) + 0.04, seconds);
    const x = u * 1.25 * cos - v * sin, z = u * 1.25 * sin + v * cos;
    const y = vol * 1.15 - 0.42;
    const depth = 3.6 / (3.6 + z * Math.cos(tilt) - y * Math.sin(tilt));
    points.push({ x: centreX + x * scale * depth, y: centreY - (y * Math.cos(tilt) + z * Math.sin(tilt)) * scale * depth, z, vol });
  }

  // Paint the far tiles first so the near ones cover them
  const tiles = [];
  for (let j = 0; j < back; j++) for (let i = 0; i < across; i++) {
    const n = j * (across + 1) + i;
    tiles.push([points[n], points[n + 1], points[n + across + 2], points[n + across + 1]]);
  }
  tiles.sort((a, b) => (b[0].z + b[2].z) - (a[0].z + a[2].z));
  pen.lineWidth = 0.8;
  for (const [a, b, c, d] of tiles) {
    const level = ((a.vol + c.vol) / 2 - 0.16) / 0.62;
    const slope = (a.vol - b.vol) * 5 + (a.vol - d.vol) * 3;      // light falls from the left
    const light = Math.max(0.45, Math.min(1.25, 0.8 + slope));
    const [r, g, bl] = heat(level);
    pen.fillStyle = `rgb(${r * light | 0},${g * light | 0},${bl * light | 0})`;
    pen.strokeStyle = `rgba(${Math.min(255, r + 70) | 0},${Math.min(255, g + 60) | 0},${Math.min(255, bl + 50) | 0},.55)`;
    pen.beginPath();
    pen.moveTo(a.x, a.y); pen.lineTo(b.x, b.y); pen.lineTo(c.x, c.y); pen.lineTo(d.x, d.y);
    pen.closePath();
    pen.fill(); pen.stroke();
  }
}

surface.addEventListener("pointerdown", e => { dragFrom = { x: e.clientX, turn }; surface.setPointerCapture(e.pointerId); });
surface.addEventListener("pointermove", e => {
  if (!dragFrom) return;
  turn = dragFrom.turn + (e.clientX - dragFrom.x) * 0.006;
  if (calm) drawSurface(clock);
});
for (const end of ["pointerup", "pointercancel"]) surface.addEventListener(end, () => { dragFrom = null; });
document.getElementById("shock").addEventListener("click", () => {
  shockTime = clock;
  if (calm) drawSurface(clock + 0.3);
});
animate(surface, drawSurface);

// ================= 3. THE OPTION LAB =================
const PATHS = 2000, STEPS = 60, SHOWN = 320, START = 100, RATE = 0.05;
const byId = id => document.getElementById(id);
const pathsCanvas = byId("paths");
let randoms, prices, result;

// Random numbers from a bell curve (the Box–Muller method)
function newRandoms() {
  randoms = new Float32Array(PATHS * STEPS);
  for (let i = 0; i < randoms.length; i++)
    randoms[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

// Area under the bell curve to the left of x (a standard approximation)
function normal(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const tail = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) *
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
}

function simulate() {
  const strike = +byId("strike").value, vol = byId("vol").value / 100, months = +byId("time").value;
  const T = months / 12, dt = T / STEPS;
  const drift = (RATE - vol * vol / 2) * dt, shake = vol * Math.sqrt(dt);
  prices = new Float32Array(PATHS * (STEPS + 1));
  let sum = 0, squares = 0, above = 0;
  for (let p = 0; p < PATHS; p++) {
    let price = START;
    prices[p * (STEPS + 1)] = price;
    for (let s = 0; s < STEPS; s++) {
      price *= Math.exp(drift + shake * randoms[p * STEPS + s]);
      prices[p * (STEPS + 1) + s + 1] = price;
    }
    const payoff = Math.exp(-RATE * T) * Math.max(0, price - strike);
    sum += payoff; squares += payoff * payoff;
    if (price > strike) above++;
  }
  const mean = sum / PATHS;
  const error = Math.sqrt((squares / PATHS - mean * mean) / PATHS);
  const d1 = (Math.log(START / strike) + (RATE + vol * vol / 2) * T) / (vol * Math.sqrt(T));
  const formula = START * normal(d1) - strike * Math.exp(-RATE * T) * normal(d1 - vol * Math.sqrt(T));
  result = { strike, spread: Math.max(18, 100 * vol * Math.sqrt(T) * 2.6) };

  byId("strikeOut").textContent = strike;
  byId("volOut").textContent = byId("vol").value + "%";
  byId("timeOut").textContent = months + (months === 1 ? " month" : " months");
  byId("mc").textContent = mean.toFixed(2);
  byId("err").textContent = (1.96 * error).toFixed(2);
  byId("bs").textContent = formula.toFixed(2);
  byId("itm").textContent = Math.round(above / PATHS * 100) + "%";
}

// "progress" goes from 0 to 1 as the paths grow
function drawPaths(progress) {
  const { pen, w, h } = prepare(pathsCanvas);
  const right = w * (w < 600 ? 0.74 : 0.8);
  const low = Math.max(0, Math.min(START - result.spread * 0.8, result.strike - 8));
  const high = Math.max(START + result.spread * 1.25, result.strike + 12);
  const toY = price => h - 8 - (price - low) / (high - low) * (h - 16);
  const last = progress * STEPS;
  pen.save();
  pen.beginPath(); pen.rect(0, 0, right, h); pen.clip();
  pen.lineWidth = 1;
  for (const winners of [false, true]) {
    pen.strokeStyle = winners ? "rgba(255,122,61,.42)" : "rgba(195,140,215,.2)";
    pen.beginPath();
    for (let p = 0; p < SHOWN; p++) {
      const row = p * (STEPS + 1);
      if ((prices[row + STEPS] > result.strike) !== winners) continue;
      pen.moveTo(0, toY(START));
      for (let s = 1; s <= last; s++) pen.lineTo(s / STEPS * right, toY(prices[row + s]));
    }
    pen.stroke();
  }
  pen.restore();

  // Where all 2,000 paths finish, as sideways bars
  if (progress === 1) {
    const bars = 44, counts = new Array(bars).fill(0);
    for (let p = 0; p < PATHS; p++) {
      const n = Math.floor((prices[p * (STEPS + 1) + STEPS] - low) / (high - low) * bars);
      if (n >= 0 && n < bars) counts[n]++;
    }
    const most = Math.max(...counts), step = (high - low) / bars;
    counts.forEach((count, n) => {
      pen.fillStyle = low + (n + 0.5) * step > result.strike ? CORAL : DIM;
      pen.fillRect(right + 6, toY(low + (n + 1) * step) + 1, count / most * (w - right - 6), Math.max(1, (h - 16) / bars - 2));
    });
  }
  const y = toY(result.strike);
  pen.setLineDash([7, 6]);
  pen.strokeStyle = GOLD; pen.lineWidth = 2;
  pen.beginPath(); pen.moveTo(0, y); pen.lineTo(w, y); pen.stroke();
  pen.setLineDash([]);
  pen.font = "700 15px Archivo, sans-serif";
  const label = "Strike " + result.strike;
  pen.fillStyle = "#1f0f2e";
  pen.fillRect(0, y - 27, pen.measureText(label).width + 12, 22);
  pen.fillStyle = GOLD;
  pen.fillText(label, 4, y - 11);
}

let pathFrame = 0;
function play() {
  cancelAnimationFrame(pathFrame);
  if (calm) return drawPaths(1);
  const begin = performance.now();
  (function step(now) {
    const progress = Math.max(0, Math.min(1, (now - begin) / 1800));
    drawPaths(progress);
    if (progress < 1) pathFrame = requestAnimationFrame(step);
  })(begin);
}
const redraw = () => { cancelAnimationFrame(pathFrame); drawPaths(1); };
for (const id of ["strike", "vol", "time"]) byId(id).addEventListener("input", () => { simulate(); redraw(); });
byId("rerun").addEventListener("click", () => { newRandoms(); simulate(); play(); });
newRandoms();
simulate();
new ResizeObserver(redraw).observe(pathsCanvas);
let seen = false;
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting && !seen) { seen = true; play(); }
}, { threshold: 0.4 }).observe(pathsCanvas);

// ================= 4. THE PROJECT PICTURES =================
// A repeatable "random" number between 0 and 1, so pictures look the same every visit
const chance = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

const pictures = {
  // A noisy wave on top, and the cycles hidden inside it below
  signal(pen, w, h, t) {
    const wave = x => Math.sin(x * 9 + t) * 0.5 + Math.sin(x * 23 + t * 1.7) * 0.28 + Math.sin(x * 61 + t * 3) * 0.16;
    for (const [colour, thick, full] of [[DIM, 1.5, true], [CORAL, 4, false]]) {
      pen.strokeStyle = colour; pen.lineWidth = thick;
      pen.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const u = x / w;
        const value = full ? wave(u) + (chance(Math.floor(x / 3 + t * 20)) - 0.5) * 0.7 : Math.sin(u * 9 + t) * 0.5;
        pen.lineTo(x, h * 0.32 - value * h * 0.24);
      }
      pen.stroke();
    }
    const bars = 48, gap = w / bars;
    for (let i = 0; i < bars; i++) {
      const peak = Math.exp(-((i - 5) ** 2) / 2) + 0.6 * Math.exp(-((i - 14) ** 2) / 2) + 0.36 * Math.exp(-((i - 34) ** 2) / 2);
      const height = (0.05 + 0.05 * chance(i + Math.floor(t * 6)) + peak * (0.9 + 0.1 * Math.sin(t * 2 + i))) * h * 0.34;
      pen.fillStyle = peak > 0.2 ? GOLD : DIM;
      pen.fillRect(i * gap + 1.5, h - height, gap - 3, height);
    }
  },

  // Load on each of the 4 servers, copied from results.json in the Cloud-Optimus repository
  servers(pen, w, h, t) {
    const runs = [["Graham List Scheduling", [185, 183, 183, 189]], ["Gale-Shapley Matching", [124, 182, 274, 160]], ["Karmarkar-Karp", [185, 183, 183, 189]], ["Genetic Algorithm", [184, 186, 184, 186]], ["Branch & Bound", [185, 185, 185, 185]]];
    const phase = t / 2.6, now = Math.floor(phase) % runs.length, next = (now + 1) % runs.length;
    const mix = Math.min(1, Math.max(0, (phase % 1 - 0.7) / 0.3)), ease = mix * mix * (3 - 2 * mix);
    const shown = mix > 0.5 ? next : now;
    const loads = runs[now][1].map((load, i) => load + (runs[next][1][i] - load) * ease);
    const heaviest = Math.max(...loads), pad = w * 0.06, wide = (w - pad * 2) / 4;
    loads.forEach((load, i) => {
      const x = pad + i * wide + wide * 0.08, height = load / 274 * h * 0.68, y = h - height;
      pen.fillStyle = load === heaviest ? CORAL : "#8a4a86";
      pen.fillRect(x, y, wide * 0.84, height);
      pen.fillStyle = "#1f0f2e";
      for (let line = h - 14; line > y + 4; line -= 14) pen.fillRect(x, line, wide * 0.84, 2);
      pen.fillStyle = TEXT; pen.font = "700 16px Archivo, sans-serif"; pen.textAlign = "center";
      pen.fillText(Math.round(load), x + wide * 0.42, y - 8);
    });
    pen.textAlign = "left";
    pen.fillText(runs[shown][0], pad + wide * 0.08, 34);
  },

  // Candles that keep scrolling past
  candles(pen, w, h, t) {
    const size = Math.max(14, w / 30), shift = t * 0.9, first = Math.floor(shift);
    const level = n => Math.sin(n * 0.21) * 0.2 + Math.sin(n * 0.53 + 1) * 0.11 + (chance(n) - 0.5) * 0.13;
    for (let i = -1; i <= w / size + 1; i++) {
      const n = first + i, x = (i - (shift - first)) * size;
      const open = h * (0.5 - level(n)), close = h * (0.5 - level(n + 1)), up = close < open;
      pen.fillStyle = up ? GOLD : CORAL;
      const top = Math.min(open, close), body = Math.max(3, Math.abs(open - close));
      pen.fillRect(x + size * 0.18, top, size * 0.64, body);
      const reach = h * 0.03 + chance(n + 50) * h * 0.06;
      pen.fillRect(x + size * 0.46, top - reach, Math.max(1.5, size * 0.08), body + reach * 2);
    }
  },

  // 23 linked tables, with signals travelling between them
  network(pen, w, h, t) {
    const nodes = Array.from({ length: 23 }, (_, i) => {
      const ring = i === 0 ? 0 : i < 8 ? 0.42 : 0.86, spin = i * (i < 8 ? 0.898 : 0.419) + t * (i < 8 ? 0.1 : -0.05);
      return { x: w / 2 + Math.cos(spin) * ring * w * 0.46, y: h / 2 + Math.sin(spin) * ring * h * 0.46, r: i === 0 ? 17 : i < 8 ? 10 : 6 };
    });
    for (let i = 1; i < 23; i++) {
      const a = nodes[i], b = nodes[i < 8 ? 0 : 1 + (i * 3) % 7], go = (t * 0.4 + chance(i)) % 1;
      pen.strokeStyle = DIM; pen.lineWidth = 1.5;
      pen.beginPath(); pen.moveTo(a.x, a.y); pen.lineTo(b.x, b.y); pen.stroke();
      pen.fillStyle = GOLD;
      pen.beginPath(); pen.arc(a.x + (b.x - a.x) * go, a.y + (b.y - a.y) * go, 3, 0, 7); pen.fill();
    }
    nodes.forEach((node, i) => {
      pen.fillStyle = i === 0 ? TEXT : i < 8 ? CORAL : "#a85a94";
      pen.beginPath(); pen.arc(node.x, node.y, node.r, 0, 7); pen.fill();
    });
  },

  // A profit waterfall: revenue, minus costs, down to what is left
  statement(pen, w, h, t) {
    const steps = [["Revenue", 0, 1], ["Costs", 0.58, 1], ["Overheads", 0.36, 0.58], ["Tax", 0.27, 0.36], ["Profit", 0, 0.27]];
    const wide = w * 0.88 / steps.length, base = h * 0.84, tall = h * 0.68, time = calm ? 3 : t % 7;
    pen.font = `600 ${w < 420 ? 12 : 14}px Archivo, sans-serif`; pen.textAlign = "center";
    steps.forEach(([name, from, to], i) => {
      const grow = Math.max(0, Math.min(1, time * 1.6 - i * 0.7)), ease = 1 - (1 - grow) ** 3;
      const x = w * 0.06 + i * wide, falls = i > 0 && i < 4;
      const top = base - to * tall, height = (to - from) * tall * ease;
      pen.fillStyle = i === 4 ? GOLD : falls ? "#8a4a86" : CORAL;
      pen.fillRect(x + wide * 0.1, falls ? top : base - height, wide * 0.8, height);
      pen.fillStyle = SOFT;
      pen.fillText(name, x + wide / 2, h * 0.93);
    });
  },

  // A phone with a conversation going on
  chat(pen, w, h, t) {
    const phone = Math.min(w * 0.62, 280), left = (w - phone) / 2, top = h * 0.1;
    const box = (x, y, width, height, r, colour) => { pen.fillStyle = colour; pen.beginPath(); pen.roundRect(x, y, width, height, r); pen.fill(); };
    box(left, top, phone, h, 30, "#8a4a86");
    box(left + 7, top + 7, phone - 14, h, 24, "#12081c");
    box(w / 2 - 28, top + 16, 56, 9, 5, "#8a4a86");
    const inside = left + 22, room = phone - 44, row = h * 0.17, time = calm ? 6 : t % 8;
    [[0.68, false], [0.8, true], [0.5, false], [0.74, true]].forEach(([share, mine], i) => {
      const pop = Math.max(0, Math.min(1, (time - i * 1.1) * 4));
      if (!pop) return;
      const width = room * share, x = mine ? inside + room - width : inside, y = top + 44 + i * row + (1 - pop) * 14;
      pen.globalAlpha = pop;
      box(x, y, width, row * 0.76, 14, mine ? CORAL : "#3a2150");
      box(x + 14, y + row * 0.22, width - 28, 5, 3, mine ? "#12081c" : SOFT);
      box(x + 14, y + row * 0.44, (width - 28) * 0.6, 5, 3, mine ? "#12081c" : SOFT);
      pen.globalAlpha = 1;
    });
  }
};

document.querySelectorAll("[data-picture]").forEach(canvas => animate(canvas, seconds => {
  const { pen, w, h } = prepare(canvas);
  pictures[canvas.dataset.picture](pen, w, h, seconds);
}));
