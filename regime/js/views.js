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

const finding = (title, text) => el("header", { class: "finding" }, el("h1", {}, title), el("p", {}, text));
const box = (title, note, ...content) => el("section", { class: "card" }, el("header", {}, el("h2", {}, title), note ? el("p", { class: "quiet" }, note) : null), ...content);
const more = (label, ...content) => el("details", {}, el("summary", {}, label), ...content);

/* Three big numbers: [value, what it is, a comparison] */
const numbers = list => el("dl", { class: "numbers" }, list.map(([value, name, note]) => el("div", {}, el("dd", {}, value), el("dt", {}, name), el("dd", { class: "small" }, note))));

/* Bars from 0 to 100%. rows: [name, share, colour, text] */
const bars = (rows, line) => el("div", { class: "bars" }, rows.map(([name, v, colour, text]) => el("div", {}, el("span", {}, name),
  el("i", { class: "track" }, el("i", { style: `width:${100 * v}%;background:${colour}` }), line == null ? null : el("i", { class: "goal", style: `left:${100 * line}%` })), el("b", {}, text ?? share(v)))));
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
  const caught = E.confusion.map((row, k) => row[k] / row.reduce((a, b) => a + b));

  root.append(finding("Four models are better than one, but only a little better than “nothing changes”",
    "Each forecast names the regime five trading days ahead. These scores are from 2022 to 2024, years that no model or weight was fitted on."),
    numbers([[share(s.ensemble.hit), "Blend is right", `${share(E.unchanged)} if you assume nothing changes`],
      [s.ensemble.loss.toFixed(2), "Log loss, lower is better", `${s.hmm.loss.toFixed(2)} for the best single model`],
      [s.ensemble.ece.toFixed(3), "Confidence error", `${s.hmm.ece.toFixed(3)} for the best single model`]]));

  root.append(el("div", { class: "cols" },
    box("How often each model is right", "The mark shows “nothing changes”.",
      bars(order.map(m => [names[m], s[m].hit, m === "ensemble" ? INK : INK3]), E.unchanged),
      more("All scores", grid(["Model", "Weight", "Right", "Log loss", "Confidence error"], order.map(m =>
        [names[m], m === "ensemble" ? "" : share(E.weights[m]), share(s[m].hit), s[m].loss.toFixed(3), s[m].ece.toFixed(3)]), { mark: 0 }))),
    box("How often it catches each regime", "Strong on calm trends and stress, weak on the rest.",
      bars(caught.map((v, k) => [REGIMES[k], v, COLOUR[k]])),
      more("What it said instead", grid(["Really was", ...SHORT], E.confusion.map((row, k) => {
        const sum = row.reduce((a, b) => a + b);
        return [regimeName(k), ...row.map((v, j) => shade(j, v / sum, `${Math.round(100 * v / sum)}`))];
      }))))));

  root.append(box("When it says 70%, is it right 70% of the time?", "On the dashed line, confidence is honest. Below it, the model is too sure of itself.",
    el("div", { class: "five" }, order.map(m => reliabilityChart(names[m], s[m])))));

  root.append(el("div", { class: "cols" },
    box("Calm and stress last. The others do not", "Longest stay in each regime, in trading days.",
      bars(E.profile.map((p, k) => [REGIMES[k], p.longest / 154, COLOUR[k], `${p.longest}`])),
      more("Full profile", grid(["Regime", "Share of days", "Average day", "Daily swing", "Typical stay"], E.profile.map((p, k) =>
        [regimeName(k), share(p.share), signed(p.mean, 2) + "%", number(p.vol, 2) + "%", p.spell === 1 ? "1 day" : `${p.spell} days`])))),
    box("Chance the regime is the same tomorrow", "Counted from 15 years of daily labels.",
      bars(E.moves.map((row, k) => [REGIMES[k], row[k], COLOUR[k]])),
      more("Where it goes next", grid(["Today", ...SHORT], E.moves.map((row, k) => [regimeName(k), ...row.map((v, j) => shade(j, v, `${Math.round(100 * v)}`))]))))));

  const group = new Group({ from: 0, to: LAST, cursor: dayOf("2020-04-23") });
  const bayes = new Pane(group, {
    title: "Chance of Risk-Off", levels: [0, .5, 1], range: () => [0, 1], format: v => `${v * 100}%`,
    read: i => `${percent(E.bayesOff[0][i])}, between ${percent(E.bayesOff[1][i])} and ${percent(E.bayesOff[2][i])}`,
    paint(p) {
      p.between(E.bayesOff[1].map(v => v / 1000), E.bayesOff[2].map(v => v / 1000), { colour: COLOUR[OFF], alpha: .35 });
      p.line(E.bayesOff[0].map(v => v / 1000), { colour: COLOUR[OFF], width: 1.6 });
    },
  });
  root.append(box("Fifteen years of stress, with the doubt drawn in", "From the Bayesian version of the HMM. The band holds 94% of its belief.",
    el("div", { class: "stack one" }, bayes.node, new DateAxis(group).node),
    el("p", { class: "note" }, "This one looks back with hindsight and never feeds the forecast. Two of its other regimes had not fully settled when sampling stopped (r-hat up to 1.73, the goal is 1.01). Risk-Off, shown here, had.")));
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
    el("figcaption", {}, el("b", {}, name), ` error ${score.ece.toFixed(3)}`));
}

