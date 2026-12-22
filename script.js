// ================= 1. SHARED HELPERS =================
const HOT = "#ff9142", PALE = "#fde3a0", ROSE = "#b5376e", DUSK = "#5a2a6b", TEXT = "#f3f0e8", SOFT = "#aaa69e", BLACK = "#0b0b0e";
const RAMP = [[30, 14, 62], [84, 22, 106], [140, 36, 104], [196, 60, 78], [240, 105, 40], [252, 172, 60], [253, 232, 165]];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const byId = id => document.getElementById(id);
const valueOf = id => Number(byId(id).value);
const write = (id, text) => { byId(id).textContent = text; };

// Turns a number from 0 to 1 into a colour from dark purple to pale yellow
function heat(t) {
  t = Math.max(0, Math.min(0.999, t)) * (RAMP.length - 1);
  const i = Math.floor(t), f = t - i;
  return RAMP[i].map((c, n) => c + (RAMP[i + 1][n] - c) * f);
}

// Clears a canvas, makes it sharp on every screen, and returns a pen and its size
function prepare(canvas) {
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const pen = canvas.getContext("2d");
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.font = "14px 'IBM Plex Sans', sans-serif";
  return { pen, w, h };
}

// A random number from a bell curve (the Box–Muller method)
const bell = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

function dashed(pen, x1, y1, x2, y2, colour) {
  pen.save();
  pen.setLineDash([6, 6]); pen.strokeStyle = colour; pen.lineWidth = 1.5;
  pen.beginPath(); pen.moveTo(x1, y1); pen.lineTo(x2, y2); pen.stroke();
  pen.restore();
}

// Runs a drawing from 0 to 1 over some milliseconds, once, when it scrolls into view
function reveal(canvas, duration, draw) {
  let frame = 0, started = false;
  const finish = () => { cancelAnimationFrame(frame); draw(1); };
  const play = () => {
    cancelAnimationFrame(frame);
    if (calm) return draw(1);
    const begin = performance.now();
    (function step(now) {
      const progress = Math.max(0, Math.min(1, (now - begin) / duration));
      draw(progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    })(begin);
  };
  new ResizeObserver(finish).observe(canvas);
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !started) { started = true; play(); }
  }, { threshold: 0.35 }).observe(canvas);
  return { play, finish };
}

// ================= 2. VOLATILITY SURFACE =================
const surface = byId("surface");
let turn = 0, drag = null, now2 = 0;
const shown = { rho: 0, sig: 0.5, wing: 0.03 };   // eases towards the sliders

// SVI gives total variance w at log-strike k. Volatility is the square root of w / T.
// The wings use b * sqrt(T), so the smile flattens for longer expiries.
function volatility(k, T) {
  const a = 0.022 * T, m = 0.02;
  const w = a + shown.wing * 0.55 * Math.sqrt(T) * (shown.rho * (k - m) + Math.sqrt((k - m) ** 2 + shown.sig ** 2));
  return Math.sqrt(w / T);
}

function drawSurface(seconds) {
  now2 = seconds;
  for (const id of ["rho", "sig", "wing"]) shown[id] += (valueOf(id) - shown[id]) * (calm ? 1 : 0.07);
  const { pen, w, h } = prepare(surface);
  const wide = innerWidth > 900;
  const across = wide ? 54 : 36, back = wide ? 36 : 26;
  const angle = -0.66 + 0.1 * Math.sin(seconds * 0.2) + turn;
  const cos = Math.cos(angle), sin = Math.sin(angle), tilt = 0.47;
  const scale = wide ? Math.min(w * 0.245, h * 0.47) : Math.min(w * 0.37, h * 0.5);
  const cx = wide ? w * 0.71 : w * 0.5, cy = wide ? h * 0.4 : h * 0.44;

  const place = (u, v, vol) => {
    const x = u * 1.2 * cos - v * sin, z = u * 1.2 * sin + v * cos, y = vol * 1.75 - 0.75;
    const depth = 4 / (4 + z * Math.cos(tilt) - y * Math.sin(tilt));
    return { x: cx + x * scale * depth, y: cy - (y * Math.cos(tilt) + z * Math.sin(tilt)) * scale * depth, z, vol };
  };
  const points = [];
  for (let j = 0; j <= back; j++) for (let i = 0; i <= across; i++) {
    const u = i / across * 2 - 1, v = j / back * 2 - 1;
    points.push(place(u, v, volatility(u * 0.6, 0.08 + (v + 1) * 0.96)));
  }
  const tiles = [];
  for (let j = 0; j < back; j++) for (let i = 0; i < across; i++) {
    const n = j * (across + 1) + i;
    tiles.push([points[n], points[n + 1], points[n + across + 2], points[n + across + 1]]);
  }
  tiles.sort((p, q) => (q[0].z + q[2].z) - (p[0].z + p[2].z));   // far tiles first
  pen.lineWidth = 0.7;
  for (const [a, b, c, d] of tiles) {
    const [r, g, bl] = heat(((a.vol + c.vol) / 2 - 0.14) / 0.4);
    pen.fillStyle = `rgb(${r | 0},${g | 0},${bl | 0})`;
    pen.strokeStyle = `rgba(${Math.min(255, r + 60) | 0},${Math.min(255, g + 55) | 0},${Math.min(255, bl + 50) | 0},.6)`;
    pen.beginPath();
    pen.moveTo(a.x, a.y); pen.lineTo(b.x, b.y); pen.lineTo(c.x, c.y); pen.lineTo(d.x, d.y);
    pen.closePath(); pen.fill(); pen.stroke();
  }

  // Axis names, placed just outside the edges of the sheet nearest the viewer
  pen.fillStyle = SOFT; pen.textAlign = "center";
  const nearV = cos > 0 ? -1.12 : 1.12, nearU = sin > 0 ? -1.08 : 1.08;
  const strikeAt = place(0, nearV, 0.16), expiryAt = place(nearU, 0, 0.16);
  pen.fillText("strike", strikeAt.x, strikeAt.y + 16);
  pen.fillText("expiry", Math.min(w - 26, expiryAt.x), expiryAt.y + 16);
}

