/* The main screen: one date, everything the engine said that day. */
"use strict";

const MEMBER_NAMES = { hmm: "HMM", bnn: "Bayesian net", chronos: "Chronos", timesfm: "TimesFM" };

/* Dates worth jumping to: changepoint alarms, and the first Risk-Off day after
   a month without one. Both use only what was known on the day. */
const EVENTS = (() => {
  const found = E.alarms.map(i => ({ i, text: "Changepoint alarm" }));
  let last = -99;
  TOP_TODAY.forEach((k, i) => {
    if (k !== 4) return;
    if (i - last > 21 && i > 21) found.push({ i, text: "HMM turns Risk-Off" });
    last = i;
  });
  return found.sort((a, b) => a.i - b.i);
})();

function buildMonitor(root) {
  const group = new Group({ from: START, to: END, cursor: END, onCursor: i => { showDay(i); overview.drawCursor(); } });
  const alarmSet = new Set(E.alarms);

  /* ---- charts ---- */
  const price = new Pane(group, {
    title: "Nifty 50", kind: "tall", log: true, ticks: 4,
    range: (a, b) => { const [lo, hi] = extent(E.nifty, a, b); return [lo * .985, hi * 1.03]; },
    read: i => `${number(E.nifty[i], 1)}   ${i ? signed(100 * (E.nifty[i] / E.nifty[i - 1] - 1), 2) + "%" : ""}`,
    follow: i => E.nifty[i],
    paint(p) {
      p.line(E.nifty);
      const close = p.group.to - p.group.from < 900;
      E.alarms.forEach(i => p.mark(i, close ? "Alarm" : "", 10));
    },
  });
  const now = new Pane(group, {
    title: "Regime today", note: "HMM, stronger colour means higher probability", kind: "lanes",
    read: i => { const k = TOP_TODAY[i]; return [swatch(k), `${REGIMES[k]} ${percent(today(i)[k])}`]; },
    paint: p => p.lanes(E.hmm),
  });
  const next = new Pane(group, {
    title: "Regime in 5 days", note: "blend of four models", kind: "lanes",
    read: i => { const p = ahead(i); if (!p) return "not run on this day"; const k = best(p); return [swatch(k), `${REGIMES[k]} ${percent(p[k])}`]; },
    paint(p) {
      p.lanes(E.ensemble, START);
      p.empty("Training years, no forecasts", p.group.from, START);
      if (!group.hide) p.empty("Not run after 2024", END, p.group.to);
    },
  });
  const change = new Pane(group, {
    title: "Chance of a break", note: "changepoint in the last 10 days, alarm above 50%", ticks: 2, levels: [0, .5, 1],
    range: () => [0, 1], format: v => `${v * 100}%`,
    read: i => E.change[i] == null ? "–" : `${Math.round(E.change[i] * 100)}%`, follow: i => E.change[i],
    paint(p) { p.area(E.change, { colour: INK2, alpha: .3 }); p.line(E.change, { colour: INK2, width: 1 }); p.level(.5); },
  });
  const vix = new Pane(group, {
    title: "India VIX", ticks: 4, range: (a, b) => { const [lo, hi] = extent(E.vix, a, b); return [lo * .9, hi * 1.05]; },
    read: i => number(E.vix[i], 1), follow: i => E.vix[i], paint: p => p.line(E.vix, { colour: INK2, width: 1.2 }),
  });
  const axis = new DateAxis(group);

  const overview = buildOverview(group);
  const plain = group.draw.bind(group);
  group.draw = () => { plain(); overview.draw(); marks(); };

  /* ---- controls ---- */
  const ranges = [["3 months", 63], ["1 year", 252], ["2019 to 2024", "engine"], ["All years", "all"]];
  const setRange = r => {
    if (r === "engine") group.window(START, END);
    else if (r === "all") group.window(0, LAST);
    else { const from = clamp(group.pinned - Math.round(r * .7), 0, LAST - r); group.window(from, from + r); }
    group.point(group.pinned);
  };
  const rangeButtons = ranges.map(([text, r]) => el("button", { type: "button", onclick: () => setRange(r) }, text));
  const marks = () => {
    const { from, to } = group;
    const on = from === START && to === END ? 2 : from === 0 && to === LAST ? 3 : to - from === 63 ? 0 : to - from === 252 ? 1 : -1;
    rangeButtons.forEach((b, n) => b.setAttribute("aria-pressed", n === on));
  };

  let timer = null;
  const play = el("button", { type: "button", class: "play", onclick: () => replay() }, "Replay");
  const hide = el("button", { type: "button", "aria-pressed": "false", onclick: () => blind(!group.hide) }, "Hide the future");
  function blind(on) {
    group.hide = on; hide.setAttribute("aria-pressed", on);
    group.cursor = group.pinned; group.draw(); group.point(group.pinned);
  }
  function stop() { clearInterval(timer); timer = null; play.textContent = "Replay"; }
  function replay() {
    if (timer) return stop();
    if (group.pinned >= END - 1) group.pinned = dayOf("2020-01-15");
    if (group.to - group.from > 260) { group.from = Math.max(0, group.pinned - 190); group.to = Math.min(LAST, group.from + 252); }
    blind(true); play.textContent = "Stop";
    timer = setInterval(() => group.pinned >= LAST ? stop() : group.pin(group.pinned + 1), 110);
  }
  const step = n => { stop(); group.pin(group.pinned + n); };
  const jump = way => {
    const list = EVENTS.map(e => e.i), i = group.pinned;
    const go = way > 0 ? list.find(d => d > i) : list.findLast(d => d < i);
    if (go != null) { stop(); group.pin(go); }
  };

  const date = el("input", { type: "date", "aria-label": "Date", min: isoDate(0), max: isoDate(LAST), onchange: e => { if (e.target.value) { stop(); group.pin(dayOf(e.target.value)); } } });
  const controls = el("div", { class: "controls" },
    el("div", { class: "set" },
      el("button", { type: "button", "aria-label": "One day back", onclick: () => step(-1) }, "‹"), date,
      el("button", { type: "button", "aria-label": "One day forward", onclick: () => step(1) }, "›")),
    el("div", { class: "set" },
      el("button", { type: "button", onclick: () => jump(-1) }, "Last event"),
      el("button", { type: "button", onclick: () => jump(1) }, "Next event")),
    el("div", { class: "set" }, rangeButtons),
    el("div", { class: "set end" }, hide, play));

  /* ---- the panel for one day ---- */
  const reading = el("p", { class: "reading", "aria-live": "off" });
  const side = el("aside", { class: "side", "aria-label": "Readings for the chosen day" });

  const bar = (k, p) => el("td", { class: "bar" }, p == null ? "–" : [
    el("span", { class: "track" }, el("i", { style: `width:${p / 10}%;background:${COLOUR[k]}` })), el("b", {}, percent(p))]);

  function showDay(i) {
    const p0 = today(i), p5 = ahead(i), k0 = best(p0);
    reading.replaceChildren(...sentence(i, p0, p5));
    date.value = isoDate(i);

    const table = el("table", { class: "ladder" },
      el("thead", {}, el("tr", {}, el("th", {}, "Regime"), el("th", {}, "Today"), el("th", {}, "In 5 days"))),
      el("tbody", {}, REGIMES.map((_, k) => el("tr", { class: k === k0 ? "is-top" : "" },
        el("th", { scope: "row" }, regimeName(k)), bar(k, p0[k]), bar(k, p5 && p5[k])))));

    side.replaceChildren(
      el("section", {}, table),
      ...[membersTable(i, p5), setBox(i), outcomeBox(i, p5), eventsBox(i)].filter(Boolean));
  }

  function sentence(i, p0, p5) {
    const k0 = best(p0), out = [el("strong", {}, regimeName(k0)), ` today, ${percent(p0[k0])} sure. `];
    if (!p5) return [...out, el("span", { class: "quiet" }, i < START ? "The model was still learning from these years." : "The five-day blend was not run after 2024.")];
    const k5 = best(p5), sure = p5[k5];
    out.push("In five days: ", el("strong", {}, regimeName(k5)), `, ${percent(sure)}. `);
    const votes = Object.values(E.members).filter(m => best(at(m, i, START)) === k5).length;
    const mood = alarmSet.has(i) ? "Changepoint alarm today." :
      sure < 400 ? "Low conviction. Treat it as a guess." :
      votes === 4 ? "All four models agree." : `${votes} of 4 models agree.`;
    out.push(el("span", { class: "quiet" }, mood));
    return out;
  }

  function membersTable(i, p5) {
    if (!p5) return null;
    const row = (name, p, strong) => el("tr", { class: strong ? "is-top" : "" }, el("th", { scope: "row" }, name),
      p.map((v, k) => el("td", { class: k === best(p) ? "cell lead" : "cell" },
        el("i", { style: `background:${COLOUR[k]};opacity:${v / 1000 * .55}` }), el("span", {}, Math.round(v / 10)))));
    return el("section", {}, el("h3", {}, "What each model says about day 5", el("small", {}, "%")),
      el("table", { class: "votes" }, el("thead", {}, el("tr", {}, el("th", {}, ""), SHORT.map(s => el("th", {}, s)))),
        el("tbody", {}, Object.entries(MEMBER_NAMES).map(([m, name]) => row(name, at(E.members[m], i, START))), row("Blend", p5, true))));
  }

  function setBox(i) {
    const code = E.sets.ACI[i - E.setStart];
    if (code == null) return null;
    const inside = REGIMES.map((_, k) => k).filter(k => code >> k & 1);
    return el("section", {}, el("h3", {}, "Regimes it cannot rule out", el("small", {}, "90% set")),
      el("p", { class: "chips" }, inside.map(regimeName)));
  }

  /* How the call turned out. When the future is hidden it stays unknown. */
  function outcomeBox(i, p5) {
    if (!p5) return null;
    const known = !group.hide, k = outcome(i), hit = k === best(p5);
    const due = []; for (let j = Math.max(START, i - E.horizon - 59); j <= i - E.horizon; j++) due.push(best(ahead(j)) === outcome(j));
    const right = due.filter(Boolean).length;
    return el("section", {}, el("h3", {}, "How the call turned out"),
      el("p", {}, known ? [regimeName(k), el("span", { class: "quiet" }, hit ? "  The call was right." : "  The call was wrong.")]
        : el("span", { class: "quiet" }, "Not known until five days later.")),
      due.length < 5 ? null : [el("p", { class: "quiet" }, `Last ${due.length} calls that came due: ${right} right`),
        el("div", { class: "ticks", "aria-hidden": "true" }, due.map(h => el("i", { class: h ? "hit" : "" })))]);
  }

  function eventsBox(i) {
    const past = EVENTS.filter(e => e.i <= i).slice(-5).reverse();
    return past.length ? el("section", {}, el("h3", {}, "Latest events"),
      el("ul", { class: "events" }, past.map(e => el("li", {}, el("button", { type: "button", onclick: () => { stop(); group.pin(e.i); } },
        el("time", {}, longDate(e.i)), e.text))))) : null;
  }

  root.append(reading, controls,
    el("div", { class: "desk" },
      el("div", { class: "stack" }, price.node, now.node, next.node, change.node, vix.node, axis.node, overview.node), side));
  root.classList.add("monitor");
  marks(); showDay(group.pinned);

  return {
    group,
    keys: {
      ArrowLeft: e => step(e.shiftKey ? -21 : -1), ArrowRight: e => step(e.shiftKey ? 21 : 1),
      "[": () => jump(-1), "]": () => jump(1), h: () => blind(!group.hide), " ": () => replay(),
    },
    leave: stop,
    open: iso => { if (/^\d{4}-\d\d-\d\d$/.test(iso || "")) group.pin(dayOf(iso)); },
    place: () => isoDate(group.pinned),
  };
}

