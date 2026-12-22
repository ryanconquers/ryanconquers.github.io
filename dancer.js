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
  },
  // These two are longer than one bar: each chord lasts 16 steps, and the tune runs over all of them
  anime: {
    bpm: 164, swing: 0,
    kick:  "x..xx...x..xx.x.",
    snare: "....x.......x...",
    hat:   "x.x.x.x.x.x.x.x.",
    strum: "x..x..x.x.x.x...",
    chords: [[53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64]],
    lead:  [72, 0, 0, 76, 0, 0, 77, 0, 76, 0, 72, 0, 74, 0, 0, 0,   74, 0, 0, 79, 0, 0, 77, 0, 76, 0, 74, 0, 71, 0, 0, 0,
            71, 0, 0, 74, 0, 0, 76, 0, 79, 0, 76, 0, 74, 0, 71, 0,   72, 0, 74, 0, 76, 0, 81, 0, 0, 0, 79, 0, 76, 0, 0, 0]
  },
  donghua: {
    bpm: 84, swing: 0,
    kick:  "x.........x.....",
    wood:  "....x.......x.x.",
    pluck: [50, 57, 62, 66, 69, 0, 66, 0, 74, 0, 71, 69, 66, 0, 64, 0,   47, 54, 59, 62, 66, 0, 62, 0, 71, 0, 69, 66, 64, 0, 62, 0,
            43, 50, 55, 59, 62, 0, 66, 0, 69, 0, 71, 74, 76, 0, 74, 0,   45, 52, 57, 62, 64, 0, 69, 0, 71, 69, 66, 64, 62, 0, 0, 0],
    flute: [0, 0, 0, 0, 0, 0, 0, 0, 78, 0, 0, 0, 76, 0, 0, 0,   74, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 71, 0, 74, 0,
            78, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 83, 0, 81, 0,   76, 0, 0, 0, 0, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0]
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
function playStep(count, time) {
  const beat = BEATS[style], n = count % 16;
  const hit = row => beat[row]?.[n] === "x";
  const note = row => beat[row]?.[count % beat[row].length];
  const bend = (row, type, loud, length, from = 0) => { if (note(row)) tone(time, type, pitch(note(row) + from), pitch(note(row)), loud, length); };
  if (hit("kick")) tone(time, "sine", 150, 46, 1, 0.3);
  if (hit("snare")) { hiss(time, "bandpass", 1900, 0.9, 0.18); tone(time, "triangle", 220, 140, 0.5, 0.12); }
  if (hit("hat")) hiss(time, "highpass", 8000, 0.22, style === "metal" ? 0.3 : 0.05);
  if (hit("bell")) { tone(time, "square", 562, 560, 0.07, 0.16); tone(time, "square", 845, 843, 0.07, 0.16); }
  if (hit("wood")) tone(time, "sine", 1150, 820, 0.22, 0.07);
  bend("bass", "triangle", 0.7, 0.45);
  bend("lead", "square", 0.13, 0.34, -1);
  bend("pluck", "triangle", 0.42, 1.1, 0.7);
  bend("flute", "sine", 0.24, 1.3, -1);
  if (beat.keys?.[n]) beat.keys[n].forEach(key => tone(time, "triangle", pitch(key), pitch(key), 0.09, 1.3));
  if (beat.riff?.[n]) [0, 7, 12].forEach(up => tone(time, "sawtooth", pitch(beat.riff[n] + up), pitch(beat.riff[n] + up), 0.5, 0.24, drive));
  if (hit("strum")) {
    const chord = beat.chords[Math.floor(count / 16) % beat.chords.length];
    chord.forEach(key => tone(time, "sawtooth", pitch(key), pitch(key), 0.05, 0.22));
    tone(time, "triangle", pitch(chord[0] - 12), pitch(chord[0] - 12), 0.6, 0.2);
  }
}
const stepLength = () => 60 / BEATS[style].bpm / 4;
function schedule() {
  while (nextTime < audio.currentTime + 0.15) {
    playStep(step, nextTime + (step % 2 ? BEATS[style].swing * stepLength() : 0));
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
  if (calm) draw(STILL[style], 0, 0, "aura", STILL_FACE[style]);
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
  return pose([200, 192], [200, 282], [200, 316], [142, 354], [258, 354], [200 - swing, 98 + Math.sin(turn) * 14], [200 + swing, 98 - Math.sin(turn) * 14], [1, -1, 1, -1]);
};
const rockUp = pose([200, 256], [208, 166], [216, 131], [286, 176], [204, 256], [116, 358], [284, 358], [1, -1, 1, 1]);
const rockDown = pose([200, 262], [180, 176], [150, 194], [280, 196], [206, 266], [116, 358], [284, 358], [1, -1, 1, 1]);
const horns = pose([200, 254], [198, 164], [192, 129], [300, 72], [204, 256], [116, 358], [284, 358], [1, -1, 1, 1]);
// Anime: run, power up, punch
const runA = pose([186, 232], [226, 156], [246, 128], [122, 150], [112, 180], [98, 304], [256, 350], [-1, -1, 1, 1]);
const runB = pose([186, 226], [226, 150], [246, 122], [118, 160], [116, 184], [262, 346], [100, 310], [-1, -1, 1, 1]);
const guard = pose([196, 246], [206, 158], [214, 123], [282, 150], [252, 194], [136, 358], [274, 358], [1, -1, 1, 1]);
const charge = pose([200, 252], [200, 162], [200, 127], [136, 226], [264, 226], [132, 358], [268, 358], [1, -1, 1, -1]);
const punch = pose([206, 252], [234, 170], [250, 139], [344, 152], [186, 214], [104, 356], [294, 358], [1, -1, 1, 1]);
// Donghua: riding a flying sword
const seal = pose([200, 228], [204, 140], [207, 105], [250, 150], [118, 196], [172, 322], [232, 322], [1, -1, 1, -1]);
const sweep = pose([200, 230], [198, 142], [198, 107], [304, 118], [102, 128], [166, 322], [238, 322], [1, -1, 1, -1]);
const glide = pose([190, 238], [216, 154], [232, 122], [318, 134], [112, 176], [152, 322], [240, 322], [1, -1, 1, -1]);

// One pose for each beat. The dancer glides from each one to the next.
const MOVES = {
  rap: [nod, flip(nod), nod, wave, flip(nod), nod, crossed, crossed],
  breakdance: [kickStep, gather, flip(kickStep), gather, floorIn, floorOut, floorIn, flip(floorOut), "spin", "spin", "spin", "spin", freeze, freeze, freeze, gather],
  metal: [rockUp, rockDown, rockUp, rockDown, rockUp, rockDown, horns, horns],
  anime: [runA, runB, runA, runB, runA, runB, runA, runB, charge, charge, charge, charge, punch, guard, punch, guard],
  donghua: [seal, seal, sweep, sweep, glide, glide, glide, sweep]
};
// The feeling for each of those poses, in the same order
const FACES = {
  rap: ["chill", "chill", "cool", "hype", "chill", "cool", "cool", "cheeky"],
  breakdance: ["fun", "hype", "fun", "hype", "wonder", "hype", "wonder", "hype", "dizzy", "dizzy", "dizzy", "dizzy", "cheeky", "cheeky", "cheeky", "fun"],
  metal: ["scream", "headbang", "scream", "headbang", "scream", "headbang", "rock", "rock"],
  anime: ["focused", "focused", "focused", "focused", "focused", "focused", "focused", "focused", "power", "power", "power", "power", "power", "sure", "power", "sure"],
  donghua: ["peace", "peace", "breeze", "breeze", "wonder", "breeze", "breeze", "peace"]
};
const STILL_FACE = { rap: "cool", breakdance: "cheeky", metal: "rock", anime: "power", donghua: "peace" };
const STILL = { rap: crossed, breakdance: freeze, metal: horns, anime: charge, donghua: seal };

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

// Every layer of the drawing, from the back to the front
const LAYERS = ["moon", "cloudBack", "aura", "auraCore", "speed", "mat", "hairBack", "scarf", "guitarBack", "armR", "stripeR", "sleeveR", "cuffR", "handR",
  "legR", "seamR", "shoeR", "legL", "seamL", "shoeL", "knees", "sword", "hilt", "robe", "body", "front", "trim", "guitar", "armL", "stripeL", "sleeveL", "cuffL",
  "neckLine", "collar", "spikes", "hairCap", "ears", "skull", "nose", "mouth", "teeth", "tongue", "lips", "lenses", "eyes", "pupils", "lids", "lashes", "glasses", "brows",
  "fringe", "shine", "hair", "hat", "peak", "band", "chain", "medal", "handL", "horn", "cloud"];
stage.innerHTML = LAYERS.map(name => `<path class="${name}"/>`).join("");
const part = Object.fromEntries([...stage.querySelectorAll("path")].map(p => [p.getAttribute("class"), p]));
const line = (...points) => "M" + points.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L");
const dot = p => line(p, [p[0] + 0.1, p[1]]);

const shape = (...points) => line(...points) + "Z";
// Cloth or hair that waves in the wind
const ribbon = (from, length, drop, size, time) => line(...Array.from({ length: 9 }, (_, i) => [from[0] - length * i / 8, from[1] + drop * i / 8 + Math.sin(time * 3 - i * 0.8) * i * size]));
// The face, drawn once and placed on every character. Each pair is "right,up" from the middle of the head.
const FACE = {
  hairCap: "M-28,-4C-38,20 -27,43 2,44C29,45 37,20 28,-4Z",
  ears: "M-25,-4L-25,-5M25,-4L25,-5",
  skull: "M-24,8C-25,-12 -16,-33 0,-33C16,-33 25,-12 24,8C24,28 -24,28 -24,8Z",
  nose: "M1,-7Q5,-13 -1,-14",
  lenses: "M-20,4L-4,4L-5,-9L-18,-9ZM20,4L4,4L5,-9L18,-9Z",
  glasses: "M-20,4L-4,4L-5,-9L-18,-9ZM20,4L4,4L5,-9L18,-9ZM-4,2Q0,4 4,2M-20,2L-26,1M20,2L26,1",
  fringe: "M-28,-2C-38,20 -27,45 4,46C31,46 37,20 28,-2C28,8 25,15 20,19C16,21 12,21 9,18C10,21 11,22 13,24C4,21 -1,13 -10,11C-8,13 -7,14 -6,16C-14,13 -23,9 -28,-2Z",
  shine: "M13,38Q-8,38 -20,20M20,32Q8,34 -4,24M24,24Q27,18 27,10"
};
// What the face is feeling. Lips are a thin line; mouth, teeth and tongue are for an open mouth.
const BROWS = { relaxed: "M-18,8Q-12,12 -5,8M5,8Q12,13 18,9", raised: "M-18,7Q-12,9 -5,7M5,11Q12,17 19,12", high: "M-18,11Q-12,16 -5,12M5,12Q12,16 18,11", angry: "M-19,11Q-12,10 -4,5M4,5Q12,10 19,11" };
const MOUTHS = {
  grin: { mouth: "M-12,-17Q0,-19 12,-17Q9,-28 0,-28Q-9,-28 -12,-17Z", teeth: "M-10,-18Q0,-19 10,-18Q7,-23 0,-23Q-7,-23 -10,-18Z" },
  laugh: { mouth: "M-13,-16Q0,-18 13,-16Q11,-31 0,-31Q-11,-31 -13,-16Z", teeth: "M-11,-17Q0,-18.5 11,-17Q9,-21 0,-21Q-9,-21 -11,-17Z", tongue: "M-6,-29Q0,-23 6,-29Q0,-32 -6,-29Z" },
  shout: { mouth: "M-9,-16Q0,-14 9,-16Q13,-24 8,-30Q0,-33 -8,-30Q-13,-24 -9,-16Z", teeth: "M-8,-16.5Q0,-15 8,-16.5L8,-19Q0,-18 -8,-19Z", tongue: "M-6,-29Q0,-24 6,-29Q0,-32 -6,-29Z" },
  tongueOut: { mouth: "M-12,-17Q0,-19 12,-17Q9,-27 0,-27Q-9,-27 -12,-17Z", teeth: "M-10,-18Q0,-19 10,-18Q8,-21 0,-21Q-8,-21 -10,-18Z", tongue: "M-5,-22Q0,-20 5,-22L5,-32Q0,-38 -5,-32Z" },
  gritted: { mouth: "M-11,-17Q0,-16 11,-17Q12,-25 0,-26Q-12,-25 -11,-17Z", teeth: "M-9.5,-18Q0,-17 9.5,-18Q10,-24 0,-24.5Q-10,-24 -9.5,-18Z", lips: "M-9,-21L9,-21" },
  smirk: { lips: "M-7,-21Q3,-24 11,-17" },
  soft: { lips: "M-7,-20Q0,-25 7,-20" },
  small: { mouth: "M-3.5,-20Q0,-17 3.5,-20Q3,-25 0,-25Q-3,-25 -3.5,-20Z" }
};
// Eyes can be open, half (sleepy lids), wide, happy (squeezed shut), calm (closed) or wink
const LASHES = { happy: "M-16,-5Q-11.5,2 -7,-5M7,-5Q11.5,2 16,-5", calm: "M-16,-1Q-11.5,-6 -7,-1M7,-1Q11.5,-6 16,-1", wink: "M7,-5Q11.5,2 16,-5" };
const FEELINGS = {
  cool: ["raised", "half", "smirk"], chill: ["relaxed", "half", "soft"], hype: ["high", "open", "grin"],
  fun: ["high", "open", "laugh"], dizzy: ["high", "happy", "laugh"], cheeky: ["raised", "wink", "grin"],
  scream: ["angry", "wide", "shout"], headbang: ["angry", "happy", "gritted"], rock: ["angry", "happy", "tongueOut"],
  focused: ["angry", "open", "gritted"], power: ["angry", "wide", "shout"], sure: ["angry", "open", "smirk"],
  peace: ["relaxed", "calm", "soft"], wonder: ["high", "open", "small"], breeze: ["relaxed", "open", "soft"]
};
const place = (at, text) => text.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, r, u) => at(+r, +u).map(v => v.toFixed(1)).join(" "));
const puff = (x, y, w) => `M${x - w} ${y}q0 ${-w * .3} ${w * .4} ${-w * .3}q${w * .15} ${-w * .4} ${w * .6} ${-w * .3}q${w * .3} ${-w * .1} ${w * .4} ${w * .2}q${w * .6} ${-w * .05} ${w * .6} ${w * .4}Z`;

