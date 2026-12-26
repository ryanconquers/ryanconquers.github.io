/* Switches screens, listens for keys, and keeps the address in step so a link
   opens the same screen on the same day: #monitor/2020-03-12 */
"use strict";

const VIEWS = [["intro", "Intro", buildIntro], ["monitor", "Monitor", buildMonitor], ["models", "Models", buildModels], ["confidence", "Confidence", buildConfidence],
  ["stress", "Stress", buildStress], ["backtest", "Backtest", buildBacktest], ["method", "Method", buildMethod]];
const built = {};
let active = null;

const tabs = VIEWS.map(([id, name]) => el("a", { href: `#${id}` }, name));
document.querySelector("nav").append(...tabs);

function open() {
  const [id, place, extra] = location.hash.slice(1).split("/");
  const n = Math.max(0, VIEWS.findIndex(v => v[0] === id)), [name, , build] = VIEWS[n];
  const root = document.getElementById("screen-" + name);
  if (active && active !== name) built[active].leave?.();
  document.querySelectorAll("main > div").forEach(d => { d.hidden = d !== root; });
  tabs.forEach((t, k) => k === n ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"));
  tabs[n].scrollIntoView({ block: "nearest", inline: "nearest" });
  if (!built[name]) built[name] = build(root);
  if (active !== name) scrollTo(0, 0);
  active = name;
  document.body.dataset.view = name;
  built[name].open?.(place, extra);
}

addEventListener("hashchange", open);
addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input")) return;
  if (e.key >= "1" && e.key <= "7") { location.hash = VIEWS[e.key - 1][0]; return; }
  if (e.key === " " && e.target.matches("button, a")) return;
  const act = built[active].keys?.[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (act) { act(e); e.preventDefault(); }
});
/* Keep the chosen day in the address, without filling the back button. */
addEventListener("pointerup", save);
addEventListener("keyup", save);
function save() {
  if (!location.hash.startsWith("#" + active) && location.hash) return;   // a screen change is on its way
  const place = built[active]?.place?.();
  if (place) history.replaceState(null, "", `#${active}/${place}`);
}

document.fonts.ready.then(open);
