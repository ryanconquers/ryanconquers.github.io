/* The four study screens and the method page. Colour only ever means a regime,
   so strategies and models are told apart by line style and labels instead. */
"use strict";

const SVG = "http://www.w3.org/2000/svg";
function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children.flat());
  return node;
}

const finding = (title, text) => el("header", { class: "finding" }, el("h2", {}, title), el("p", {}, text));
const box = (title, note, ...content) => el("section", { class: "box" }, el("h3", {}, title), note ? el("p", { class: "note" }, note) : null, ...content);
const share = v => `${(100 * v).toFixed(1)}%`;

/* A plain table. The first cell of each row is its heading. */
function grid(head, rows, { mark = -1, pick } = {}) {
  return el("div", { class: "scroll" }, el("table", { class: "grid" },
    el("thead", {}, el("tr", {}, head.map(h => el("th", { scope: "col" }, h)))),
    el("tbody", {}, rows.map((row, n) => el("tr", { class: n === mark ? "is-top" : "" },
      el("th", { scope: "row" }, pick ? el("button", { type: "button", "aria-pressed": String(n === mark), onclick: () => pick(n) }, row[0]) : row[0]),
      row.slice(1).map(c => c instanceof Node && c.tagName === "TD" ? c : el("td", {}, c)))))));
}

/* A cell shaded by its size, in the colour of its regime. */
const shade = (k, v, text) => el("td", { class: "cell" }, el("i", { style: `background:${COLOUR[k]};opacity:${v * .6}` }), el("span", {}, text));

