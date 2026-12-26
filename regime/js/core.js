/* The data, plus small helpers every other file uses.
   Days are plain numbers: day 0 is the first day the HMM read. */
"use strict";

const E = window.ENGINE;
const REGIMES = E.regimes;
const SHORT = ["On", "Late", "Trans", "Post", "Off"];
const OFF = 4;                                      // Risk-Off, the regime that matters most
const COLOUR = ["#12a594", "#4a8df0", "#c060d0", "#d08a20", "#f0435a"];
const INK = "#f2f4f8", INK2 = "#a3abba", INK3 = "#7d8698", LINE = "#222835", PAPER = "#131720";

const DAYS = E.days.map(d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6))));
const LAST = DAYS.length - 1;
const START = E.start;                              // first day of the full engine
const END = START + E.ensemble[0].length - 1;       // last day of the full engine

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const longDate = i => `${DAYS[i].getUTCDate()} ${MONTHS[DAYS[i].getUTCMonth()]} ${DAYS[i].getUTCFullYear()}`;
const isoDate = i => DAYS[i].toISOString().slice(0, 10);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* The last trading day on or before a date such as "2020-03-12". */
function dayOf(iso) {
  const key = iso.replaceAll("-", "");
  let lo = 0, hi = LAST;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (E.days[mid] <= key) lo = mid; else hi = mid - 1;
  }
  return lo;
}

const number = (v, digits = 0) => v == null ? "–" :
  v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("-", "−");
const signed = (v, digits = 1) => v == null ? "–" : (v > 0 ? "+" : "") + number(v, digits);
const percent = perMille => `${Math.round(perMille / 10)}%`;

/* Five probabilities (out of 1000) for one day, or null outside the data. */
const at = (table, i, offset = 0) =>
  i - offset < 0 || i - offset >= table[0].length ? null : table.map(row => row[i - offset]);
const best = p => p.indexOf(Math.max(...p));

const today = i => at(E.hmm, i);                    // regime now, from the HMM
const ahead = i => at(E.ensemble, i, START);        // regime in five days, from the blend
const TOP_TODAY = DAYS.map((_, i) => best(today(i)));

/* Each day as the average of itself and the days before it. The daily reading
   jumps around, so charts use this. It never looks ahead. */
function trailing(table, days) {
  return table.map(row => {
    let sum = 0;
    return row.map((v, i) => { sum += v - (i >= days ? row[i - days] : 0); return sum / Math.min(i + 1, days); });
  });
}
const SMOOTH = trailing(E.hmm, 21);

/* Stretches where Risk-Off was the likeliest regime on that average: [first, last] */
const STRESS = (() => {
  const out = [];
  DAYS.forEach((_, i) => {
    if (SMOOTH[OFF][i] < 500) return;
    const last = out[out.length - 1];
    if (last && last[1] === i - 1) last[1] = i; else out.push([i, i]);
  });
  return out;
})();

/* The regime that really followed, once five days have passed. */
const outcome = i => i + E.horizon <= LAST ? TOP_TODAY[i + E.horizon] : null;

/* Build one element: el("p", {class: "x"}, "text", child, ...) */
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (value != null && value !== false) node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter(c => c != null));
  return node;
}

const swatch = k => el("i", { class: "swatch", style: `background:${COLOUR[k]}` });
const regimeName = k => el("span", { class: "regime" }, swatch(k), REGIMES[k]);