/* ================================================================ confidence */
function buildConfidence(root) {
  const names = { naive: "Raw probabilities", split: "Split conformal", APS: "Adaptive sets (APS)", mondrian: "Per regime (Mondrian)", ACI: "Self-adjusting (ACI)" };
  const keys = ["ACI", "split", "APS", "mondrian", "naive"];
  let chosen = "ACI";
  const c = E.coverage;
  root.append(finding("It asks for 90% certainty and gets it, by naming two or three regimes instead of one",
    "One forecast is often wrong. So the engine also lists every regime it cannot rule out, and we count how often the truth was on the list."),
    numbers([[share(c.ACI.all), "Truth was on the list", "the goal is 90%"], [c.ACI.size.toFixed(1), "Regimes on the list", "out of 5, on average"],
      [share(c.ACI.regimes[0]), "On Risk-On days", "the weak spot"]]));

  const group = new Group({ from: E.setStart, to: END, min: E.setStart, max: END, cursor: END });
  const cover = new Pane(group, {
    title: "Last 252 days", range: () => [.74, 1.01], levels: [.8, .9, 1], format: v => `${Math.round(v * 100)}%`,
    read: i => { const v = E.rolling[chosen][i - E.setStart]; return v == null ? "needs a year of data first" : share(v); },
    follow: i => E.rolling[chosen][i - E.setStart],
    paint(p) {
      keys.filter(k => k !== chosen).forEach(k => p.line(E.rolling[k], { offset: E.setStart, colour: "#3a4254", width: 1.2 }));
      p.line(E.rolling[chosen], { offset: E.setStart, width: 2.5 }); p.level(.9);
      p.empty("The first year fills the window", E.setStart, E.setStart + 251);
    },
  });
  const buttons = keys.map(k => el("button", { type: "button", onclick: () => pick(k) }, names[k]));
  const byRegime = el("div"), byYear = el("div");
  function pick(k) {
    chosen = k;
    buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(keys[n] === k)));
    byRegime.replaceChildren(bars(c[k].regimes.map((v, r) => [REGIMES[r], v, COLOUR[r]]), .9));
    byYear.replaceChildren(bars(c[k].years.map((v, n) => [String(2022 + n), v, INK]), .9));
    group.draw(); group.point(group.pinned);
  }
  root.append(el("div", { class: "pills" }, buttons),
    box("How often the truth was on the list", "The dashed line is the goal. Grey lines are the other methods.", el("div", { class: "stack one" }, cover.node, new DateAxis(group).node)),
    el("div", { class: "cols" },
      box("Split by the regime that came", "The mark is the 90% goal.", byRegime),
      box("Split by year", "Every method slipped in 2024. The self-adjusting one learns too slowly to fix it.", byYear)),
    box("Five ways to build the list", null, grid(["Method", "Truth on list", "List size", ...SHORT], keys.map(k => [names[k], share(c[k].all), c[k].size.toFixed(2), ...c[k].regimes.map(share)]))));
  pick("ACI");
  return { group };
}

