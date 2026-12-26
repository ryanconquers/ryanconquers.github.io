/* Time charts. A Group holds a window of days and one cursor. Every Pane in the
   group draws the same window, so one date lines up across all of them. */
"use strict";

const GUTTER = 50;                                  // room for the scale on the right

class Group {
  constructor({ from, to, cursor, min = 0, max = LAST, onCursor = () => {} }) {
    Object.assign(this, { from, to, min, max, onCursor });
    this.pinned = this.cursor = cursor;
    this.hide = false;                              // true: draw nothing after the cursor
    this.panes = [];
  }
  add(pane) { this.panes.push(pane); return pane; }

  /* Last day that may be drawn. */
  get edge() { return this.hide ? Math.min(this.to, this.pinned) : this.to; }

  pin(day) {
    this.pinned = clamp(day, this.min, this.max);
    const span = this.to - this.from;
    if (this.pinned > this.to || this.pinned < this.from) {
      const from = clamp(this.pinned - Math.round(span * .8), this.min, Math.max(this.min, this.max - span));
      this.from = from; this.to = Math.min(this.max, from + span);
      this.point(this.pinned); this.draw(); return;
    }
    this.point(this.pinned);
    if (this.hide) this.draw();
  }
  /* Show a day without keeping it. */
  point(day) {
    this.cursor = clamp(day, this.min, this.hide ? this.pinned : this.max);
    this.panes.forEach(p => p.drawCursor());
    this.onCursor(this.cursor);
  }
  window(from, to) {
    this.from = clamp(from, this.min, this.max - 5);
    this.to = clamp(to, this.from + 5, this.max);
    this.draw();
  }
  draw() { this.panes.forEach(p => p.draw()); }
}

class Pane {
  /* options: title, note, paint(pen), range(from, to), ticks, format(v), read(i), log */
  constructor(group, options) {
    this.group = group;
    Object.assign(this, { format: v => number(v), ticks: 3 }, options);
    this.base = el("canvas"); this.over = el("canvas", { "aria-hidden": "true" });
    this.value = el("span", { class: "pane-value" });
    this.plot = el("div", { class: "plot" }, this.base, this.over);
    this.base.setAttribute("role", "img");
    this.base.setAttribute("aria-label", `${this.title}. ${this.note || ""}`);
    this.node = el("section", { class: `pane ${this.kind || ""}` },
      el("header", {}, el("h3", {}, this.title), this.value,
        this.note ? el("span", { class: "pane-note" }, this.note) : null), this.plot);
    this.listen();
    new ResizeObserver(() => this.draw()).observe(this.plot);
    group.add(this);
  }

  listen() {
    const day = event => {
      const box = this.plot.getBoundingClientRect(), g = this.group;
      const share = (event.clientX - box.left) / (box.width - GUTTER);
      return Math.round(g.from + clamp(share, 0, 1) * (g.to - g.from));
    };
    let down = false;
    this.plot.addEventListener("pointerdown", e => { down = true; this.plot.setPointerCapture(e.pointerId); this.group.pin(day(e)); });
    this.plot.addEventListener("pointermove", e => down ? this.group.pin(day(e)) : e.pointerType === "mouse" && this.group.point(day(e)));
    this.plot.addEventListener("pointerup", () => { down = false; });
    this.plot.addEventListener("pointercancel", () => { down = false; });
    this.plot.addEventListener("pointerleave", () => { if (!down) this.group.point(this.group.pinned); });
  }

  size(canvas) {
    const ratio = window.devicePixelRatio || 1;
    this.w = this.plot.clientWidth; this.h = this.plot.clientHeight;
    canvas.width = Math.round(this.w * ratio); canvas.height = Math.round(this.h * ratio);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.font = '11px "Plex Condensed", sans-serif';
    return ctx;
  }

  x(i) { return (i - this.group.from) / (this.group.to - this.group.from) * (this.w - GUTTER); }
  y(v) {
    const f = this.log ? Math.log : a => a;
    return this.h - 5 - (f(v) - f(this.lo)) / (f(this.hi) - f(this.lo)) * (this.h - 12);
  }

  draw() {
    const c = this.ctx = this.size(this.base);
    if (this.w < 60 || this.h < 8) return;
    const { from, edge } = this.group;
    if (this.range) {
      [this.lo, this.hi] = this.range(from, edge);
      if (this.lo === this.hi) this.hi += 1;
    }
    for (const { i } of dateTicks(this.group, this.w - GUTTER)) {
      c.fillStyle = LINE; c.fillRect(Math.round(this.x(i)), 0, 1, this.h);
    }
    if (this.range) for (const v of this.levels || niceTicks(this.lo, this.hi, this.ticks)) {
      const y = Math.round(this.y(v));
      c.fillStyle = LINE; c.fillRect(0, y, this.w - GUTTER, 1);
      c.fillStyle = INK3; c.textBaseline = "middle"; c.fillText(this.format(v), this.w - GUTTER + 6, clamp(y, 7, this.h - 7));
    }
    this.paint(this);
    this.drawCursor();
  }

