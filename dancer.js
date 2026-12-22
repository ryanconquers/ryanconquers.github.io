// The dancer and the beats on the home page. All sounds are made by the browser, so there are no music files.
const stage = document.getElementById("stage");
const buttons = [...document.querySelectorAll("[data-style]")];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// THE BEATS
// Each row has 16 steps, which make one bar. x = hit, . = silence. Change them to make your own beat!
const BEATS = {
  rap: {
    bpm: 88, swing: 0.16,
    kick:  "x......x..x.....",
    snare: "....x.......x..x",
    hat:   "x.x.x.x.x.x.x.xx",
    bass:  [33, 0, 0, 0, 0, 0, 0, 33, 0, 0, 36, 0, 0, 0, 31, 0],
    keys:  [[57, 60, 64, 67], 0, 0, 0, 0, 0, 0, 0, [53, 57, 60, 64], 0, 0, 0, 0, 0, 0, 0]
  },
  breakdance: {
    bpm: 112, swing: 0.06,
    kick:  "x.x.......xx....",
    snare: "....x..x.x..x..x",
    hat:   "x.x.x.x.x.x.x.x.",
    bell:  "x..x..x.....x.x.",
    bass:  [38, 0, 38, 0, 0, 0, 41, 0, 0, 0, 36, 38, 0, 0, 0, 0]
  },
  metal: {
    bpm: 150, swing: 0,
    kick:  "xxx.xxx.xxx.xxxx",
    snare: "....x.......x...",
    hat:   "x...x...x...x...",
    riff:  [40, 40, 40, 0, 40, 40, 43, 0, 40, 40, 40, 0, 46, 0, 45, 43]
  }
};

let style = "breakdance", audio = null, out, noise, drive, playing = false, step = 0, nextTime = 0, startTime = 0, timer;
const pitch = note => 440 * 2 ** ((note - 69) / 12);

function openAudio() {
  audio = new AudioContext();
  const squash = audio.createDynamicsCompressor();
  out = audio.createGain();
  out.gain.value = 0.55;
  out.connect(squash).connect(audio.destination);
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  noise.getChannelData(0).forEach((_, i, data) => data[i] = Math.random() * 2 - 1);
  // The guitar goes through heavy distortion, then a filter that acts like a speaker
  drive = audio.createWaveShaper();
  drive.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 512 - 1) * 9));
  const speaker = audio.createBiquadFilter(), level = audio.createGain();
  speaker.frequency.value = 2600;
  level.gain.value = 0.11;
  drive.connect(speaker).connect(level).connect(out);
}
// A volume that starts at `loud` and fades to nothing
function fade(time, loud, length, to = out) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(loud, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + length);
  gain.connect(to);
  return gain;
}
function tone(time, type, from, to, loud, length, dest) {
  const wave = audio.createOscillator();
  wave.type = type;
  wave.frequency.setValueAtTime(from, time);
  wave.frequency.exponentialRampToValueAtTime(to, time + Math.min(length, 0.12));
  wave.connect(fade(time, loud, length, dest));
  wave.start(time);
  wave.stop(time + length);
}
function hiss(time, filter, frequency, loud, length) {
  const source = audio.createBufferSource(), shape = audio.createBiquadFilter();
  source.buffer = noise;
  shape.type = filter;
  shape.frequency.value = frequency;
  source.connect(shape).connect(fade(time, loud, length));
  source.start(time, Math.random() * 0.5, length);
}
function playStep(n, time) {
  const beat = BEATS[style], hit = row => beat[row]?.[n] === "x";
  if (hit("kick")) tone(time, "sine", 150, 46, 1, 0.3);
  if (hit("snare")) { hiss(time, "bandpass", 1900, 0.9, 0.18); tone(time, "triangle", 220, 140, 0.5, 0.12); }
  if (hit("hat")) hiss(time, "highpass", 8000, 0.22, style === "metal" ? 0.3 : 0.05);
  if (hit("bell")) { tone(time, "square", 562, 560, 0.07, 0.16); tone(time, "square", 845, 843, 0.07, 0.16); }
  if (beat.bass?.[n]) tone(time, "triangle", pitch(beat.bass[n]), pitch(beat.bass[n]), 0.7, 0.45);
  if (beat.keys?.[n]) beat.keys[n].forEach(note => tone(time, "triangle", pitch(note), pitch(note), 0.09, 1.3));
  if (beat.riff?.[n]) [0, 7, 12].forEach(up => tone(time, "sawtooth", pitch(beat.riff[n] + up), pitch(beat.riff[n] + up), 0.5, 0.24, drive));
}
const stepLength = () => 60 / BEATS[style].bpm / 4;
function schedule() {
  while (nextTime < audio.currentTime + 0.15) {
    playStep(step % 16, nextTime + (step % 2 ? BEATS[style].swing * stepLength() : 0));
    step++;
    nextTime += stepLength();
  }
}
function stop() {
  playing = false;
  clearInterval(timer);
  audio?.suspend();
  show();
}
async function start() {
  if (!audio) openAudio();
  clearInterval(timer);
  await audio.resume();
  playing = true;
  step = 0;
  startTime = nextTime = audio.currentTime + 0.08;
  timer = setInterval(schedule, 40);
  show();
}
function show() {
  document.documentElement.dataset.style = style;
  document.documentElement.classList.toggle("playing", playing);
  buttons.forEach(button => button.setAttribute("aria-pressed", playing && button.dataset.style === style));
}
buttons.forEach(button => button.addEventListener("click", () => {
  const same = button.dataset.style === style;
  if (playing && same) return stop();
  style = button.dataset.style;
  start();
  if (calm) draw(STILL[style]);
}));
document.addEventListener("visibilitychange", () => { if (document.hidden && playing) stop(); });