/* ================================================================ stress */
function buildStress(root) {
  const first = E.cases[2];
  root.append(finding("In a crash it cuts losses. In a short scare it costs money",
    "The engine holds fewer shares as Risk-Off becomes more likely. Here is what that did in four real shocks, for a mix of large, mid and small companies."));
  const group = new Group({ from: first.from, to: first.to, cursor: first.shock });
  const buttons = E.cases.map((c, n) => el("button", { type: "button", onclick: () => show(n) }, c.name));
  let current = first;
  const prices = new Pane(group, {
    title: "Nifty 50, start = 100", kind: "tall", ticks: 4,
    range(a, b) { return extent(E.nifty, a, b).map((v, n) => 100 * v / E.nifty[a] + (n ? 4 : -2)); },
    read: i => number(100 * E.nifty[i] / E.nifty[group.from], 1), follow: i => 100 * E.nifty[i] / E.nifty[group.from],
    paint(p) {
      const from = p.group.from, line = E.nifty.slice(from, p.group.to + 1).map(v => 100 * v / E.nifty[from]);
      p.glow(line, { offset: from }); p.line(line, { offset: from, width: 2.5 }); p.mark(current.shock, "Shock");
    },
  });
  const belief = new Pane(group, {
    title: "Chance of Risk-Off that day", levels: [0, 500, 1000], range: () => [0, 1000], format: v => `${v / 10}%`,
    read: i => percent(E.hmm[OFF][i]), follow: i => E.hmm[OFF][i], paint: p => p.danger(E.hmm[OFF]),
  });
  const held = new Pane(group, {
    title: "Shares held by the engine", levels: [40, 70, 100], range: () => [32, 108], format: v => `${v}%`,
    read: i => `${number(E.equityHmm[i - 1], 0)}%`, follow: i => E.equityHmm[i - 1], paint: p => p.line(E.equityHmm, { offset: 1, step: true, width: 2 }),
  });
  const top = el("div"), detail = el("div", { class: "cols" });

  function show(n) {
    current = E.cases[n];
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === n)));
    group.min = current.from; group.max = current.to; group.pinned = current.shock;
    group.window(current.from, current.to); group.point(current.shock);
    const f = current.facts, m = current.overlay.find(r => r[0] === "Multi-cap");
    top.replaceChildren(numbers([[number(m[3], 1) + "%", "Worst fall with the engine", `${number(m[1], 1)}% holding everything`],
      [signed(m[6], 1) + "%", "Result at the end", `${signed(m[4], 1)}% holding everything`],
      [signed(m[6] - m[5], 1), "Points gained by its timing", "against always holding 75%"]]));
    detail.replaceChildren(
      box("Who noticed first?", "Trading days from the shock to each signal.", reactions(current)),
      box("On ₹100 crore", `Before the shock the HMM read ${current.before}. Nifty's worst day was ${number(f["Nifty worst day %"], 1)}%.`,
        grid(["Portfolio", "Hold all", "Hold 75%", "Engine"], current.overlay.flatMap(r => [
          [`${r[0]}, worst fall`, ...r.slice(1, 4).map(v => number(v, 1) + "%")], [`${r[0]}, result`, ...r.slice(4).map(v => signed(v, 1) + " cr")]]))));
  }
  root.append(el("div", { class: "pills" }, buttons), top,
    el("section", { class: "card" }, el("div", { class: "stack case" }, prices.node, belief.node, held.node, new DateAxis(group).node)), detail,
    el("p", { class: "note" }, "Trading costs of 0.10% are included. The mix is half Nifty 50, a quarter Midcap 100 and a quarter Smallcap 100. 75% is what the engine held on average from 2012 to 2024."));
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
    "The fair rival is a fixed mix that always holds 74% in shares, the same as the engine's average. Then only timing can make a difference."));
  const lines = [["Engine ensemble", "Engine", { width: 2.5 }], ["Static for ensemble", "Fixed 74%", { colour: INK2, width: 1.6, dash: [5, 4] }], ["Hold 100%", "Hold everything", { colour: "#59637a", width: 1.6 }]];
  const group = new Group({ from: START, to: END, min: START, max: END, cursor: END });
  let growth = {}, falls = {};
  const compute = () => lines.forEach(([key]) => {
    let g = 100, peak = 100; growth[key] = []; falls[key] = [];
    for (let i = group.from; i <= group.to; i++) { g *= 1 + E.back[key][i - START] / 100; peak = Math.max(peak, g); growth[key].push(g); falls[key].push(100 * (g / peak - 1)); }
  });
  const readAll = (table, digits, unit = "") => i => lines.map(([k, n]) => `${n} ${number(table()[k][i - group.from], digits)}${unit}`).join("   ");
  const span = table => () => { const v = lines.flatMap(([k]) => extent(table()[k], 0, table()[k].length - 1)); return [Math.min(...v), Math.max(...v)]; };
  const money = new Pane(group, {
    title: "₹100 became", kind: "tall", log: true, ticks: 4, range: () => { const [a, b] = span(() => growth)(); return [a * .98, b * 1.03]; },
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

  const results = el("div"), scores = el("div");
  const buttons = [["2019 to 2024", START, E.full], ["2022 to 2024, unseen", E.setStart, E.unseen]].map(([text, from, table], n, all) =>
    el("button", { type: "button", onclick: () => choose(n, from, table) }, text));
  function choose(n, from, table) {
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === n)));
    group.min = from; group.from = from; group.to = END; group.pinned = END; compute(); group.draw(); group.point(END);
    const rows = [["Engine ensemble", "Engine, blend"], ["Static for ensemble", "Fixed 74%"], ["Engine HMM", "Engine, HMM only"], ["Hold 100%", "Hold everything"]];
    const e = table["Engine ensemble"], f = table["Static for ensemble"], h = table["Hold 100%"];
    results.replaceChildren(numbers([[number(e.fall, 1) + "%", "Worst fall", `${number(f.fall, 1)}% fixed mix, ${number(h.fall, 1)}% holding everything`],
      [number(e.cagr, 1) + "%", "Return a year", `${number(f.cagr, 1)}% fixed mix, ${number(h.cagr, 1)}% holding everything`],
      [number(e.sharpe, 2), "Sharpe ratio", `${number(f.sharpe, 2)} fixed mix, ${number(h.sharpe, 2)} holding everything`]]));
    scores.replaceChildren(grid(["Strategy", "Return a year", "Swing a year", "Sharpe", "Worst fall", "IR"], rows.map(([k, name]) => {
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
    title: "Next month", ticks: 4, format: v => `${number(v)}%`,
    range: () => [-21, 29], read: i => { const v = nearest(i); return `From ${longDate(v[0])}: ${signed(v[2])}%, limit ${number(v[1], 1)}%`; },
    paint(p) {
      const x = p.ctx, zero = p.y(0), wide = Math.max(2, (p.w - GUTTER) / E.var.length * .5);
      for (const [i, limit, real, broke] of E.var) {
        x.fillStyle = broke ? INK : "#3a4254"; x.fillRect(p.x(i) - wide / 2, Math.min(zero, p.y(real)), wide, Math.max(1, Math.abs(p.y(real) - zero)));
        x.fillStyle = INK; x.fillRect(p.x(i) - wide, p.y(limit) - 1, wide * 2, 2);
      }
    },
  });

  const years = [2019, 2020, 2021, 2022, 2023, 2024];
  const key = el("ul", { class: "legend lines" }, ["Engine", "Fixed 74%", "Hold everything"].map((n, k) => el("li", {}, el("i", { class: `line l${k}` }), n)));
  root.append(el("div", { class: "pills" }, buttons), results,
    el("section", { class: "card" }, key, el("div", { class: "stack test" }, money.node, under.node, held.node, new DateAxis(group).node)),
    el("div", { class: "cols" },
      box("Skill or luck?", "Its edge over the fixed mix, and the range that holds 90% of 2,000 reshuffled histories.", luck,
        el("p", { class: "note" }, `The range includes zero, so this is no proof of skill. Without the Covid crash the ratio is ${number(L.noCovid, 2)}. Nearly all of the edge came from one event.`)),
      box("All strategies", "IR is the edge over a fixed mix. Above zero is better.", scores,
        more("Year by year", grid(["Strategy", ...years.map(String)], lines.map(([k, n]) => [n, ...E.byYear[k].map(v => signed(v))]), { mark: 0 })))),
    box("Does the risk warning hold?", `Each month it set a limit for a 1-in-20 bad month. ${breaches} of ${E.var.length} months fell below it. A perfect limit would give ${(E.var.length * .05).toFixed(1)}.`,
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
    box("What to doubt", null, el("dl", { class: "limits" }, limits.map(([t, d]) => el("div", {}, el("dt", {}, t), el("dd", {}, d))))),
    box("Keys on the monitor", null, el("dl", { class: "keys" }, [["← →", "one day"], ["Shift ← →", "one month"], ["[ ]", "last or next event"], ["Space", "replay"], ["H", "hide the future"], ["1 to 7", "switch screen"]]
      .map(([k, t]) => el("div", {}, el("dt", {}, k), el("dd", {}, t))))),
    el("p", { class: "note colophon" }, `Engine output ${E.version}. Research by Aryan Yadav. The code for this screen is in the same repository, with a script that recomputes every score from the CSV files.`));
  return {};
}