function draw(p, sway = 0, time = 0, effect = "", feeling = FACES[style][0]) {
  const d = Object.fromEntries(LAYERS.map(name => [name, ""]));
  const { hip, neck } = p, is = name => style === name;
  // Two helpers that place things on the head and on the body, so that they turn with it
  const frameOf = (from, to) => {
    const x = to[0] - from[0], y = to[1] - from[1], long = Math.hypot(x, y) || 1, up = [x / long, y / long], right = [-up[1], up[0]];
    return (r, u) => [from[0] + right[0] * r + up[0] * u, from[1] + right[1] * r + up[1] * u];
  };
  const head = frameOf(neck, p.head)(0, Math.hypot(p.head[0] - neck[0], p.head[1] - neck[1]) + 11);
  const onHead = frameOf(head, [head[0] * 2 - neck[0], head[1] * 2 - neck[1]]), onBody = frameOf(hip, neck), knees = [];
  const tall = Math.hypot(neck[0] - hip[0], neck[1] - hip[1]);

  [["L", 0, 2], ["R", 1, 3]].forEach(([side, leg, arm]) => {
    const l = joint(hip, p["foot" + side], 70, 70, p.bend[leg]), a = joint(neck, p["hand" + side], 56, 54, p.bend[arm]);
    const toward = (from, to, t) => [mix(from[0], to[0], t), mix(from[1], to[1], t)];
    d["leg" + side] = line(hip, l.middle, l.end);
    d["arm" + side] = line(neck, a.middle, a.end);
    d["hand" + side] = dot(a.end);
    knees.push(l.middle);
    // Shoes point outwards, and turn with the shin
    const sx = l.end[0] - l.middle[0], sy = l.end[1] - l.middle[1], s = Math.hypot(sx, sy) || 1;
    const out = side === "L" && !is("anime") || is("donghua") ? 1 : -1, facing = is("anime") ? -1 : out, tx = sy / s * -facing, ty = sx / s * facing;
    d["shoe" + side] = line([l.end[0] - tx * 4, l.end[1] - ty * 4], [l.end[0] + tx * 20, l.end[1] + ty * 20]);
    if (is("breakdance")) { d["stripe" + side] = d["arm" + side]; d["seam" + side] = d["leg" + side]; }
    if (is("rap") || is("metal") || is("anime")) d["cuff" + side] = line(toward(a.middle, a.end, 0.62), toward(a.middle, a.end, is("metal") ? 0.72 : 0.66));
    if (is("donghua")) {
      // A wide sleeve that hangs from the wrist
      const w = toward(a.middle, a.end, 0.86), swing = Math.sin(time * 2 + leg) * 7;
      d["sleeve" + side] = shape(toward(neck, a.middle, 0.5), a.middle, w, [w[0] - 16 + swing, w[1] + 54], [a.middle[0] - 12 + swing, a.middle[1] + 34]);
    }
    if (side === "L" && is("metal") && a.end[1] < 120) d.horn = line([a.end[0] - 7, a.end[1]], [a.end[0] - 10, a.end[1] - 24]) + line([a.end[0] + 7, a.end[1]], [a.end[0] + 10, a.end[1] - 24]);
  });

  d.mat = is("donghua") ? "" : "M20 368a180 13 0 1 0 360 0a180 13 0 1 0-360 0Z";
  d.body = line(neck, hip);
  d.neckLine = line(onBody(0, tall + 13), head);
  Object.keys(FACE).forEach(name => d[name] = place(onHead, FACE[name]));
  const [brows, eyes, lips] = FEELINGS[feeling];
  d.brows = place(onHead, BROWS[brows]);
  Object.entries(MOUTHS[lips]).forEach(([name, path]) => d[name] = place(onHead, path));
  // The eyes look a little to one side, and blink now and then
  const blink = time % 7 > 6.8, look = is("rap") ? -1.5 : is("anime") ? 1.5 : 0.5, open = eyes === "wide" ? 1 : 2.2;
  const seen = blink || eyes === "happy" || eyes === "calm" ? [] : eyes === "wink" ? [-11.5] : [-11.5, 11.5];
  d.eyes = seen.map(r => line(onHead(r - 1.5, -2.5), onHead(r + 1.5, -2.5))).join("");
  d.pupils = seen.map(r => line(onHead(r + look, -2.5 - open / 2), onHead(r + look, -2.5 + open / 2))).join("");
  if (blink || LASHES[eyes]) d.lashes = place(onHead, LASHES[blink ? "calm" : eyes]);
  if (eyes === "half" && !blink) d.lids = place(onHead, "M-18,3L-5,3L-5,-1.5L-18,-1.5ZM18,3L5,3L5,-1.5L18,-1.5Z");

  if (is("rap")) {
    // Puffer jacket, gold chain and a cap
    d.trim = [0.12, 0.38, 0.64].map(t => line(onBody(-29, tall * t), onBody(29, tall * t))).join("");
    d.front = line(onBody(0, tall - 6), onBody(0, -22));
    d.chain = `M${onBody(-15, tall + 6)}Q${onBody(sway * 8, tall - 74)} ${onBody(15, tall + 6)}`;
    d.medal = dot(onBody(sway * 4, tall - 38));
    d.hat = place(onHead, "M-31,17C-32,54 32,54 31,17Q0,25 -31,17Z");
    d.peak = place(onHead, "M-20,19Q-36,18 -48,11");
  }
  if (is("breakdance")) {
    // Tracksuit and a headband
    d.trim = line(onBody(-20, tall - 26), onBody(20, tall - 26));
    d.front = line(onBody(0, tall - 4), onBody(0, -22));
    d.band = place(onHead, "M-30,17Q0,26 30,17");
  }
  if (is("metal")) {
    // Open denim vest, band shirt, ripped jeans and hair that flies about
    d.front = line(onBody(0, tall), onBody(0, -14));
    d.trim = shape(onBody(5, tall - 14), onBody(-9, tall - 40), onBody(0, tall - 40), onBody(-5, tall - 62), onBody(10, tall - 33), onBody(1, tall - 33));
    d.knees = knees.map(dot).join("");
    d.hair = [-22, -11, 0, 11, 22].map(r => shape(onHead(r - 9, 30), onHead(r * 1.35 + sway * 26 - 4, 62 - Math.abs(r) * 0.7), onHead(r + 9, 30))).join("");
    // The guitar hangs at the hip and points towards the left hand
    const g = [hip[0] + 4, hip[1] - 18], c = Math.cos(-0.62), s = Math.sin(-0.62), at = (x, y) => [g[0] + x * c - y * s, g[1] + x * s + y * c];
    d.guitar = shape(at(22, -13), at(-72, -54), at(-34, 0), at(-72, 54), at(22, 13));
    d.guitarBack = line(at(20, 0), at(136, 0));
  }
  if (is("anime")) {
    // School uniform with gold buttons, a long scarf and spiky hair
    d.front = line(onBody(0, tall - 10), onBody(0, -24));
    d.medal = [22, 44, 66, 88].map(u => dot(onBody(8, tall - u))).join("");
    d.collar = line(onBody(-15, tall + 9), onBody(15, tall + 9));
    const knot = onBody(-14, tall + 8);
    d.scarf = ribbon(knot, 128, 4, 2.2, time) + ribbon(knot, 104, 34, 2, time + 1);
    d.spikes = place(onHead, "M-29,2L-48,10L-34,18L-48,36L-27,34L-25,57L-6,43L10,63L19,41L42,48L33,24L49,16L29,2Z");
    if (effect === "speed") d.speed = [44, 78, 112, 158, 206, 250, 292, 330].map((y, i) => {
      const x = 460 - (time * 420 + i * 197) % 560;
      return line([x, y], [x + 60 + i % 3 * 34, y]);
    }).join("");
    if (effect === "aura") {
      const flame = (wide, high, seed) => shape(...Array.from({ length: 28 }, (_, i) => {
        const turn = i / 28 * Math.PI * 2, far = (i % 2 ? 1.16 : 0.92) + Math.sin(Math.floor(time * 8) * 2.3 + i * seed) * 0.07;
        return [200 + Math.cos(turn) * wide * far, Math.min(226 + Math.sin(turn) * high * far, 370)];
      }));
      d.aura = flame(150, 172, 5.1);
      d.auraCore = flame(112, 138, 3.7);
    }
  }
  if (is("donghua")) {
    // Flowing robes, a topknot, and a sword to fly on
    const wind = Math.sin(time * 2) * 8, hem = Math.max(p.footL[1], p.footR[1]) - 12, y = (p.footL[1] + p.footR[1]) / 2 + 17;
    d.robe = shape(onBody(-26, 14), onBody(26, 14), [p.footR[0] + 18, hem], [200, hem + 5], [p.footL[0] - 30 + wind, hem], [p.footL[0] - 62 + wind, hem - 24]);
    d.front = line(onBody(16, tall + 4), onBody(-10, tall - 48)) + line(onBody(-16, tall + 4), onBody(2, tall - 24));
    d.trim = line(onBody(-24, 22), onBody(24, 22));
    d.scarf = ribbon(onBody(-20, 20), 92, 40, 2.4, time);
    d.hairBack = ribbon(onHead(-8, 6), 116, 44, 2.6, time) + ribbon(onHead(-8, -6), 100, 60, 2.4, time + 0.6) + ribbon(onHead(-8, 14), 92, 26, 2.6, time + 1);
    d.hat = place(onHead, "M1,45L0,56");
    d.band = place(onHead, "M-8,46Q0,49 9,46");
    d.sword = shape([92, y - 9], [330, y - 9], [372, y], [330, y + 9], [92, y + 9]);
    d.hilt = line([40, y], [84, y]) + line([88, y - 19], [88, y + 19]);
    d.moon = "M122 142a108 108 0 1 0 216 0a108 108 0 1 0-216 0Z";
    const drift = (start, speed) => 460 - (start + time * speed) % 560;
    d.cloudBack = puff(drift(120, 16), 120, 40) + puff(drift(400, 16), 236, 46);
    d.cloud = puff(drift(40, 46), 378, 62) + puff(drift(330, 46), 372, 50);
  }
  LAYERS.forEach(name => part[name].setAttribute("d", d[name]));
}