// THE DANCER
// A pose says where the body, hands and feet are. The knees and elbows are worked out from those.
// Order: hip, neck, head, left hand, right hand, left foot, right foot, then which way each joint bends.
const pose = (hip, neck, head, handL, handR, footL, footR, bend = [1, -1, -1, 1]) => ({ hip, neck, head, handL, handR, footL, footR, bend });
const flip = p => {
  const m = ([x, y]) => [400 - x, y];
  return pose(m(p.hip), m(p.neck), m(p.head), m(p.handR), m(p.handL), m(p.footR), m(p.footL), [-p.bend[1], -p.bend[0], -p.bend[3], -p.bend[2]]);
};
const nod = pose([206, 238], [196, 146], [188, 112], [150, 214], [262, 128], [152, 358], [250, 358]);
const wave = pose([198, 230], [204, 138], [212, 104], [142, 206], [286, 74], [156, 358], [246, 358]);
const crossed = pose([200, 240], [198, 150], [198, 114], [238, 190], [160, 184], [146, 358], [254, 358]);
const kickStep = pose([194, 236], [184, 146], [178, 112], [98, 160], [266, 170], [168, 358], [284, 322]);
const gather = pose([200, 246], [200, 156], [200, 122], [166, 196], [234, 196], [176, 358], [224, 358]);
const floorOut = pose([206, 292], [142, 236], [120, 206], [98, 356], [214, 196], [232, 352], [338, 350], [1, -1, -1, -1]);
const floorIn = pose([200, 286], [168, 216], [160, 180], [112, 352], [262, 262], [168, 354], [262, 354]);
const freeze = pose([228, 208], [196, 286], [230, 320], [158, 356], [276, 268], [150, 106], [322, 142], [-1, 1, -1, 1]);
const headspin = turn => {
  const swing = Math.cos(turn) * 118;
  return pose([200, 206], [200, 296], [200, 330], [142, 354], [258, 354], [200 - swing, 112 + Math.sin(turn) * 14], [200 + swing, 112 - Math.sin(turn) * 14], [1, -1, 1, -1]);
};
const rockUp = pose([200, 256], [208, 166], [216, 131], [286, 176], [204, 256], [116, 358], [284, 358], [1, -1, 1, 1]);
const rockDown = pose([200, 262], [180, 176], [150, 194], [280, 196], [206, 266], [116, 358], [284, 358], [1, -1, 1, 1]);
const horns = pose([200, 254], [198, 164], [192, 129], [300, 72], [204, 256], [116, 358], [284, 358], [1, -1, 1, 1]);

// One pose for each beat. The dancer glides from each one to the next.
const MOVES = {
  rap: [nod, flip(nod), nod, wave, flip(nod), nod, crossed, crossed],
  breakdance: [kickStep, gather, flip(kickStep), gather, floorIn, floorOut, floorIn, flip(floorOut), "spin", "spin", "spin", "spin", freeze, freeze, freeze, gather],
  metal: [rockUp, rockDown, rockUp, rockDown, rockUp, rockDown, horns, horns]
};
const STILL = { rap: crossed, breakdance: freeze, metal: horns };

const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b, t) => Object.fromEntries(Object.keys(a).map(key => [key, a[key].map((v, i) => mix(v, b[key][i], t))]));
const moveAt = n => { const list = MOVES[style], move = list[n % list.length]; return move === "spin" ? headspin(n * Math.PI) : move; };

// Finds the knee or elbow: the point that is `a` away from the start and `b` away from the end
function joint([x1, y1], [x2, y2], a, b, bend) {
  const dx = x2 - x1, dy = y2 - y1, far = Math.hypot(dx, dy) || 1, d = Math.min(far, a + b - 0.5);
  const along = (a * a - b * b + d * d) / (2 * d), side = Math.sqrt(Math.max(a * a - along * along, 0)) * bend;
  const ux = dx / far, uy = dy / far;
  return { middle: [x1 + ux * along - uy * side, y1 + uy * along + ux * side], end: [x1 + ux * d, y1 + uy * d] };
}

stage.innerHTML = `<ellipse class="mat" cx="200" cy="368" rx="180" ry="13"/>` +
  ["guitarBack", "armR", "handR", "legR", "shoeR", "legL", "shoeL", "body", "guitar", "neckLine", "hair", "skull", "shades", "hat", "armL", "handL", "horn"]
    .map(name => `<path class="${name}"/>`).join("");
