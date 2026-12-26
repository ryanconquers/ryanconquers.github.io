/* The opening page: what this is, for someone who has never heard of a regime. */
"use strict";

const MEANING = [
  "Investors are confident and prices drift up in small, steady steps.",
  "A long, calm rise that is getting old. Quiet on top, tired underneath.",
  "Signals disagree. The market has left one mood and not settled in the next.",
  "The market bounces and finds its feet after a fall.",
  "Fear. Prices swing hard and people move to safety.",
];

function buildIntro(root) {
  const group = new Group({ from: START, to: END, cursor: 0 });
  const scene = buildLandscape(group);
  const e = E.full["Engine ensemble"], hold = E.full["Hold 100%"], fixed = E.full["Static for ensemble"];
  const step = (title, text) => el("li", {}, el("h3", {}, title), el("p", {}, text));

  root.append(
    el("section", { class: "cover" },
      el("h1", {}, "What mood is the market in?"),
      el("p", {}, "Regime Engine goes through fifteen years of the Indian stock market, one day at a time. It names the mood of each day, says how sure it is, and looks five days ahead."),
      el("div", { class: "actions" },
        el("a", { class: "button", href: "#monitor/2020-01-20/play" }, icon("play"), "Watch the Covid crash"),
        el("a", { class: "button plain", href: "#monitor" }, "Open the monitor"))),
    el("figure", { class: "cover-scene" }, scene.node,
      el("figcaption", {}, "Each ridge is one mood, from 2019 to 2024. It rises when the engine finds that mood likely. Drag to turn it.")),

    el("section", { class: "part" },
      el("header", {}, el("h2", {}, "Why it matters"),
        el("p", {}, "The same shares behave very differently in a calm market and in a panic. Quants call these moods regimes. If you know which one you are in, and how sure you are, you can decide how much risk to take."))),

    el("section", { class: "part" },
      el("header", {}, el("h2", {}, "Five regimes")),
      el("ul", { class: "moods" }, REGIMES.map((name, k) => el("li", { style: `--mood:${COLOUR[k]}` },
        el("h3", {}, name), el("p", {}, MEANING[k]), el("p", { class: "share" }, el("b", {}, `${Math.round(100 * E.profile[k].share)}%`), " of days"))))),

    el("section", { class: "part" },
      el("header", {}, el("h2", {}, "How it works")),
      el("ol", { class: "steps three" },
        step("It reads the day", "A hidden Markov model looks at how much the Nifty 50 moved and how wild it has been, then gives each regime a probability."),
        step("It looks ahead", "Four models forecast the regime five trading days later. A weighted blend turns them into one answer."),
        step("It admits doubt", "When it is unsure, it lists every regime it cannot rule out, instead of pretending to know."))),

    el("section", { class: "part" },
      el("header", {}, el("h2", {}, "What came out")),
      numbers([
        [share(E.scores.ensemble.hit), "Forecasts that were right", `${share(E.unchanged)} if you assume nothing changes`],
        [share(E.coverage.ACI.all), "Truth was on its list", "the goal was 90%"],
        [`${number(e.fall, 1)}%`, "Worst fall in the backtest", `${number(hold.fall, 1)}% if you hold everything`]]),
      el("p", { class: "note" }, `The first two are from 2022 to 2024, years it never learned from. The third covers 2019 to 2024. Always holding 74% in shares fell ${number(-fixed.fall, 1)}%, and in 2022 to 2024 that simple rule beat the engine. `,
        el("a", { href: "#backtest" }, "See the full test"))),

    el("section", { class: "part last" },
      el("header", {}, el("h2", {}, "Look around"),
        el("p", {}, "This is a study of past data by ", el("a", { href: "https://ryanconquers.github.io/" }, "Aryan Yadav"), ", part of ",
          el("a", { href: "https://github.com/ryanconquers/Quantified-Beta" }, "Quantified-Beta"), ". It is research in progress, and not advice.")),
      el("ul", { class: "doors" }, [["monitor", "Monitor", "Pick any day and replay it"], ["models", "Models", "Which model does best"], ["confidence", "Confidence", "Is it honest about doubt?"],
        ["stress", "Stress", "Four real shocks"], ["backtest", "Backtest", "Would it have made money?"], ["method", "Method", "Every step and every limit"]]
        .map(([id, name, text]) => el("li", {}, el("a", { href: `#${id}` }, el("b", {}, name), el("span", {}, text)))))));

  /* The landscape sways slowly while it is on screen. */
  let frame = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sway = time => { scene.sway(time); frame = requestAnimationFrame(sway); };
  if (!still) new IntersectionObserver(([seen]) => {
    cancelAnimationFrame(frame);
    if (seen.isIntersecting) frame = requestAnimationFrame(sway);
  }).observe(scene.node);
  return {};
}