/* The strip at the bottom: all years, with a window you can drag or resize. */
function buildOverview(main) {
  const full = new Group({ from: 0, to: LAST, cursor: 0 });
  const strip = new Pane(full, {
    title: "All years", kind: "overview", log: true, levels: [], range: () => extent(E.nifty, 0, LAST),
    paint(p) {
      full.hide = main.hide; full.pinned = main.pinned;
      p.line(E.nifty, { colour: INK3, width: 1 });
      const c = p.ctx, a = p.x(main.from), b = p.x(main.to);
      c.fillStyle = INK; c.globalAlpha = .08; c.fillRect(a, 0, b - a, p.h); c.globalAlpha = 1;
      c.fillRect(a, 0, 2, p.h); c.fillRect(b - 2, 0, 2, p.h);
      c.fillStyle = INK3; c.textBaseline = "top"; c.fillText("Training years", 6, 5);
      c.fillRect(p.x(E.trainEnd), 0, 1, p.h);
    },
  });
  strip.drawCursor = function () {
    const c = this.size(this.over); if (this.w < 60) return;
    c.fillStyle = INK; c.globalAlpha = .75; c.fillRect(Math.round(this.x(main.cursor)), 0, 1, this.h);
  };
  strip.plot.replaceWith(strip.plot = strip.plot.cloneNode(false));   // drop the usual cursor handling
  strip.plot.append(strip.base, strip.over);
  new ResizeObserver(() => strip.draw()).observe(strip.plot);
  let grab = null;
  const day = e => { const b = strip.plot.getBoundingClientRect(); return Math.round((e.clientX - b.left) / (b.width - GUTTER) * LAST); };
  strip.plot.addEventListener("pointerdown", e => {
    const d = day(e), near = LAST * 10 / strip.plot.clientWidth;
    const what = Math.abs(d - main.from) < near ? "from" : Math.abs(d - main.to) < near ? "to" : "move";
    if (what === "move" && (d < main.from || d > main.to)) { const half = (main.to - main.from) >> 1, from = clamp(d - half, 0, LAST - 2 * half); main.window(from, from + 2 * half); }
    grab = { what, d, from: main.from, to: main.to }; strip.plot.setPointerCapture(e.pointerId);
  });
  strip.plot.addEventListener("pointermove", e => {
    if (!grab) return;
    const shift = day(e) - grab.d, span = grab.to - grab.from;
    if (grab.what === "from") main.window(Math.min(grab.from + shift, grab.to - 20), grab.to);
    else if (grab.what === "to") main.window(grab.from, Math.max(grab.to + shift, grab.from + 20));
    else { const from = clamp(grab.from + shift, 0, LAST - span); main.window(from, from + span); }
  });
  for (const end of ["pointerup", "pointercancel"]) strip.plot.addEventListener(end, () => { grab = null; });
  return strip;
}
