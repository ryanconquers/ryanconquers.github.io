// ---------- 1. PROJECTS: edit this list to change the Projects section ----------
const projects = [
  { name: "SignalAlpha", repo: "SignalAlpha", tools: "Python, NumPy, Streamlit",
    status: "Working prototype",
    text: "Runs a Fourier transform on stock returns to look for repeating cycles, then compares the spectrum before and after geopolitical events. It explores patterns; it does not prove what caused them." },
  { name: "FinSight", repo: "FinSight-Financial-Statement-Intelligence-Performance-Analytics-Platform", tools: "Python, FastAPI, SQLite, Next.js",
    status: "Early stage, no company data loaded yet",
    text: "Turns company statements into growth, profitability and leverage ratios while keeping the source of every number. When an input is missing it says so instead of filling in a zero." },
  { name: "Cloud Optimus", repo: "Cloud-Optimus", tools: "C++, Python",
    status: "Five algorithms working, hybrid method experimental",
    text: "Compares ways to spread virtual machines across servers, a close cousin of load-balancing and partition problems. Below is the heaviest server's load in one saved run of 15 machines on 4 servers. Lower is better.",
    bars: true },
  { name: "TradeQuest", repo: "TradeQuest", tools: "Java, Swing",
    status: "Desktop app, virtual money only",
    text: "A paper-trading simulator for a 50-stock Indian watchlist, with a portfolio, a trade log and a leaderboard of simulated traders. Prices come from Yahoo Finance, with simulated moves between refreshes." },
  { name: "Polyglot Capital Intelligence", repo: "Polyglot-Capital-Intelligence", tools: "MySQL, Node.js, React",
    status: "Database project",
    text: "A 23-table database for private capital: investments, investor commitments, deals, exits and valuations, with a dashboard that queries it." },
  { name: "FinAdviso", repo: "FinAdviso", tools: "Java, Android, Firebase",
    status: "Android app, payments simulated",
    text: "Connects people with financial advisors and adds an AI assistant for learning about money. Its wallet and UPI screens are simulations." }
];

// Results copied from results.json in the Cloud-Optimus repository
const loads = [["Graham List Scheduling", 189], ["Gale-Shapley Matching", 274], ["Karmarkar-Karp", 189], ["Genetic Algorithm", 186], ["Branch & Bound", 185]];

const smallest = Math.min(...loads.map(l => l[1]));
const largest = Math.max(...loads.map(l => l[1]));
const barsHtml = '<div class="bars">' + loads.map(([name, load]) =>
  `<div class="${load === smallest ? "best" : ""}">${name}<i style="--w:${load / largest}">${load}</i></div>`
).join("") + "</div>";

document.getElementById("projectList").innerHTML = projects.map(p => `
  <article class="project">
    <div><h3>${p.name}</h3><p class="status">${p.status}</p><p class="small">${p.tools}</p></div>
    <div><p>${p.text}</p>${p.bars ? barsHtml : ""}
      <a class="more" href="https://github.com/ryanconquers/${p.repo}">View ${p.name} on GitHub</a></div>
  </article>`).join("");

// ---------- 2. STUDY PROGRESS: works out which day of the 90 it is today ----------
const studyDay = Math.floor((new Date() - new Date(2026, 11, 7)) / 86400000) + 1;
const shownDay = Math.max(0, Math.min(90, studyDay));
document.getElementById("dayBar").style.width = shownDay / 90 * 100 + "%";
document.getElementById("dayText").textContent =
  studyDay > 90 ? "The 90 days have ended." : `Day ${shownDay} of 90 by the calendar.`;

// ---------- 3. RISK MATHS ----------
const sorted = DAYS.map(d => d[1]).sort((a, b) => a - b);