  drawCursor() {
    const c = this.size(this.over), i = this.group.cursor;
    if (this.read) this.value.replaceChildren(...[this.read(i) ?? "–"].flat());
    if (i < this.group.from || i > this.group.to) return;
    const x = Math.round(this.x(i));
    c.fillStyle = INK; c.globalAlpha = .75; c.fillRect(x, 0, 1, this.h); c.globalAlpha = 1;
    const v = this.follow ? this.follow(i) : null;
    if (v != null && this.range) {
      const y = this.y(v);
      c.beginPath(); c.arc(x + .5, y, 3.5, 0, 7); c.fillStyle = INK; c.fill();
      c.lineWidth = 2; c.strokeStyle = PAPER; c.stroke();
    }
  }

  /* ---- things a pane can draw ---- */
  line(values, { offset = 0, colour = INK, width = 1.5, dash = [], step = false } = {}) {
    const c = this.ctx, { from, edge } = this.group;
    c.beginPath(); let pen = false, last = 0;
    for (let i = Math.max(from, offset); i <= Math.min(edge, offset + values.length - 1); i++) {
      const v = values[i - offset];
      if (v == null) { if (!step) pen = false; continue; }
      const x = this.x(i), y = this.y(v);
      if (pen && step) c.lineTo(x, last);
      if (pen) c.lineTo(x, y); else c.moveTo(x, y);
      pen = true; last = y;
    }
    c.setLineDash(dash); c.lineWidth = width; c.lineJoin = "round"; c.strokeStyle = colour; c.stroke(); c.setLineDash([]);
  }
  area(values, { offset = 0, floor = 0, colour = INK3, alpha = .35 } = {}) {
    const c = this.ctx, { from, edge } = this.group, zero = this.y(floor);
    const a = Math.max(from, offset), b = Math.min(edge, offset + values.length - 1);
    if (b < a) return;
    c.beginPath(); c.moveTo(this.x(a), zero);
    for (let i = a; i <= b; i++) c.lineTo(this.x(i), this.y(values[i - offset] ?? floor));
    c.lineTo(this.x(b), zero); c.closePath();
    c.globalAlpha = alpha; c.fillStyle = colour; c.fill(); c.globalAlpha = 1;
  }
  between(low, high, { colour = INK3, alpha = .35, at: dayAt = i => i } = {}) {
    const c = this.ctx, { from, edge } = this.group, days = low.map((_, n) => dayAt(n));
    const keep = days.map((_, n) => n).filter(n => days[n] >= from && days[n] <= edge);
    if (!keep.length) return;
    c.beginPath();
    keep.forEach((n, k) => c[k ? "lineTo" : "moveTo"](this.x(days[n]), this.y(high[n])));
    keep.reverse().forEach(n => c.lineTo(this.x(days[n]), this.y(low[n])));
    c.closePath(); c.globalAlpha = alpha; c.fillStyle = colour; c.fill(); c.globalAlpha = 1;
  }
  /* Five lanes, one for each regime. The stronger the colour, the higher the
     probability, so the lane you see is the regime and the strength is the belief. */
  lanes(table, offset = 0) {
    const c = this.ctx, { from, to, edge } = this.group, room = this.w - GUTTER, tall = this.h / 5;
    const a = Math.max(from, offset), b = Math.min(edge, offset + table[0].length - 1);
    const wide = room / (to - from), pixel = Math.max(1, wide);
    c.textBaseline = "middle";
    for (let k = 0; k < 5; k++) {
      c.fillStyle = INK3; c.fillText(SHORT[k], room + 6, (k + .5) * tall + .5);
      c.fillStyle = LINE; c.fillRect(0, Math.round((k + 1) * tall) - 1, room, 1);
      c.fillStyle = COLOUR[k];
      const y = Math.round(k * tall) + 1, h = Math.round((k + 1) * tall) - y - 2;
      if (wide >= 1) {
        for (let i = a; i <= b; i++) {
          c.globalAlpha = table[k][i - offset] / 1000;
          const x = Math.max(0, this.x(i) - wide / 2);
          c.fillRect(x, y, Math.min(pixel + .3, room - x), h);
        }
      } else {                                       // many days in one pixel: use their average
        for (let x = Math.floor(this.x(a)); x <= this.x(b); x++) {
          const i0 = clamp(Math.floor(from + x / wide), a, b), i1 = clamp(Math.floor(from + (x + 1) / wide), i0 + 1, b + 1);
          let sum = 0; for (let i = i0; i < i1; i++) sum += table[k][i - offset];
          c.globalAlpha = sum / (i1 - i0) / 1000; c.fillRect(x, y, 1, h);
        }
      }
      c.globalAlpha = 1;
    }
  }
  level(v, dash = [3, 3]) {
    const c = this.ctx; c.beginPath(); c.setLineDash(dash); c.strokeStyle = INK3; c.lineWidth = 1;
    c.moveTo(0, this.y(v)); c.lineTo(this.w - GUTTER, this.y(v)); c.stroke(); c.setLineDash([]);
  }
  mark(i, text, y = 9) {
    if (i < this.group.from || i > this.group.edge) return;
    const c = this.ctx, x = this.x(i), flip = x > this.w - GUTTER - 90;
    c.fillStyle = INK; c.beginPath(); c.moveTo(x - 4, y - 5); c.lineTo(x + 4, y - 5); c.lineTo(x, y + 2); c.fill();
    if (text) { c.fillStyle = INK2; c.textBaseline = "middle"; c.textAlign = flip ? "right" : "left"; c.fillText(text, x + (flip ? -8 : 8), y - 1); c.textAlign = "left"; }
  }
  /* Say why there is nothing to see. */
  empty(text, a, b) {
    const x0 = this.x(Math.max(a, this.group.from)), x1 = this.x(Math.min(b, this.group.to)), c = this.ctx;
    if (x1 - x0 < c.measureText(text).width + 20) return;
    c.fillStyle = INK3; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, (x0 + x1) / 2, this.h / 2); c.textAlign = "left";
  }
}