/* ================================================================ models */
function buildModels(root) {
  const s = E.scores, order = ["ensemble", "timesfm", "hmm", "bnn", "chronos"];
  const names = { ...MEMBER_NAMES, ensemble: "Blend" };
  const edge = 100 * (s.ensemble.hit - E.unchanged);

  root.append(finding("The blend beats every model in it, but only just beats “nothing changes”",
    `On 2022 to 2024 it named the regime five days ahead ${share(s.ensemble.hit)} of the time. Assuming today's regime simply continues gets ${share(E.unchanged)}. The gain is ${edge.toFixed(1)} points, plus far more honest probabilities.`));

  root.append(el("div", { class: "cols" },
    box("Scoreboard", "Tested on 2022 to 2024. The blend weights were fitted on 2019 to 2021.",
      grid(["Model", "Weight", "Right", "Log loss", "Calibration gap"], order.map(m =>
        [names[m], m === "ensemble" ? "" : share(E.weights[m]), share(s[m].hit), s[m].loss.toFixed(3), s[m].ece.toFixed(3)]), { mark: 0 }),
      el("p", { class: "note" }, `Lower is better in the last two columns. The HMM row is the “nothing changes” guess. Always answering Late-Cycle would score ${share(E.always)}.`)),
    box("What it sees and what it misses", "Each row is the regime that really came. The columns show what the blend had said.",
      grid(["Really was", ...SHORT], E.confusion.map((row, k) => {
        const sum = row.reduce((a, b) => a + b);
        return [regimeName(k), ...row.map((v, j) => shade(j, v / sum, `${Math.round(100 * v / sum)}`))];
      })),
      el("p", { class: "note" }, "Percent of each row. It is good at Late-Cycle and Risk-Off, and almost blind to Risk-On and Post-Shock."))));

  root.append(box("When a model says 70%, is it right 70% of the time?",
    "On the diagonal the confidence is honest. Below it, the model is too sure of itself. Bigger dots hold more days.",
    el("div", { class: "five" }, order.map(m => reliabilityChart(names[m], s[m])))));

  root.append(el("div", { class: "cols" },
    box("What each regime looks like", "Nifty 50 days from Dec 2011 to Dec 2026, labelled by an HMM that learned only up to 2018.",
      grid(["Regime", "Share of days", "Average day", "Daily swing", "Typical stay", "Longest"], E.profile.map((p, k) =>
        [regimeName(k), share(p.share), signed(p.mean, 2) + "%", number(p.vol, 2) + "%", p.spell === 1 ? "1 day" : `${p.spell} days`, `${p.longest} days`])),
      el("p", { class: "note" }, "Only Late-Cycle and Risk-Off can last. Risk-On and Post-Shock usually end after one day, so they act more like labels for good days than like market phases.")),
    box("Where the market goes next", "Chance of tomorrow's regime, given today's.",
      grid(["Today", ...SHORT], E.moves.map((row, k) => [regimeName(k), ...row.map((v, j) => shade(j, v, `${Math.round(100 * v)}`))])),
      el("p", { class: "note" }, "Percent of each row, counted from the daily labels."))));

  const group = new Group({ from: 0, to: LAST, cursor: dayOf("2020-03-23") });
  const lookup = E.crisis.day;
  const week = i => { let n = -1; while (n + 1 < lookup.length && lookup[n + 1] <= i) n++; return n; };
  const bayes = new Pane(group, {
    title: "Bayesian HMM, Risk-Off", note: "line is the average, band holds 94%", levels: [0, .5, 1], range: () => [0, 1], format: v => `${v * 100}%`,
    read: i => `${percent(E.bayesOff[0][i])}, between ${percent(E.bayesOff[1][i])} and ${percent(E.bayesOff[2][i])}`,
    paint(p) {
      p.between(E.bayesOff[1].map(v => v / 1000), E.bayesOff[2].map(v => v / 1000), { colour: COLOUR[4], alpha: .4 });
      p.line(E.bayesOff[0].map(v => v / 1000), { colour: COLOUR[4], width: 1.2 });
    },
  });
  const crisis = new Pane(group, {
    title: "Four-market model, crisis", note: "weekly: Nifty, VIX, rupee, 10-year yield", levels: [0, .5, 1], range: () => [0, 1], format: v => `${v * 100}%`,
    read: i => { const n = week(i); return n < 0 ? "–" : `${Math.round(100 * E.crisis.mean[n])}%`; },
    paint(p) {
      p.between(E.crisis.lo, E.crisis.hi, { colour: INK2, alpha: .3, at: n => lookup[n] });
      const daily = []; E.crisis.day.forEach((d, n) => { daily[d] = E.crisis.mean[n]; });
      p.line(Array.from({ length: LAST + 1 }, (_, i) => daily[i] ?? null), { colour: INK2, width: 1.2, step: true });
    },
  });
  root.append(box("Two more views of stress", "These read past data with hindsight, so they describe history and never feed the forecast.",
    el("div", { class: "stack two" }, bayes.node, crisis.node, new DateAxis(group).node),
    el("p", { class: "note" }, "Handle the first one with care. Its sampler had not fully settled for two of the five regimes (r-hat up to 1.73, where 1.01 is the goal). The Risk-Off regime shown here did settle.")));
  return { group };
}

function reliabilityChart(name, score) {
  const S = 200, pad = 24, X = v => pad + v * (S - pad - 6), Y = v => S - pad - v * (S - pad - 6);
  const ticks = [0, .5, 1];
  return el("figure", {}, svg("svg", { viewBox: `0 0 ${S} ${S}`, role: "img", "aria-label": `${name}: calibration gap ${score.ece}` },
    ticks.map(t => [svg("line", { x1: X(t), x2: X(t), y1: Y(0), y2: Y(1), class: "rule" }), svg("line", { x1: X(0), x2: X(1), y1: Y(t), y2: Y(t), class: "rule" }),
      svg("text", { x: X(t), y: S - 8, "text-anchor": t === 1 ? "end" : "middle" }, `${t * 100}`), svg("text", { x: pad - 5, y: Y(t) + 4, "text-anchor": "end" }, `${t * 100}`)]).flat(),
    svg("line", { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1), class: "ideal" }),
    svg("polyline", { points: score.points.map(([c, h]) => `${X(c)},${Y(h)}`).join(" "), class: "path" }),
    score.points.map(([c, h, n]) => svg("circle", { cx: X(c), cy: Y(h), r: 2.5 + Math.sqrt(n) / 3, class: "dot" },
      svg("title", {}, `Said ${share(c)}, right ${share(h)}, ${n} days`)))),
    el("figcaption", {}, el("b", {}, name), ` gap ${score.ece.toFixed(3)}`));
}

