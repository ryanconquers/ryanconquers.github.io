// Movement on every page. The styles are at the end of style.css, under MOVEMENT.
const arrived = document.documentElement.classList.contains("arrived");

// 1. Split the headline into words so each one can rise on its own
const title = document.querySelector("h1");
if (!arrived) {
  title.innerHTML = title.textContent.split(" ")
    .map((word, n) => `<span class="word"><span style="--n:${n}">${word}</span></span>`).join(" ");
}

// 2. Choose what glides in, and make neighbours follow one after another
document.querySelectorAll(".prose > *:not(.bars), .also li, .table li, .facts > div, .pair figure, main > figure:not(.cover)")
  .forEach(item => {
    item.classList.add("fade");
    const place = [...item.parentElement.children].indexOf(item);
    if (item.matches("li, .facts > div, .pair figure")) item.style.setProperty("--wait", Math.min(place * 0.06, 0.4) + "s");
  });
document.querySelectorAll(".facts, .next, .row, footer").forEach(item => item.classList.add("line"));

// 3. Add the class "in" when something scrolls into view, which lets it move to its place
const watcher = new IntersectionObserver(seen => {
  for (const { isIntersecting, target } of seen) {
    if (!isIntersecting) continue;
    target.classList.add("in");
    watcher.unobserve(target);
  }
}, { rootMargin: "0px 0px -8% 0px" });
document.querySelectorAll(".card, .fade, .bars, .line").forEach(item => {
  // After a page change, what is already on screen stays still so the sliding picture lands on it
  if (arrived && item.getBoundingClientRect().top < innerHeight) item.classList.add("in");
  else watcher.observe(item);
});
// Anything still waiting at the very bottom of the page is shown too
addEventListener("scroll", () => {
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) document.querySelectorAll(".card, .fade, .bars, .line").forEach(item => item.classList.add("in"));
}, { passive: true });
