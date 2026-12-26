/* The five regimes as five mountain ranges, drawn in perspective.
   Along the front runs time. The height is the probability. */
"use strict";

function buildLandscape(group) {
  const canvas = el("canvas", { role: "img", "aria-label": "Five ridges, one for each regime. A ridge rises when that regime is likely." });
  const plot = el("div", { class: "scene" }, canvas);
  const POINTS = 220;
  let turn = -.11, tilt = .55, drag = null, touched = false;

  function draw() {
    const ratio = devicePixelRatio || 1, w = plot.clientWidth, h = plot.clientHeight;
    if (!w) return;
    canvas.width = w * ratio; canvas.height = h * ratio;
    const c = canvas.getContext("2d"); c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.font = "13px Geist, sans-serif"; c.lineJoin = "round";
    const { from, to, edge } = group, small = w < 600, size = h * (small ? .5 : .62), stretch = w * (small ? .33 : .345) / size;
    const sin = Math.sin(turn), cos = Math.cos(turn), st = Math.sin(tilt), ct = Math.cos(tilt);
    /* x and z run from -1 to 1 on the floor, y is the height from 0 to 1 */
    const place = (x, y, z) => {
      x *= stretch; z *= .9;
      const a = x * cos - z * sin, b = x * sin + z * cos, depth = 3.4 / (3.4 + b * ct - y * .3);
      return [w / 2 + a * size * depth, h * .49 - b * st * size * depth - y * size * .62 * ct * depth];
    };
    const row = k => (k - 2) / 2.2 * -1;             // Risk-On at the back, Risk-Off in front
    const last = clamp((edge - from) / (to - from), 0, 1);
    const day = n => from + (to - from) * n / (POINTS - 1);
    const height = (k, n) => {
      const a = Math.floor(day(n)), b = Math.max(a + 1, Math.floor(day(n + 1)));
      let sum = 0; for (let i = a; i < b; i++) sum += SMOOTH[k][Math.min(i, LAST)];
      return sum / (b - a) / 1000;
    };
    const path = (list, close) => { c.beginPath(); list.forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y)); if (close) c.closePath(); };

    c.strokeStyle = LINE; c.lineWidth = 1;
    for (const { i, text } of dateTicks(group, w * .7)) {
      const x = (i - from) / (to - from) * 2 - 1;
      path([place(x, 0, -1.05), place(x, 0, 1.05)]); c.stroke();
      const [tx, ty] = place(x, 0, -1.1); c.fillStyle = INK3; c.textAlign = "center"; c.fillText(text, tx, Math.min(ty + 12, h - 6));
    }
    for (let k = 0; k < 5; k++) {
      const z = row(k), stop = Math.max(1, Math.round((POINTS - 1) * last)), ridge = [], base = [];
      for (let n = 0; n <= stop; n++) { const x = n / (POINTS - 1) * 2 - 1; ridge.push(place(x, height(k, n), z)); base.push(place(x, 0, z)); }
      const ys = ridge.map(p => p[1]), fade = c.createLinearGradient(0, Math.min(...ys), 0, Math.max(...base.map(p => p[1])));
      fade.addColorStop(0, COLOUR[k] + "d8"); fade.addColorStop(1, COLOUR[k] + "18");
      path([...ridge, ...base.reverse()], true);
      c.fillStyle = PAPER; c.globalAlpha = .55; c.fill(); c.globalAlpha = 1; c.fillStyle = fade; c.fill();
      path(ridge); c.strokeStyle = COLOUR[k]; c.lineWidth = 1.8; c.stroke();
    }
    c.textAlign = "left"; c.fillStyle = INK2;
    REGIMES.forEach((name, k) => { const [x, y] = place(1.02, 0, row(k)); c.fillText(small ? SHORT[k] : name, x + 6, y + 2); });
    if (group.cursor >= from && group.cursor <= to) {
      const x = (group.cursor - from) / (to - from) * 2 - 1;
      const slice = REGIMES.map((_, k) => place(x, SMOOTH[k][group.cursor] / 1000, row(k)));
      path([place(x, 0, -1.05), place(x, 0, 1.05)]); c.strokeStyle = INK; c.globalAlpha = .7; c.stroke(); c.globalAlpha = 1;
      slice.forEach(([px, py]) => { c.beginPath(); c.arc(px, py, 4, 0, 7); c.fillStyle = INK; c.fill(); });
    }
    c.textAlign = "left";
  }

  plot.addEventListener("pointerdown", e => { touched = true; drag = [e.clientX, e.clientY, turn, tilt]; plot.setPointerCapture(e.pointerId); });
  plot.addEventListener("pointermove", e => {
    if (!drag) return;
    turn = clamp(drag[2] + (e.clientX - drag[0]) / 400, -1.1, 1.1);
    tilt = clamp(drag[3] + (e.clientY - drag[1]) / 400, .2, 1);
    draw();
  });
  for (const end of ["pointerup", "pointercancel"]) plot.addEventListener(end, () => { drag = null; });
  new ResizeObserver(draw).observe(plot);
  /* A slow turn from side to side, until someone takes hold of it. */
  const sway = time => { if (!touched) { turn = -.05 + .13 * Math.sin(time / 3800); draw(); } };
  return { node: plot, draw, sway };
}