for (const id of ["rho", "sig", "wing"]) {
  const show = () => { write(id + "Out", valueOf(id).toFixed(2).replace("-", "−")); if (calm) drawSurface(now2); };
  byId(id).addEventListener("input", show);
  write(id + "Out", valueOf(id).toFixed(2).replace("-", "−"));
}
surface.addEventListener("pointerdown", e => { drag = { x: e.clientX, turn }; surface.setPointerCapture(e.pointerId); });
surface.addEventListener("pointermove", e => {
  if (!drag) return;
  turn = drag.turn + (e.clientX - drag.x) * 0.006;
  if (calm) drawSurface(now2);
});
for (const end of ["pointerup", "pointercancel"]) surface.addEventListener(end, () => { drag = null; });

let surfaceFrame = 0, surfaceVisible = false;
const surfaceLoop = time => { drawSurface(time / 1000); if (surfaceVisible && !calm) surfaceFrame = requestAnimationFrame(surfaceLoop); };
new IntersectionObserver(([entry]) => {
  surfaceVisible = entry.isIntersecting;
  cancelAnimationFrame(surfaceFrame);
  if (surfaceVisible) surfaceFrame = requestAnimationFrame(surfaceLoop);
}).observe(surface);
new ResizeObserver(() => { if (calm) drawSurface(now2); }).observe(surface);

// ================= 3. OPTION PRICER =================
const PATHS = 4000, STEPS = 50, SHOWN = 300, START = 100, RATE = 0.05;
let randoms, prices, payoffs, option;

function newPaths() {
  randoms = new Float32Array(PATHS * STEPS);
  for (let i = 0; i < randoms.length; i++) randoms[i] = bell();
}

// Area under the bell curve to the left of x (Abramowitz and Stegun 26.2.17)
function normal(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const tail = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) *
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
}

function blackScholes(S, K, r, vol, T) {
  const d1 = (Math.log(S / K) + (r + vol * vol / 2) * T) / (vol * Math.sqrt(T));
  return S * normal(d1) - K * Math.exp(-r * T) * normal(d1 - vol * Math.sqrt(T));
}

function price() {
  const K = valueOf("strike"), vol = valueOf("vol") / 100, months = valueOf("time"), T = months / 12, dt = T / STEPS;
  const drift = (RATE - vol * vol / 2) * dt, shake = vol * Math.sqrt(dt), discount = Math.exp(-RATE * T);
  prices = new Float32Array(PATHS * (STEPS + 1));
  payoffs = new Float64Array(PATHS);
  let sum = 0, squares = 0;
  for (let p = 0; p < PATHS; p++) {
    let S = prices[p * (STEPS + 1)] = START;
    for (let s = 0; s < STEPS; s++) prices[p * (STEPS + 1) + s + 1] = S *= Math.exp(drift + shake * randoms[p * STEPS + s]);
    const payoff = payoffs[p] = discount * Math.max(0, S - K);
    sum += payoff; squares += payoff * payoff;
  }
  const mean = sum / PATHS, spread = Math.sqrt(squares / PATHS - mean * mean);
  option = { K, exact: blackScholes(START, K, RATE, vol, T), spread, reach: Math.max(18, 260 * vol * Math.sqrt(T)) };
  write("strikeOut", K);
  write("volOut", valueOf("vol") + "%");
  write("timeOut", months + (months === 1 ? " month" : " months"));
  write("mc", mean.toFixed(2));
  write("bs", option.exact.toFixed(2));
  write("err", "± " + (1.96 * spread / Math.sqrt(PATHS)).toFixed(2));
}

