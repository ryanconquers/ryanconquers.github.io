// The interactive chart on the climate page.
// Global temperature anomaly in °C for each year from 1940 to 2025 (from annual-temperature-anomalies.csv)
const FIRST = 1940;
const TEMPS = [-0.686, -0.642, -0.732, -0.726, -0.535, -0.675, -0.672, -0.627, -0.688, -0.655, -0.767, -0.635, -0.65, -0.573, -0.77, -0.788, -0.847, -0.599, -0.532, -0.568, -0.613, -0.537, -0.598, -0.561, -0.773, -0.711, -0.632, -0.619, -0.682, -0.55, -0.576, -0.73, -0.595, -0.492, -0.768, -0.743, -0.811, -0.526, -0.584, -0.429, -0.298, -0.264, -0.464, -0.269, -0.481, -0.522, -0.433, -0.278, -0.246, -0.364, -0.132, -0.187, -0.419, -0.373, -0.337, -0.159, -0.289, -0.167, 0.022, -0.247, -0.252, -0.092, 0.004, -0.009, -0.07, 0.092, 0.044, 0.037, -0.096, 0.035, 0.131, -0.011, 0.04, 0.067, 0.106, 0.256, 0.439, 0.344, 0.264, 0.399, 0.432, 0.274, 0.301, 0.601, 0.72, 0.592];

const chart = document.getElementById("split");
const slider = document.getElementById("year");
const years = TEMPS.map((_, i) => FIRST + i);

// Finds the straight line closest to the points, and how far the points are from it
function fitLine(xs, ys) {
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let top = 0, bottom = 0;
  xs.forEach((x, i) => { top += (x - mx) * (ys[i] - my); bottom += (x - mx) ** 2; });
  const slope = top / bottom, at = x => my + slope * (x - mx);
  const error = xs.reduce((sum, x, i) => sum + (ys[i] - at(x)) ** 2, 0);
  return { at, error };
}

function draw() {
  const split = Number(slider.value), n = split - FIRST + 1;
  const before = fitLine(years.slice(0, n), TEMPS.slice(0, n));
  const after = fitLine(years.slice(n), TEMPS.slice(n));
  const mean = TEMPS.reduce((a, b) => a + b) / TEMPS.length;
  const total = TEMPS.reduce((sum, t) => sum + (t - mean) ** 2, 0);
  document.getElementById("yearOut").textContent = split;
  document.getElementById("fit").textContent = ((1 - (before.error + after.error) / total) * 100).toFixed(1) + "%";

  const w = chart.clientWidth, h = chart.clientHeight, left = 46, foot = 30;
  const x = year => left + (year - FIRST) / 85 * (w - left - 8);
  const y = temp => 10 + (0.85 - temp) / 1.85 * (h - foot - 10);
  const line = (x1, y1, x2, y2, name) => `<line class="${name}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  chart.setAttribute("viewBox", `0 0 ${w} ${h}`);
  chart.innerHTML =
    [-0.8, -0.4, 0, 0.4, 0.8].map(t => line(left, y(t), w, y(t), "grid") + `<text x="0" y="${y(t) + 5}">${t > 0 ? "+" : t < 0 ? "−" : ""}${Math.abs(t)}</text>`).join("") +
    [1940, 1960, 1980, 2000, 2020].map(t => `<text x="${x(t)}" y="${h - 4}" text-anchor="middle">${t}</text>`).join("") +
    `<rect class="mark" x="${x(split + 0.5) - 5}" y="0" width="10" height="${h - foot}"/>` +
    TEMPS.map((t, i) => `<circle cx="${x(years[i])}" cy="${y(t)}" r="${w < 500 ? 3 : 4.5}"><title>${years[i]}: ${t.toFixed(2)} °C</title></circle>`).join("") +
    line(x(FIRST), y(before.at(FIRST)), x(split), y(before.at(split)), "trend") +
    line(x(split + 1), y(after.at(split + 1)), x(2025), y(after.at(2025)), "trend");
}

// When the chart first comes into view, the split slides from 1950 to the best year, 1976
let touched = false;
function sweep() {
  const start = performance.now();
  (function step(now) {
    if (touched) return;
    const t = Math.min(Math.max((now - start) / 1800, 0), 1);
    slider.value = 1950 + 26 * (1 - (1 - t) ** 3);
    draw();
    if (t < 1) requestAnimationFrame(step);
  })(start);
}
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  new IntersectionObserver((seen, watcher) => {
    if (seen[0].isIntersecting) { watcher.disconnect(); if (!touched) sweep(); }
  }, { threshold: 0.6 }).observe(chart);
}

slider.addEventListener("pointerdown", () => touched = true);
slider.addEventListener("keydown", () => touched = true);
slider.addEventListener("input", draw);
new ResizeObserver(draw).observe(chart);