// The return that a given share of days fell below (same method as pandas .quantile)
function quantile(share) {
  const position = (sorted.length - 1) * share;
  const low = Math.floor(position);
  const high = Math.min(low + 1, sorted.length - 1);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

let cutoff = 0;     // returns at or below this are "pink" days
let shortfall = 0;  // the average of those pink days

function updateRisk() {
  const level = Number(document.getElementById("level").value);
  cutoff = quantile(1 - level / 100);
  const worst = sorted.filter(r => r <= cutoff);
  shortfall = worst.reduce((sum, r) => sum + r, 0) / worst.length;
  document.getElementById("levelText").textContent = level + "%";
  document.getElementById("share").textContent = Number((100 - level).toFixed(1)) + "%";
  document.getElementById("var").textContent = (-cutoff).toFixed(2) + "%";
  document.getElementById("es").textContent = (-shortfall).toFixed(2) + "%";
  document.getElementById("count").textContent = worst.length;
}

// ---------- 4. THE DOT CHART ----------
const canvas = document.getElementById("chart");
const pen = canvas.getContext("2d");
const tip = document.getElementById("tip");
const MIN = -6.6, MAX = 10;        // left and right edges of the chart, in percent
const AXIS = 30, TOP = 52;         // space for the axis below and the labels above
let width, height, size, dots = [];

// Give every day a place: one column per small range of returns, stacked upwards
function layout() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const sharp = window.devicePixelRatio || 1;
  canvas.width = width * sharp;
  canvas.height = height * sharp;
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);

  // Use the biggest dot whose tallest stack still fits
  for (size = 14; size > 2; size -= 0.1) {
    const heights = {};
    let tallest = 0;
    dots = DAYS.map(([date, value], order) => {
      const column = Math.floor(toX(value) / size);
      const row = heights[column] = (heights[column] || 0) + 1;
      tallest = Math.max(tallest, row);
      return { date, value, order, x: (column + 0.5) * size, y: height - AXIS - (row - 0.5) * size };
    });
    if (tallest * size <= height - AXIS - TOP) break;
  }
}
const toX = value => (value - MIN) / (MAX - MIN) * width;

function marker(value, text, y) {
  const x = toX(value);
  pen.fillStyle = "#ff8db7";
  pen.fillRect(x - 1, y + 6, 2, height - AXIS - y - 6);
  pen.textAlign = "left";
  // Shortfall's label ends at its line, Value at Risk's starts at its line, so they never cross
  const labelX = value === cutoff ? x - 1 : x + 1 - pen.measureText(text).width;
  pen.fillText(text, Math.max(0, labelX), y);
}

// "seconds" is how far into the falling animation we are
function draw(seconds) {
  pen.clearRect(0, 0, width, height);
  for (const dot of dots) {
    const fall = Math.min(1, (seconds - dot.order / DAYS.length * 3) / 0.7);
    if (fall <= 0) continue;                       // this day has not happened yet
    pen.fillStyle = dot.value <= cutoff ? "#ff2e7e" : "#9fd3e6";
    pen.beginPath();
    pen.arc(dot.x, dot.y * fall * fall, size * 0.43, 0, 7);
    pen.fill();
  }
  pen.font = "500 13px Inter, sans-serif";
  marker(shortfall, "Expected Shortfall", 14);
  marker(cutoff, "Value at Risk", 36);
  pen.fillStyle = "#a9cbd8";
  pen.fillRect(0, height - AXIS, width, 1);
  pen.textAlign = "center";
  for (const v of width < 500 ? [-5, 0, 5] : [-6, -4, -2, 0, 2, 4, 6, 8])
    pen.fillText((v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + "%", toX(v), height - 8);
}

let frame, finished = true;
function play() {
  cancelAnimationFrame(frame);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return draw(9);
  finished = false;
  const start = performance.now();
  (function step(now) {
    const seconds = Math.max(0, (now - start) / 1000);
    draw(seconds);
    if (seconds < 3.8) frame = requestAnimationFrame(step);
    else finished = true;
  })(start);
}

// Show the date when pointing at a dot
canvas.addEventListener("pointermove", event => {
  const box = canvas.getBoundingClientRect();
  const x = event.clientX - box.left, y = event.clientY - box.top;
  let best = null, distance = 14;
  for (const dot of dots) {
    const d = Math.hypot(dot.x - x, dot.y - y);
    if (d < distance) { distance = d; best = dot; }
  }
  tip.hidden = !best;
  if (!best) return;
  const [year, month, day] = best.date.split("-").map(Number);
  const date = new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  tip.textContent = `${date}: ${best.value < 0 ? "−" : "+"}${Math.abs(best.value).toFixed(2)}%`;
  tip.style.left = Math.max(0, Math.min(width - tip.offsetWidth, best.x + 12)) + "px";
  tip.style.top = Math.max(0, best.y - 40) + "px";
});
canvas.addEventListener("pointerleave", () => { tip.hidden = true; });

document.getElementById("level").addEventListener("input", () => { updateRisk(); if (finished) draw(9); });
document.getElementById("replay").addEventListener("click", play);

updateRisk();
layout();
play();
let lastWidth = width;
new ResizeObserver(() => {
  if (canvas.clientWidth === lastWidth && canvas.clientHeight === height) return;
  layout();
  lastWidth = width;
  if (finished) draw(9);
}).observe(canvas);
