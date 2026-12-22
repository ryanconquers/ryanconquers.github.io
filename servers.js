// The moving blocks on the Cloud Optimus page. Each block is a job, and its height is the job's size.
// The sizes come from the run saved in the Cloud Optimus repository (results.json).
const JOBS = [94, 92, 78, 76, 75, 68, 68, 55, 37, 32, 24, 18, 14, 5, 4];
// One perfect answer: the server (0 to 3) for each job. Every server ends up with 185.
const BEST = [1, 3, 0, 2, 0, 2, 1, 3, 2, 0, 3, 1, 3, 1, 2];

const box = document.getElementById("servers");
const text = document.getElementById("serversText");
const wait = ms => new Promise(done => setTimeout(done, ms));

const blocks = JOBS.map(size => {
  const block = document.createElement("div");
  block.style.setProperty("--size", size);
  block.innerHTML = `<i>${size > 13 ? size : ""}</i>`;
  return box.appendChild(block);
});
const totals = [0, 1, 2, 3].map(server => {
  const total = document.createElement("b");
  total.style.setProperty("--server", server);
  return box.appendChild(total);
});

// How many pixels tall one unit of work is. The fullest server (189) plus its number must fit in the box.
new ResizeObserver(() => box.style.setProperty("--unit", (box.clientHeight - 34) / 189 + "px")).observe(box);

// The greedy rule: give each job, largest first, to the server with the least work
function greedy() {
  const loads = [0, 0, 0, 0];
  return JOBS.map(size => {
    const server = loads.indexOf(Math.min(...loads));
    loads[server] += size;
    return server;
  });
}

// Puts the first `count` jobs on their servers, each one resting on the jobs below it
function place(plan, count = JOBS.length) {
  const loads = [0, 0, 0, 0];
  for (let i = 0; i < count; i++) {
    blocks[i].style.setProperty("--server", plan[i]);
    blocks[i].style.setProperty("--below", loads[plan[i]]);
    blocks[i].classList.remove("waiting");
    loads[plan[i]] += JOBS[i];
  }
  totals.forEach((total, server) => {
    total.textContent = loads[server] || "";
    total.style.setProperty("--below", loads[server]);
  });
}

const finish = () => text.innerHTML = `Seven jobs move, and all four servers carry 185.`;
let round = 0;
async function play() {
  const mine = ++round, plan = greedy();
  text.innerHTML = `15 jobs, 4 servers. The largest goes first, to the least busy server.`;
  blocks.forEach((block, i) => { block.className = "waiting"; block.style.setProperty("--server", plan[i]); });
  place(plan, 0);
  await wait(500);
  for (let i = 1; i <= JOBS.length; i++) {
    if (mine !== round) return;
    place(plan, i);
    await wait(170);
  }
  await wait(700);
  if (mine !== round) return;
  text.innerHTML = "Quick, but uneven. The busiest server has 189.";
  blocks.forEach((block, i) => block.classList.toggle("moved", plan[i] !== BEST[i]));
  await wait(1700);
  if (mine !== round) return;
  place(BEST);
  finish();
}

document.getElementById("again").addEventListener("click", play);
if (matchMedia("(prefers-reduced-motion: reduce)").matches) { place(BEST); finish(); }
else new IntersectionObserver((seen, watcher) => {
  if (seen[0].isIntersecting) { watcher.disconnect(); play(); }
}, { threshold: 0.6 }).observe(box);