const part = Object.fromEntries([...stage.querySelectorAll("path")].map(p => [p.getAttribute("class"), p]));
const line = (...points) => "M" + points.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L");
const dot = p => line(p, [p[0] + 0.1, p[1]]);

function draw(p, sway = 0) {
  const { hip, neck, head } = p;
  const upX = head[0] - neck[0], upY = head[1] - neck[1], long = Math.hypot(upX, upY) || 1, up = [upX / long, upY / long], right = [-up[1], up[0]];
  const from = (point, r, u) => [point[0] + right[0] * r + up[0] * u, point[1] + right[1] * r + up[1] * u];
  [["L", 0, 2], ["R", 1, 3]].forEach(([side, leg, arm]) => {
    const l = joint(hip, p["foot" + side], 70, 70, p.bend[leg]), a = joint(neck, p["hand" + side], 56, 54, p.bend[arm]);
    part["leg" + side].setAttribute("d", line(hip, l.middle, l.end));
    part["arm" + side].setAttribute("d", line(neck, a.middle, a.end));
    part["hand" + side].setAttribute("d", dot(a.end));
    // Shoes point outwards, and turn with the shin
    const sx = l.end[0] - l.middle[0], sy = l.end[1] - l.middle[1], s = Math.hypot(sx, sy) || 1;
    const out = side === "L" ? 1 : -1, tx = sy / s * -out, ty = sx / s * out;
    part["shoe" + side].setAttribute("d", line([l.end[0] - tx * 4, l.end[1] - ty * 4], [l.end[0] + tx * 20, l.end[1] + ty * 20]));
    if (side === "L") {
      const h = a.end;
      part.horn.setAttribute("d", style === "metal" && h[1] < 120 ? line([h[0] - 7, h[1]], [h[0] - 10, h[1] - 24]) + line([h[0] + 7, h[1]], [h[0] + 10, h[1] - 24]) : "");
    }
  });
  part.body.setAttribute("d", line(neck, hip));
  part.neckLine.setAttribute("d", line(neck, head));
  part.skull.setAttribute("d", dot(head));
  part.shades.setAttribute("d", line(from(head, -13, -7), from(head, 13, -7)));
  const metal = style === "metal";
  part.hat.setAttribute("d", metal ? "" : line(from(head, -17, 14), from(head, 17, 14)) + line(from(head, -8, 24), from(head, 8, 24)));
  part.hair.setAttribute("d", metal ? [-20, -10, 0, 10, 20].map(r => {
    const top = from(head, r * 0.8, 18), tip = [top[0] + r * 0.7 + sway * 44, top[1] + 74 - Math.abs(sway) * 20];
    return `M${top}Q${from(head, r * 1.7, 6)} ${tip}`;
  }).join("") : "");
  // The guitar hangs at the hip and points towards the left hand
  if (metal) {
    const g = [hip[0] + 4, hip[1] - 18], a = -0.62, c = Math.cos(a), s = Math.sin(a), at = (x, y) => [g[0] + x * c - y * s, g[1] + x * s + y * c];
    part.guitar.setAttribute("d", line(at(22, -13), at(-72, -54), at(-34, 0), at(-72, 54), at(22, 13)) + "Z");
    part.guitarBack.setAttribute("d", line(at(20, 0), at(136, 0)));
  } else { part.guitar.setAttribute("d", ""); part.guitarBack.setAttribute("d", ""); }
}

function frame(now) {
  const beats = playing ? Math.max(audio.currentTime - startTime, 0) * BEATS[style].bpm / 60 : now / 1000 * BEATS[style].bpm / 60 * 0.75;
  const n = Math.floor(beats), part = beats - n;
  const snap = 1 - (1 - Math.min(part * 1.5, 1)) ** 3; // moves fast, then holds the pose
  const list = MOVES[style], spinning = list[n % list.length] === "spin" && list[(n + 1) % list.length] === "spin";
  const now_ = spinning ? headspin(beats * Math.PI) : between(moveAt(n), moveAt(n + 1), snap);
  const bounce = Math.sin(part * Math.PI) * (style === "rap" ? 9 : 4);
  if (!spinning && now_.hip[1] > 215 && now_.neck[1] < now_.hip[1]) ["hip", "neck", "head", "handL", "handR"].forEach(key => {
    if (now_[key][1] < 330) now_[key] = [now_[key][0], now_[key][1] + bounce];
  });
  if (style === "metal") now_.handR = [now_.handR[0], now_.handR[1] + Math.sin(beats * Math.PI * 4) * 14];
  draw(now_, Math.sin(beats * Math.PI) * 0.8);
  if (visible) requestAnimationFrame(frame);
}
let visible = false;
show();
if (calm) draw(STILL[style]);
else new IntersectionObserver(seen => {
  const was = visible;
  visible = seen.at(-1).isIntersecting;
  if (visible && !was) requestAnimationFrame(frame);
}).observe(stage);