/* ================================================================ confidence */
function buildConfidence(root) {
  const names = { naive: "Raw probabilities", split: "Split conformal", APS: "Adaptive sets (APS)", mondrian: "Per regime (Mondrian)", ACI: "Self-adjusting (ACI)" };
  const keys = ["ACI", "split", "APS", "mondrian", "naive"];
  let chosen = "ACI";
  const c = E.coverage;
  root.append(finding("Asked for 90% certainty, it delivers 90%, by naming two or three regimes instead of one",
    `One forecast is often wrong, so the engine also lists every regime it cannot rule out. With the self-adjusting method the truth was on the list ${share(c.ACI.all)} of the time, and the list held ${c.ACI.size.toFixed(1)} of the 5 regimes on average.`));

  const group = new Group({ from: E.setStart, to: END, min: E.setStart, max: END, cursor: END });
  const setTable = () => REGIMES.map((_, k) => E.sets[chosen].map(code => code >> k & 1 ? 720 : 0));
  const lists = new Pane(group, {
    title: "On the list", note: "white marks show the regime that really came", kind: "lanes big",
    read: i => { const code = E.sets[chosen][i - E.setStart]; return `${REGIMES.filter((_, k) => code >> k & 1).join(", ")}. Came: ${REGIMES[outcome(i)]}`; },
    paint(p) {
      p.lanes(setTable(), E.setStart);
      const x = p.ctx, tall = p.h / 5, wide = Math.max(1.2, (p.w - GUTTER) / (p.group.to - p.group.from));
      x.fillStyle = INK;
      for (let i = p.group.from; i <= p.group.to; i++) x.fillRect(p.x(i) - wide / 2, (outcome(i) + .5) * tall - 1.5, wide, 3);
    },
  });
  const cover = new Pane(group, {
    title: "Truth on the list, last 252 days", note: "dashed line is the 90% goal", range: () => [.74, 1], levels: [.8, .9, 1], format: v => `${Math.round(v * 100)}%`,
    read: i => { const v = E.rolling[chosen][i - E.setStart]; return v == null ? "needs a year of data first" : `${names[chosen]} ${share(v)}`; },
    follow: i => E.rolling[chosen][i - E.setStart],
    paint(p) {
      keys.filter(k => k !== chosen).forEach(k => p.line(E.rolling[k], { offset: E.setStart, colour: "#4b525a", width: 1 }));
      p.line(E.rolling[chosen], { offset: E.setStart, width: 2 }); p.level(.9);
      p.empty("First year fills the window", E.setStart, E.setStart + 251);
    },
  });

  const tables = el("div", { class: "cols" });
  const paintTables = () => {
    const mark = keys.indexOf(chosen), pick = n => { chosen = keys[n]; paintTables(); group.draw(); group.point(group.pinned); };
    tables.replaceChildren(
      box("Five ways to build the list", "Pick a method to see it in the charts.",
        grid(["Method", "Truth on list", "List size", "2022", "2023", "2024"], keys.map(k => [names[k], share(c[k].all), c[k].size.toFixed(2), ...c[k].years.map(share)]), { mark, pick }),
        el("p", { class: "note" }, "Every method got worse in 2024. The self-adjusting one did not fix that: it learns slowly, and each outcome arrives five days late.")),
      box("The average hides a weak spot", "Truth on the list, split by the regime that really came.",
        grid(["Method", ...SHORT], keys.map(k => [names[k], ...c[k].regimes.map(share)]), { mark }),
        el("p", { class: "note" }, "Risk-On days are missed far too often. Tuning each regime by itself lifts Risk-On to 79.5%, but Post-Shock then drops to 75.3%.")));
  };
  paintTables();
  root.append(tables, box("Day by day", null, el("div", { class: "stack two" }, lists.node, cover.node, new DateAxis(group).node)));
  return { group };
}