/* The date scale, drawn once under a stack of panes. */
class DateAxis extends Pane {
  constructor(group) { super(group, { title: "Dates", kind: "axis", paint: () => {} }); }
  draw() {
    const c = this.ctx = this.size(this.base);
    if (this.w < 60) return;
    c.fillStyle = INK3; c.textBaseline = "middle";
    let free = 0;
    for (const { i, text } of dateTicks(this.group, this.w - GUTTER)) {
      const x = this.x(i) + 4;
      if (x < free || x + c.measureText(text).width > this.w - GUTTER + 20) continue;
      c.fillText(text, x, this.h / 2); free = x + c.measureText(text).width + 10;
    }
    this.drawCursor();
  }
  drawCursor() {
    const c = this.size(this.over), i = this.group.cursor;
    if (i < this.group.from || i > this.group.to || this.w < 60) return;
    const text = longDate(i), w = c.measureText(text).width + 12, x = clamp(this.x(i) - w / 2, 0, this.w - w);
    c.fillStyle = PAPER; c.fillRect(x - 26, 0, w + 52, this.h);   // cover any year label underneath
    c.fillStyle = INK; c.fillRect(x, 0, w, this.h); c.fillStyle = PAPER; c.textBaseline = "middle"; c.fillText(text, x + 6, this.h / 2 + .5);
  }
}

function extent(values, from, to, offset = 0) {
  let lo = Infinity, hi = -Infinity;
  for (let i = Math.max(from, offset); i <= Math.min(to, offset + values.length - 1); i++) {
    const v = values[i - offset]; if (v == null) continue;
    if (v < lo) lo = v; if (v > hi) hi = v;
  }
  return lo === Infinity ? [1, 2] : [lo, hi];
}

function niceTicks(lo, hi, count) {
  const raw = (hi - lo) / count, size = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * size).find(s => s >= raw) || raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

/* First trading day of each year, quarter, month or week, whichever fits. */
function dateTicks({ from, to }, width) {
  const span = to - from, out = [];
  const room = days => days / span * width > 46;
  const unit = room(5) ? "week" : room(21) ? "month" : room(63) ? "quarter" : "year";
  for (let i = from + 1; i <= to; i++) {
    const d = DAYS[i], p = DAYS[i - 1], m = d.getUTCMonth(), newMonth = m !== p.getUTCMonth();
    const newYear = d.getUTCFullYear() !== p.getUTCFullYear();
    if (newYear) out.push({ i, text: String(d.getUTCFullYear()) });
    else if (unit === "week" ? d.getUTCDay() < p.getUTCDay() : newMonth && (unit === "month" || unit === "quarter" && m % 3 === 0))
      out.push({ i, text: unit === "week" ? `${d.getUTCDate()} ${MONTHS[m]}` : MONTHS[m] });
  }
  return out;
}