function drawPaths(progress) {
  const { pen, w, h } = prepare(byId("paths"));
  const right = w * 0.8, { K, reach } = option;
  const low = Math.max(0, Math.min(START - reach * 0.75, K - 8)), high = Math.max(START + reach * 1.15, K + 10);
  const toY = value => h - (value - low) / (high - low) * h;
  pen.save();
  pen.beginPath(); pen.rect(0, 0, right, h); pen.clip();
  pen.lineWidth = 1;
  for (const winners of [false, true]) {
    pen.strokeStyle = winners ? "rgba(255,145,66,.42)" : "rgba(190,90,160,.26)";
    pen.beginPath();
    for (let p = 0; p < SHOWN; p++) {
      const row = p * (STEPS + 1);
      if ((prices[row + STEPS] > K) !== winners) continue;
      pen.moveTo(0, toY(START));
      for (let s = 1; s <= progress * STEPS; s++) pen.lineTo(s / STEPS * right, toY(prices[row + s]));
    }
    pen.stroke();
  }
  pen.restore();
  if (progress === 1) {
    const bars = 48, counts = new Array(bars).fill(0), step = (high - low) / bars;
    for (let p = 0; p < PATHS; p++) {
      const n = Math.floor((prices[p * (STEPS + 1) + STEPS] - low) / step);
      if (n >= 0 && n < bars) counts[n]++;
    }
    const most = Math.max(...counts);
    counts.forEach((count, n) => {
      pen.fillStyle = low + (n + 0.5) * step > K ? HOT : DUSK;
      pen.fillRect(right + 8, toY(low + (n + 1) * step) + 1, count / most * (w - right - 8), Math.max(1, h / bars - 2));
    });
  }
  dashed(pen, 0, toY(K), w, toY(K), PALE);
  const label = "K = " + K, wide = pen.measureText(label).width;
  pen.fillStyle = BLACK; pen.fillRect(0, toY(K) - 26, wide + 10, 21);
  pen.fillStyle = PALE; pen.fillText(label, 3, toY(K) - 10);
}

function drawConvergence(progress) {
  const { pen, w, h } = prepare(byId("converge"));
  const first = 10, left = 44, base = h - 22, { exact, spread } = option;
  const toX = n => left + Math.log(n / first) / Math.log(PATHS / first) * (w - left);
  const reach = Math.max(0.02, 1.96 * spread / Math.sqrt(30));
  const toY = value => base / 2 - Math.max(-1, Math.min(1, (value - exact) / reach)) * base / 2;
  pen.fillStyle = "rgba(181,55,110,.28)";
  pen.beginPath();
  for (let x = 0; x <= 60; x++) { const n = first * (PATHS / first) ** (x / 60); pen.lineTo(toX(n), toY(exact + 1.96 * spread / Math.sqrt(n))); }
  for (let x = 60; x >= 0; x--) { const n = first * (PATHS / first) ** (x / 60); pen.lineTo(toX(n), toY(exact - 1.96 * spread / Math.sqrt(n))); }
  pen.fill();
  dashed(pen, left, toY(exact), w, toY(exact), PALE);
  pen.strokeStyle = HOT; pen.lineWidth = 2;
  pen.beginPath();
  let sum = 0;
  const last = first * (PATHS / first) ** progress;
  for (let n = 1; n <= last; n++) {
    sum += payoffs[n - 1];
    if (n >= first) pen.lineTo(toX(n), toY(sum / n));
  }
  pen.stroke();
  pen.fillStyle = SOFT; pen.textAlign = "right";
  pen.fillText(exact.toFixed(2), left - 8, toY(exact) + 5);
  pen.textAlign = "center";
  for (const n of w < 480 ? [10, 100] : [10, 100, 1000]) pen.fillText(n.toLocaleString("en"), Math.max(left + 8, toX(n)), h - 3);
  pen.textAlign = "right"; pen.fillText("4,000 paths", w, h - 3);
}

