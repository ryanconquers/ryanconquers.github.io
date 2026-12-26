/* The main screen: one day, one chart, and a player to move through time. */
"use strict";

const MEMBER_NAMES = { hmm: "HMM", bnn: "Bayesian net", chronos: "Chronos", timesfm: "TimesFM" };

/* Dates worth jumping to: changepoint alarms, and the first Risk-Off day after
   a month without one. Both use only what was known on the day. */
const EVENTS = (() => {
  const found = E.alarms.map(i => ({ i, text: "Break alarm" }));
  let last = -99;
  TOP_TODAY.forEach((k, i) => {
    if (k !== OFF) return;
    if (i - last > 21 && i > 21) found.push({ i, text: "Turned Risk-Off" });
    last = i;
  });
  return found.sort((a, b) => a.i - b.i);
})();

const ICON = {
  play: "M7 4.5v15l12-7.5z", stop: "M7 5h4v14H7zM13 5h4v14h-4z",
  back: "M18 5v14l-9-7zM6 5h2v14H6z", next: "M6 5v14l9-7zM16 5h2v14h-2z",
};
const icon = name => svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: ICON[name] }));

function buildMonitor(root) {
  const group = new Group({ from: START, to: END, cursor: dayOf("2020-03-12"), onCursor: i => { showDay(i); strip.drawCursor(); landscape.draw(); } });
  const alarmSet = new Set(E.alarms);

  /* ---- the main chart ---- */
  const price = new Pane(group, {
    title: "Nifty 50", kind: "bare", log: true, ticks: 4,
    range: (a, b) => { const [lo, hi] = extent(E.nifty, a, b); return [lo * .95, hi * 1.07]; },
    follow: i => E.nifty[i],
    paint(p) { p.glow(E.nifty); p.line(E.nifty, { width: 2 }); p.stress(E.nifty); },
  });
  const danger = new Pane(group, {
    title: "Chance of Risk-Off, 21-day average", levels: [0, 500, 1000], range: () => [0, 1000], format: v => `${v / 10}%`,
    read: i => percent(SMOOTH[OFF][i]), follow: i => SMOOTH[OFF][i], paint: p => p.danger(SMOOTH[OFF]),
  });
  const axis = new DateAxis(group);
  const landscape = buildLandscape(group);

  const vix = new Pane(group, {
    title: "India VIX", ticks: 3, range: (a, b) => { const [lo, hi] = extent(E.vix, a, b); return [lo * .85, hi * 1.08]; },
    read: i => number(E.vix[i], 1), follow: i => E.vix[i], paint: p => { p.glow(E.vix); p.line(E.vix, { width: 1.6 }); },
  });
  const change = new Pane(group, {
    title: "Chance of a break in the last 10 days", ticks: 2, levels: [0, .5, 1], range: () => [0, 1], format: v => `${v * 100}%`,
    read: i => E.change[i] == null ? "–" : `${Math.round(E.change[i] * 100)}%`, follow: i => E.change[i],
    paint(p) { p.area(E.change, { colour: INK2, alpha: .25 }); p.line(E.change, { colour: INK2, width: 1.2 }); p.level(.5); },
  });

  /* ---- the player ---- */
  let timer = null;
  const strip = buildStrip(group, () => stop());
  const playButton = el("button", { type: "button", class: "play", "aria-label": "Replay", onclick: () => replay() }, icon("play"));
  const date = el("input", { type: "date", "aria-label": "Date", min: isoDate(0), max: isoDate(LAST), onchange: e => { if (e.target.value) { stop(); group.pin(dayOf(e.target.value)); } } });
  const hide = el("button", { type: "button", class: "switch", role: "switch", "aria-checked": "false", onclick: () => blind(!group.hide) }, el("i"), "Hide the future");
  const player = el("div", { class: "player", role: "group", "aria-label": "Player" },
    el("button", { type: "button", "aria-label": "Last event", onclick: () => jump(-1) }, icon("back")), playButton,
    el("button", { type: "button", "aria-label": "Next event", onclick: () => jump(1) }, icon("next")),
    strip.node, date, hide);

  function blind(on) {
    group.hide = on; hide.setAttribute("aria-checked", on);
    group.cursor = group.pinned; group.draw(); group.point(group.pinned);
  }
  function stop() { clearInterval(timer); timer = null; playButton.replaceChildren(icon("play")); playButton.setAttribute("aria-label", "Replay"); }
  function replay() {
    if (timer) return stop();
    if (group.pinned >= END - 1) group.pinned = dayOf("2020-01-15");
    if (group.to - group.from > 260) { group.from = Math.max(0, group.pinned - 190); group.to = Math.min(LAST, group.from + 252); }
    blind(true); playButton.replaceChildren(icon("stop")); playButton.setAttribute("aria-label", "Pause");
    timer = setInterval(() => group.pinned >= LAST ? stop() : group.pin(group.pinned + 1), 110);
  }
  const step = n => { stop(); group.pin(group.pinned + n); };
  const jump = way => {
    const list = EVENTS.map(e => e.i), i = group.pinned;
    const go = way > 0 ? list.find(d => d > i) : list.findLast(d => d < i);
    if (go != null) { stop(); group.pin(go); }
  };

  const ranges = [["3M", "3 months", 63], ["1Y", "1 year", 252], ["2019–24", "2019 to 2024", "engine"], ["All", "All years", "all"]];
  const setRange = r => {
    if (r === "engine") group.window(START, END);
    else if (r === "all") group.window(0, LAST);
    else { const from = clamp(group.pinned - Math.round(r * .7), 0, LAST - r); group.window(from, from + r); }
    group.point(group.pinned);
  };
  const rangeButtons = ranges.map(([text, name, r]) => el("button", { type: "button", "aria-label": name, onclick: () => setRange(r) }, text));
  const marks = () => {
    const { from, to } = group;
    const on = from === START && to === END ? 2 : from === 0 && to === LAST ? 3 : to - from === 63 ? 0 : to - from === 252 ? 1 : -1;
    rangeButtons.forEach((b, n) => b.setAttribute("aria-pressed", n === on));
  };
  const plain = group.draw.bind(group);
  group.draw = () => { plain(); strip.draw(); landscape.draw(); marks(); };

  /* ---- readings for the chosen day ---- */
  const state = el("div", { class: "state" }), stats = el("dl", { class: "stats" }), ahead5 = el("aside", { class: "card ahead" });
  const votes = el("section", { class: "card" }), events = el("section", { class: "card" });
  const stat = (name, value, note) => el("div", {}, el("dt", {}, name), el("dd", {}, value), el("dd", { class: "small" }, note));

  function showDay(i) {
    const p0 = today(i), p5 = ahead(i), k0 = best(p0), k5 = p5 && best(p5);
    date.value = isoDate(i);
    root.style.setProperty("--regime", COLOUR[k0]);

    const sure = Math.round(p0[k0] / 10);
    state.replaceChildren(el("p", { class: "when" }, longDate(i)), el("h1", {}, REGIMES[k0]),
      el("p", { class: "say" }, `${sure}% sure today. `, p5 ? [`In five days, `, el("b", {}, REGIMES[k5]), ` at ${percent(p5[k5])}.`]
        : i < START ? "The models were still learning from these years." : "The five-day forecast was not run after 2024."));

    const move = i ? 100 * (E.nifty[i] / E.nifty[i - 1] - 1) : 0, record = calls(i);
    stats.replaceChildren(
      stat("Nifty 50", number(E.nifty[i], 0), `${signed(move, 2)}% on the day`),
      stat("India VIX", number(E.vix[i], 1), E.vix[i] > 25 ? "high" : E.vix[i] < 14 ? "low" : "normal"),
      stat("Chance of a break", E.change[i] == null ? "–" : `${Math.round(E.change[i] * 100)}%`, alarmSet.has(i) ? "alarm today" : "alarm above 50%"),
      ...record.length >= 20 ? [stat("Recent forecasts", `${record.filter(Boolean).length}/${record.length}`, "came true")] : []);

    ahead5.replaceChildren(el("h2", {}, "In five days"), ...p5 ? forecast(i, p5, k5) : [el("p", { class: "quiet" }, "No forecast for this day. The full engine covers 2019 to 2024.")]);
    votes.replaceChildren(el("h2", {}, "What each model says"), p5 ? votesTable(i, p5) : el("p", { class: "quiet" }, "No forecast for this day."));
    const past = EVENTS.filter(e => e.i <= i).slice(-6).reverse();
    events.replaceChildren(el("h2", {}, "Latest events"), el("ul", { class: "events" }, past.map(e => el("li", {},
      el("button", { type: "button", onclick: () => { stop(); group.pin(e.i); } }, el("span", {}, e.text), el("time", {}, longDate(e.i)))))));
  }

  /* Was each of the last 60 forecasts right? Only those whose five days are over. */
  function calls(i) {
    const due = [];
    for (let j = Math.max(START, i - E.horizon - 59); j <= Math.min(END, i - E.horizon); j++) due.push(best(ahead(j)) === outcome(j));
    return i > END + E.horizon ? [] : due;
  }

  function forecast(i, p5, k5) {
    const code = E.sets.ACI[i - E.setStart], known = !group.hide, k = outcome(i);
    const agree = Object.values(E.members).filter(m => best(at(m, i, START)) === k5).length;
    return [
      el("ul", { class: "odds" }, p5.map((v, j) => el("li", { class: j === k5 ? "is-top" : "" },
        el("span", {}, REGIMES[j]), el("b", {}, percent(v)), el("i", { class: "track" }, el("i", { style: `width:${v / 10}%;background:${COLOUR[j]}` }))))),
      el("dl", { class: "facts" },
        el("div", {}, el("dt", {}, "Models that agree"), el("dd", {}, `${agree} of 4`)),
        code == null ? null : el("div", {}, el("dt", {}, "Cannot rule out"), el("dd", {}, `${REGIMES.filter((_, j) => code >> j & 1).length} of 5`)),
        el("div", {}, el("dt", {}, "What happened"), el("dd", {}, known ? `${REGIMES[k]}, ${k === k5 ? "right" : "wrong"}` : "Hidden"))),
    ];
  }

  function votesTable(i, p5) {
    const row = (name, p, strong) => el("tr", { class: strong ? "is-top" : "" }, el("th", { scope: "row" }, name),
      p.map((v, k) => el("td", { class: "cell" }, el("i", { style: `background:${COLOUR[k]};opacity:${v / 1000 * .75}` }), el("span", {}, Math.round(v / 10)))));
    return el("table", { class: "votes" }, el("thead", {}, el("tr", {}, el("th", {}, "Percent"), SHORT.map(s => el("th", {}, s)))),
      el("tbody", {}, Object.entries(MEMBER_NAMES).map(([m, name]) => row(name, at(E.members[m], i, START))), row("Blend", p5, true)));
  }

  root.append(
    el("div", { class: "first" },
      el("div", { class: "hero" }, state, stats),
      el("div", { class: "main" },
        el("section", { class: "card chart" },
          el("header", {}, el("h2", {}, "Nifty 50"), el("p", { class: "quiet" }, "Red marks stress: Risk-Off above 50%"), el("div", { class: "pills" }, rangeButtons)),
          price.node, danger.node, axis.node),
        ahead5),
      player),
    el("section", { class: "card wide" }, el("header", {}, el("h2", {}, "Regime landscape"), el("p", { class: "quiet" }, "A ridge rises when that regime is likely. Drag to turn it.")), landscape.node),
    el("div", { class: "cols" }, el("section", { class: "card" }, vix.node), el("section", { class: "card" }, change.node), votes, events));
  marks(); showDay(group.pinned);

  return {
    group,
    keys: {
      ArrowLeft: e => step(e.shiftKey ? -21 : -1), ArrowRight: e => step(e.shiftKey ? 21 : 1),
      "[": () => jump(-1), "]": () => jump(1), h: () => blind(!group.hide), " ": () => replay(),
    },
    leave: stop,
    open(iso, extra) {
      if (/^\d{4}-\d\d-\d\d$/.test(iso || "")) group.pin(dayOf(iso));
      if (extra === "play" && !timer) replay();
    },
    place: () => isoDate(group.pinned),
  };
}