function frame(now) {
  const beats = playing ? Math.max(audio.currentTime - startTime, 0) * BEATS[style].bpm / 60 : now / 1000 * BEATS[style].bpm / 60 * 0.75;
  const n = Math.floor(beats), part = beats - n;
  const snap = 1 - (1 - Math.min(part * 1.5, 1)) ** 3; // moves fast, then holds the pose
  const list = MOVES[style], spinning = list[n % list.length] === "spin" && list[(n + 1) % list.length] === "spin";
  const now_ = spinning ? headspin(beats * Math.PI) : between(moveAt(n), moveAt(n + 1), snap);
  const bounce = Math.sin(part * Math.PI) * (style === "rap" ? 9 : 4);
  if (style === "donghua") {
    // Everything floats up and down together
    const float = Math.sin(beats * Math.PI / 4) * 7;
    ["hip", "neck", "head", "handL", "handR", "footL", "footR"].forEach(key => now_[key] = [now_[key][0], now_[key][1] + float]);
  } else if (!spinning && now_.hip[1] > 215 && now_.neck[1] < now_.hip[1]) ["hip", "neck", "head", "handL", "handR"].forEach(key => {
    if (now_[key][1] < 330) now_[key] = [now_[key][0], now_[key][1] + bounce];
  });
  if (style === "metal") now_.handR = [now_.handR[0], now_.handR[1] + Math.sin(beats * Math.PI * 4) * 14];
  const move = moveAt(n + (snap > 0.5 ? 1 : 0));
  const faces = FACES[style], feeling = faces[(n + (snap > 0.5 ? 1 : 0)) % faces.length];
  draw(now_, Math.sin(beats * Math.PI) * 0.8, beats, move === charge ? "aura" : move === guard ? "" : "speed", feeling);
  if (visible) requestAnimationFrame(frame);
}
let visible = false;
show();
if (calm) draw(STILL[style], 0, 0, "aura", STILL_FACE[style]);
else new IntersectionObserver(seen => {
  const was = visible;
  visible = seen.at(-1).isIntersecting;
  if (visible && !was) requestAnimationFrame(frame);
}).observe(stage);