/* ================================================================ stress */
function buildStress(root) {
  const first = E.cases[2];
  root.append(finding("In a crash it cuts losses. In a short scare it costs money",
    "Four real shocks. The engine held less in shares as Risk-Off became more likely. In the Covid crash that nearly halved the worst fall. In 2013 and 2024 it moved too late and ended behind a fixed 75% in shares."));
  const group = new Group({ from: first.from, to: first.to, cursor: first.shock });
  const buttons = E.cases.map((c, n) => el("button", { type: "button", onclick: () => show(n) }, c.name));
  const rebased = (values, i) => 100 * values[i] / values[group.from];
  const styles = [["Nifty 50", "nifty", { width: 2 }], ["Midcap 100", "midcap", { colour: INK2, width: 1.3 }], ["Smallcap 100", "smallcap", { colour: INK2, width: 1.3, dash: [4, 3] }]];
  let current = first;
  const prices = new Pane(group, {
    title: "Three indices, start = 100", note: "Nifty bold, Midcap thin, Smallcap dashed", kind: "tall", ticks: 4,
    range(a, b) { const all = styles.flatMap(([, k]) => extent(E[k], a, b).map(v => 100 * v / E[k][a])); return [Math.min(...all) - 1, Math.max(...all) + 1]; },
    read: i => styles.map(([n, k]) => `${n.split(" ")[0]} ${number(rebased(E[k], i), 1)}`).join("   "),
    paint(p) {
      styles.forEach(([, k, style]) => p.line(E[k].slice(p.group.from, p.group.to + 1).map(v => v == null ? null : 100 * v / E[k][p.group.from]), { offset: p.group.from, ...style }));
      p.mark(current.shock, "Shock");
    },
  });
  const lanes = new Pane(group, { title: "Regime today", note: "HMM", kind: "lanes", read: i => [swatch(TOP_TODAY[i]), `${REGIMES[TOP_TODAY[i]]} ${percent(today(i)[TOP_TODAY[i]])}`], paint: p => p.lanes(E.hmm) });
  const held = new Pane(group, {
    title: "Shares held", note: "set by the regime the evening before", levels: [40, 70, 100], range: () => [35, 105], format: v => `${v}%`,
    read: i => `${number(E.equityHmm[i - 1], 0)}%`, follow: i => E.equityHmm[i - 1],
    paint: p => p.line(E.equityHmm, { offset: 1, step: true }),
  });
  const detail = el("div", { class: "cols" });

  function show(n) {
    current = E.cases[n];
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === n)));
    group.min = current.from; group.max = current.to; group.pinned = current.shock;
    group.window(current.from, current.to); group.point(current.shock);
    const f = current.facts;
    detail.replaceChildren(
      box("Who noticed first?", "Trading days from the shock to each signal. Left of zero means before it.", reactions(current),
        el("p", { class: "note" }, `The evening before, the HMM read ${current.before}. Worst day for Nifty: ${number(f["Nifty worst day %"], 1)}%. VIX went from ${f["VIX start"]} to ${f["VIX peak close"]}.`)),
      box("On ₹100 crore", "75% is what the engine held on average over 2012 to 2024, so the last two columns differ mainly in timing.",
        grid(["Portfolio", "Hold everything", "Hold 75%", "Engine"], current.overlay.flatMap(r => [
          [`${r[0]}, worst fall`, ...r.slice(1, 4).map(v => number(v, 1) + "%")], [`${r[0]}, end result`, ...r.slice(4).map(v => signed(v, 1) + " cr")]])),
        el("p", { class: "note" }, "Trading costs of 0.10% are included. Multi-cap is half Nifty 50, a quarter Midcap 100 and a quarter Smallcap 100.")));
  }
  root.append(el("div", { class: "controls" }, el("div", { class: "set" }, buttons)),
    el("div", { class: "stack case" }, prices.node, lanes.node, held.node, new DateAxis(group).node), detail);
  show(2);
  return { group };
}