newPaths(); price();
const pathShow = reveal(byId("paths"), 1500, drawPaths);
const convergeShow = reveal(byId("converge"), 2200, drawConvergence);
for (const id of ["strike", "vol", "time"]) byId(id).addEventListener("input", () => { price(); pathShow.finish(); convergeShow.finish(); });
byId("rerun").addEventListener("click", () => { newPaths(); price(); pathShow.play(); convergeShow.play(); });

// ================= 4. CYCLE TEST =================
const DAYS = 256, WAVES = DAYS / 2 - 1;
let noise = [], cycle;
const newNoise = () => { noise = Array.from({ length: DAYS }, bell); };

// Strength of each cycle, scaled so that pure noise averages 1
function periodogram(returns) {
  const n = returns.length, mean = returns.reduce((s, r) => s + r, 0) / n;
  const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / n;
  return Array.from({ length: n / 2 - 1 }, (_, i) => {
    let re = 0, im = 0;
    returns.forEach((r, t) => { const a = 2 * Math.PI * (i + 1) * t / n; re += (r - mean) * Math.cos(a); im += (r - mean) * Math.sin(a); });
    return (re * re + im * im) / (n * variance);
  });
}

// Noise powers follow an exponential curve, so the tallest of m stays under this line 95% of the time
const LINE = -Math.log(1 - 0.95 ** (1 / WAVES));

function testCycle() {
  const strength = valueOf("hidden"), length = valueOf("period");
  const returns = noise.map((r, t) => r + strength * Math.sin(2 * Math.PI * t / length));
  const power = periodogram(returns), top = power.indexOf(Math.max(...power));
  cycle = { returns, power, top, strength, length, real: power[top] > LINE };
  write("hiddenOut", strength ? strength.toFixed(2) : "none");
  write("periodOut", length + " days");
  write("found", (DAYS / (top + 1)).toFixed(1) + " days");
  write("verdict", cycle.real ? "Beats the noise" : "Just noise");
}

function drawCycle(progress) {
  const { pen, w, h } = prepare(byId("spectrum"));
  const upper = h * 0.36, base = h - 24, floor = upper + 44;
  const { returns, power, top, strength, length, real } = cycle;
  const reach = Math.max(...returns.map(Math.abs));
  const shownDays = Math.floor(progress * DAYS), step = w / DAYS;
  pen.fillStyle = "#77406f";
  for (let t = 0; t < shownDays; t++) {
    const height = returns[t] / reach * upper / 2;
    pen.fillRect(t * step, upper / 2 - Math.max(0, height), Math.max(1, step - 1), Math.max(1, Math.abs(height)));
  }
  if (strength) {
    pen.strokeStyle = PALE; pen.lineWidth = 2; pen.beginPath();
    for (let t = 0; t < shownDays; t += 0.5) pen.lineTo(t * step, upper / 2 - strength * Math.sin(2 * Math.PI * t / length) / reach * upper / 2);
    pen.stroke();
  }
  const highest = Math.max(LINE * 1.35, power[top] * 1.1), wide = w / WAVES;
  power.forEach((p, i) => {
    const height = p / highest * (base - floor) * progress;
    pen.fillStyle = i === top ? (real ? HOT : TEXT) : "#77406f";
    pen.fillRect(i * wide, base - height, Math.max(1, wide - 1.5), height);
  });
  const y = base - LINE / highest * (base - floor);
  dashed(pen, 0, y, w, y, PALE);
  pen.fillStyle = PALE; pen.textAlign = "right";
  pen.fillText("tallest peak expected from noise", w, y - 9);
  pen.fillStyle = SOFT; pen.textAlign = "center";
  for (const days of [32, 8, 4, 3]) pen.fillText(days + " days", Math.max(26, (DAYS / days - 0.5) * wide), h - 4);
  pen.textAlign = "left";
}

newNoise(); testCycle();
const cycleShow = reveal(byId("spectrum"), 1100, drawCycle);
byId("hidden").addEventListener("input", () => { testCycle(); cycleShow.finish(); });
byId("period").addEventListener("input", () => {
  if (!valueOf("hidden")) byId("hidden").value = 0.6;    // moving the length only matters with a cycle switched on
  testCycle(); cycleShow.finish();
});
byId("noise").addEventListener("click", () => { newNoise(); testCycle(); cycleShow.play(); });

// ================= 5. SCHEDULING RACE =================
const MACHINES = 4;
let race;
const finishTime = plan => Math.max(...plan.map(jobs => jobs.reduce((s, j) => s + j, 0)));

// Give each job to whichever machine is free first
function greedy(jobs) {
  const plan = Array.from({ length: MACHINES }, () => []), load = new Array(MACHINES).fill(0);
  for (const job of jobs) { const m = load.indexOf(Math.min(...load)); plan[m].push(job); load[m] += job; }
  return plan;
}