/* All years in one thin strip. Press or drag to move through time. */
function buildStrip(main, touched) {
  const canvas = el("canvas"), over = el("canvas"), node = el("div", { class: "strip" }, canvas, over);
  const x = i => i / LAST * node.clientWidth;
  const context = target => {
    const ratio = devicePixelRatio || 1; target.width = node.clientWidth * ratio; target.height = node.clientHeight * ratio;
    const c = target.getContext("2d"); c.setTransform(ratio, 0, 0, ratio, 0, 0); return c;
  };
  function draw() {
    const c = context(canvas), h = node.clientHeight; if (!h) return;
    const end = main.hide ? main.pinned : LAST, lo = Math.log(4400), hi = Math.log(28000);
    c.fillStyle = "#1d2330"; c.beginPath(); c.roundRect(x(main.from), 0, Math.max(6, x(main.to) - x(main.from)), h, 6); c.fill();
    c.beginPath(); for (let i = 0; i <= end; i += 3) c.lineTo(x(i), h - 5 - (Math.log(E.nifty[i]) - lo) / (hi - lo) * (h - 10));
    c.strokeStyle = INK3; c.lineWidth = 1.3; c.stroke();
    c.fillStyle = COLOUR[OFF]; for (const [a, b] of STRESS) if (a <= end) c.fillRect(x(a), h - 3, Math.max(1.5, x(Math.min(b, end)) - x(a)), 3);
    drawCursor();
  }
  function drawCursor() {
    const c = context(over); c.fillStyle = INK; c.beginPath(); c.roundRect(x(main.cursor) - 1.5, 0, 3, node.clientHeight, 1.5); c.fill();
  }
  const go = e => { const b = node.getBoundingClientRect(); main.pin(Math.round(clamp((e.clientX - b.left) / b.width, 0, 1) * LAST)); };
  let down = false;
  node.addEventListener("pointerdown", e => { down = true; touched(); node.setPointerCapture(e.pointerId); go(e); });
  node.addEventListener("pointermove", e => { if (down) go(e); });
  for (const end of ["pointerup", "pointercancel"]) node.addEventListener(end, () => { down = false; });
  new ResizeObserver(draw).observe(node);
  return { node, draw, drawCursor };
}