function reactions(c) {
  const known = c.signals.map(s => s[1]).filter(v => v != null);
  const lo = Math.min(-3, ...known) - 1, hi = Math.max(10, ...known) + 1, pos = v => `${100 * (v - lo) / (hi - lo)}%`;
  return el("div", { class: "reactions" }, c.signals.map(([name, day, missing]) => el("div", { class: "reaction" },
    el("span", {}, name),
    el("span", { class: "rail" }, el("i", { class: "zero", style: `left:${pos(0)}` }),
      day == null ? null : el("i", { class: "blip", style: `left:${pos(day)}` })),
    el("b", {}, day == null ? (missing ? "not run" : "never") : day === 0 ? "same day" : `${signed(day, 0)} ${Math.abs(day) === 1 ? "day" : "days"}`))));
}

/* ================================================================ backtest */
function buildBacktest(root) {
  const L = E.luck;
  root.append(finding("It made the ride smoother, but its timing did not beat a fixed mix",
    `Over 2019 to 2024 the worst fall was ${number(E.full["Engine ensemble"].fall, 1)}% against ${number(E.full["Hold 100%"].fall, 1)}% for holding everything. Most of that comes from owning fewer shares. On the unseen years, 2022 to 2024, a fixed 74% in shares did better than the engine.`));
  const lines = [["Engine ensemble", "Engine", { width: 2 }], ["Static for ensemble", "Fixed 74%", { colour: INK2, width: 1.3, dash: [5, 3] }], ["Hold 100%", "Hold everything", { colour: INK3, width: 1.2 }]];
  const group = new Group({ from: START, to: END, min: START, max: END, cursor: END });
  let growth = {}, falls = {};
  const compute = () => lines.forEach(([key]) => {
    let g = 100, peak = 100; growth[key] = []; falls[key] = [];
    for (let i = group.from; i <= group.to; i++) { g *= 1 + E.back[key][i - START] / 100; peak = Math.max(peak, g); growth[key].push(g); falls[key].push(100 * (g / peak - 1)); }
  });
  const readAll = (table, digits, unit = "") => i => lines.map(([k, n]) => `${n} ${number(table()[k][i - group.from], digits)}${unit}`).join("   ");
  const span = table => () => { const v = lines.flatMap(([k]) => extent(table()[k], 0, table()[k].length - 1)); return [Math.min(...v), Math.max(...v)]; };
  const money = new Pane(group, {
    title: "₹100 became", note: "engine bold, fixed mix dashed, hold thin", kind: "tall", log: true, ticks: 4, range: () => { const [a, b] = span(() => growth)(); return [a * .98, b * 1.03]; },
    read: readAll(() => growth, 0), follow: i => growth["Engine ensemble"][i - group.from],
    paint: p => [...lines].reverse().forEach(([k, , style]) => p.line(growth[k], { offset: group.from, ...style })),
  });
  const under = new Pane(group, {
    title: "Fall from the last high", ticks: 3, format: v => `${number(v)}%`, range: () => [span(() => falls)()[0] * 1.05, 0],
    read: readAll(() => falls, 1, "%"), follow: i => falls["Engine ensemble"][i - group.from],
    paint: p => [...lines].reverse().forEach(([k, , style]) => p.line(falls[k], { offset: group.from, ...style })),
  });
  const held = new Pane(group, {
    title: "Shares held by the engine", levels: [40, 70, 100], range: () => [35, 105], format: v => `${v}%`,
    read: i => `${number(E.equity[i - START], 0)}%`, follow: i => E.equity[i - START], paint: p => p.line(E.equity, { offset: START, step: true }),
  });

  const results = el("div");
  const buttons = [["All tested years, 2019 to 2024", START, E.full], ["Unseen years, 2022 to 2024", E.setStart, E.unseen]].map(([text, from, table], n, all) =>
    el("button", { type: "button", onclick: () => choose(n, from, table) }, text));
  function choose(n, from, table) {
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === n)));
    group.min = from; group.from = from; group.to = END; group.pinned = END; compute(); group.draw(); group.point(END);
    const rows = [["Engine ensemble", "Engine, four-model blend"], ["Static for ensemble", "Fixed 74% in shares"], ["Engine HMM", "Engine, HMM only"], ["Hold 100%", "Hold everything"]];
    results.replaceChildren(grid(["Strategy", "Return a year", "Swing a year", "Sharpe", "Worst fall", "IR vs fixed mix"], rows.map(([k, name]) => {
      const r = table[k]; return [name, number(r.cagr, 1) + "%", number(r.vol, 1) + "%", number(r.sharpe, 2), number(r.fall, 1) + "%", r.ir == null ? "" : number(r.ir, 2)];
    }), { mark: 0 }));
  }

  const X = v => 20 + (v + 1.5) / 2.75 * 360;
  const luck = svg("svg", { viewBox: "0 0 400 92", role: "img", "aria-label": `Information ratio ${L.ir}, 90% range ${L.low} to ${L.high}` },
    [-1, 0, 1].map(v => [svg("line", { x1: X(v), x2: X(v), y1: 26, y2: 66, class: v ? "rule" : "ideal" }), svg("text", { x: X(v), y: 84, "text-anchor": "middle" }, v === 0 ? "0, no skill" : number(v))]).flat(),
    svg("line", { x1: X(L.low), x2: X(L.high), y1: 46, y2: 46, class: "span" }), svg("circle", { cx: X(L.ir), cy: 46, r: 5, class: "dot" }),
    svg("text", { x: X(L.low), y: 18, "text-anchor": "middle" }, number(L.low, 2)), svg("text", { x: X(L.ir), y: 18, "text-anchor": "middle", class: "strong" }, number(L.ir, 2)), svg("text", { x: X(L.high), y: 18, "text-anchor": "middle" }, number(L.high, 2)));

  const breaches = E.var.filter(v => v[3]).length;
  const vGroup = new Group({ from: START, to: END, min: START, max: END, cursor: E.var.filter(v => v[3])[2][0] });
  const nearest = i => E.var.reduce((a, b) => Math.abs(b[0] - i) < Math.abs(a[0] - i) ? b : a);
  const risk = new Pane(vGroup, {
    title: "Next month's return", note: "line is the forecast 1-in-20 bad month, white bars fell below it", ticks: 4, format: v => `${number(v)}%`,
    range: () => [-21, 29], read: i => { const v = nearest(i); return `From ${longDate(v[0])}: ${signed(v[2])}%, limit ${number(v[1], 1)}%`; },
    paint(p) {
      const x = p.ctx, zero = p.y(0), wide = Math.max(2, (p.w - GUTTER) / E.var.length * .5);
      for (const [i, limit, real, broke] of E.var) {
        x.fillStyle = broke ? INK : "#565d65"; x.fillRect(p.x(i) - wide / 2, Math.min(zero, p.y(real)), wide, Math.max(1, Math.abs(p.y(real) - zero)));
        x.fillStyle = INK; x.fillRect(p.x(i) - wide, p.y(limit) - 1, wide * 2, 2);
      }
    },
  });

  const years = [2019, 2020, 2021, 2022, 2023, 2024];
  root.append(el("div", { class: "controls" }, el("div", { class: "set" }, buttons)), results,
    el("div", { class: "stack test" }, money.node, under.node, held.node, new DateAxis(group).node),
    el("div", { class: "cols" },
      box("Skill or luck?", "Edge over the fixed mix, as an information ratio, with the range that covers 90% of 2,000 reshuffled histories.", luck,
        el("p", { class: "note" }, `The range crosses zero, so this is not proof of skill. Without the Covid crash the ratio falls to ${number(L.noCovid, 2)}: nearly all of the edge came from one event.`)),
      box("Year by year", "Return in percent.", grid(["Strategy", ...years.map(String)], lines.map(([k, n]) => [n, ...E.byYear[k].map(v => signed(v))]), { mark: 0 }))),
    box("Does the risk forecast hold?", `The model learned up to 2018, then forecast one bad-month limit every 21 trading days. ${breaches} of ${E.var.length} months broke it. A perfect 5% limit would break about ${(E.var.length * .05).toFixed(1)} times.`,
      el("div", { class: "stack one" }, risk.node, new DateAxis(vGroup).node)));
  choose(0, START, E.full);
  return { group };
}