// Karmarkar–Karp: keep merging the two most lopsided part-plans, heavy side against light side
function karmarkarKarp(jobs) {
  const total = part => part.reduce((s, j) => s + j, 0);
  const heavyFirst = plan => plan.sort((a, b) => total(b) - total(a));
  const gap = plan => total(plan[0]) - total(plan[MACHINES - 1]);
  let plans = jobs.map(job => [[job], ...Array.from({ length: MACHINES - 1 }, () => [])]);
  while (plans.length > 1) {
    plans.sort((a, b) => gap(b) - gap(a));
    const [a, b, ...rest] = plans;
    plans = [heavyFirst(a.map((part, i) => part.concat(b[MACHINES - 1 - i]))), ...rest];
  }
  return plans[0];
}

// Branch and bound: try every sensible assignment, dropping any that cannot beat the best so far
function exact(jobs, start) {
  const sorted = [...jobs].sort((a, b) => b - a), sum = sorted.reduce((s, j) => s + j, 0);
  const floor = Math.max(sorted[0], Math.ceil(sum / MACHINES));
  let best = finishTime(start), plan = start, branches = 0;
  const load = new Array(MACHINES).fill(0), place = [];
  (function search(i) {
    if (best === floor || branches > 3e6) return;
    branches++;
    if (i === sorted.length) {
      best = Math.max(...load);
      plan = load.map((_, m) => sorted.filter((_, j) => place[j] === m));
      return;
    }
    const tried = new Set();
    for (let m = 0; m < MACHINES; m++) {
      if (tried.has(load[m]) || load[m] + sorted[i] >= best) continue;   // same as one we tried, or no better
      tried.add(load[m]);
      load[m] += sorted[i]; place[i] = m;
      search(i + 1);
      load[m] -= sorted[i];
    }
  })(0);
  return { plan, branches, proven: branches <= 3e6 };
}

function deal() {
  const jobs = Array.from({ length: valueOf("jobs") }, () => 5 + Math.floor(Math.random() * 91));
  const longest = greedy([...jobs].sort((a, b) => b - a)), kk = karmarkarKarp(jobs);
  const perfect = exact(jobs, finishTime(kk) < finishTime(longest) ? kk : longest);
  race = { best: finishTime(perfect.plan), rows: [
    ["Any order", greedy(jobs)], ["Longest job first", longest], ["Karmarkar–Karp", kk], ["Branch and bound", perfect.plan]] };
  write("jobsOut", jobs.length);
  write("best", perfect.proven ? race.best : race.best + " or less");
  write("branches", perfect.branches.toLocaleString("en"));
}

function drawRace(progress) {
  const { pen, w, h } = prepare(byId("machines"));
  const furthest = Math.max(...race.rows.map(([, plan]) => finishTime(plan))), room = h / 4;
  const toX = time => time / furthest * (w - 4);
  race.rows.forEach(([name, plan], r) => {
    const finish = finishTime(plan), over = (finish / race.best - 1) * 100, y = r * room;
    pen.fillStyle = TEXT; pen.font = "500 16px 'IBM Plex Sans', sans-serif"; pen.textAlign = "left";
    pen.fillText(name, 0, y + 17);
    pen.textAlign = "right"; pen.fillStyle = over ? SOFT : HOT;
    pen.fillText(over ? `${finish}, ${over.toFixed(1)}% over` : `${finish}, optimal`, w, y + 17);
    const lane = (room - 48) / MACHINES;
    plan.forEach((jobs, m) => {
      let start = 0;
      for (const job of jobs) {
        const [red, green, blue] = heat(0.16 + job / 95 * 0.74);
        const x = toX(start), end = Math.min(toX(start + job), progress * w);
        pen.fillStyle = `rgb(${red | 0},${green | 0},${blue | 0})`;
        if (end > x) pen.fillRect(x, y + 27 + m * lane, Math.max(1, end - x - 2), lane - 3);
        start += job;
      }
    });
    dashed(pen, toX(race.best), y + 24, toX(race.best), y + room - 20, TEXT);
  });
}

deal();
const raceShow = reveal(byId("machines"), 1100, drawRace);
byId("jobs").addEventListener("input", () => { deal(); raceShow.finish(); });
byId("deal").addEventListener("click", () => { deal(); raceShow.play(); });

// Redraw once the web fonts arrive, so chart labels use them
document.fonts.ready.then(() => { for (const show of [pathShow, convergeShow, cycleShow, raceShow]) show.finish(); });