/* ================================================================ method */
function buildMethod(root) {
  const repo = "https://github.com/ryanconquers/Quantified-Beta/blob/main/Financial%20Data%20Analysis/Bayesian_Regime_Detection%20_Engine/";
  const book = (file, text) => el("a", { href: `${repo}${file}.ipynb` }, text);
  const steps = [
    ["Data", "Nifty 50, Midcap 100, Smallcap 100, India VIX, rupee and 10-year yield, daily from December 2011.", ["data_exploration", "Exploration"], ["feature_engineering", "Features"]],
    ["Label the regimes", "A hidden Markov model groups days by return and swing. It learns from days up to 2018 and only ever looks backwards.", ["hmm_frequentist", "HMM"], ["hmm_bayesian", "Bayesian HMM"], ["rsvar", "Four-market model"]],
    ["Forecast five days ahead", "Four different models each give five probabilities: the HMM, a Bayesian neural net, and two pretrained time-series models, Chronos and TimesFM.", ["bayesian_dl", "Bayesian net"], ["foundation_models", "Pretrained models"]],
    ["Blend them", "One weight for each model, fitted on 2019 to 2021 and then frozen.", ["ensemble", "Blend"]],
    ["Watch for breaks", "A particle filter follows the regime live. A changepoint detector raises an alarm when the market stops behaving like its recent past.", ["sequential_inference", "Live inference"]],
    ["Say how sure", "Conformal prediction turns the probabilities into a list that should hold the truth 90% of the time.", ["calibration_conformal", "Calibration"]],
    ["Test it on money", "Hold fewer shares as Risk-Off grows. Yesterday's reading earns today's return, less 0.10% on every trade.", ["case_studies", "Stress cases"], ["backtest", "Backtest"]],
  ];
  const limits = [
    ["The target is the model's own label.", "“Right” means the blend matched what the HMM said five days later. There is no outside truth for a market regime."],
    ["2019 to 2021 is not a clean test.", "The blend weights were fitted on those years. Judge it on 2022 to 2024."],
    ["The pretrained models may have seen this market.", "Chronos and TimesFM were trained by others on large data sets, so their history cannot be ruled clean."],
    ["One setting saw the test years.", "When unsure, the engine holds 75% in shares. That level is its own average over 2012 to 2024, so a little of the test period leaked in."],
    ["Some regimes are too short.", "Risk-On and Post-Shock usually last a single day in these labels."],
    ["The backtest is simple.", "Index returns with a flat trading cost and 5% on cash. No taxes, no tracking error, no market impact."],
    ["This is a past study.", "Nothing here is live, and nothing here is advice."],
  ];
  root.append(finding("How it works, and where it breaks", "Seven steps from raw prices to a position, each in its own notebook."),
    el("ol", { class: "steps" }, steps.map(([name, text, ...books]) => el("li", {}, el("h3", {}, name), el("p", {}, text),
      el("p", { class: "links" }, books.map(([f, t]) => book(f, t)))))),
    box("Limits", null, el("dl", { class: "limits" }, limits.map(([t, d]) => el("div", {}, el("dt", {}, t), el("dd", {}, d))))),
    box("Keys on the monitor", null, el("dl", { class: "keys" }, [["← →", "one day"], ["Shift ← →", "one month"], ["[ ]", "last or next event"], ["Space", "replay"], ["H", "hide the future"], ["1 to 6", "switch screen"]]
      .map(([k, t]) => el("div", {}, el("dt", {}, k), el("dd", {}, t))))),
    el("p", { class: "note colophon" }, `Engine output ${E.version}. Research by Aryan Yadav. The code for this screen is in the same repository, with a script that recomputes every score from the CSV files.`));
  return {};
}
