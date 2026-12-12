"use strict";

// The page plays a plan made by the server. It keeps its own clock, so a
// session carries on if the server goes away. All choosing happens on the
// server; this file only plays, times and reports.

const $ = (id) => document.getElementById(id);
const video = $("video");
const audio = $("audio");
const players = [video, audio];

const params = new URLSearchParams(location.search);
// ?speed=60 runs the stage clock sixty times faster. For checking transitions.
const speed = Math.max(1, Number(params.get("speed")) || 1);

const START_TIMEOUT_MS = 25000; // An item that has not started by now is skipped.
const PROGRESS_EVERY_MS = 15000;
const TAIL_S = 10; // Every stage ends with a short fade instead of a cut.
const FADE_FLOOR = 0.08;
const AWAKE_MS = 6000;
// An empty WAV. Playing it inside a tap is what lets later plays start unprompted.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

let plan = null;
let stageIdx = -1;
let itemIdx = -1;
let stageStart = 0;
let el = null; // The media element playing the current item.
let started = false; // Has the current item produced sound or picture yet?
let pendingSeek = 0;
let deadline = Infinity;
let lastProgress = 0;
let needsTap = false;
let timer = null;
let awakeTimer = null;

const stage = () => plan.stages[stageIdx];
const item = () => stage().queue[itemIdx];
const elapsed = () => ((Date.now() - stageStart) / 1000) * speed;

function post(path, body) {
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Reports are best effort: the server may be asleep, and the night goes on.
// They carry the item's group and chapter because the hosted server keeps no
// memory of the plans it handed out.
function report(type) {
  const { id, group, serial_index } = item();
  const position_s = el && Number.isFinite(el.currentTime) ? el.currentTime : 0;
  post("/api/event", { type, id, group, serial_index, position_s }).catch(() => {});
}

function show(screen) {
  document.body.dataset.screen = screen;
}

function targetVolume() {
  const total = stage().minutes * 60;
  const t = elapsed();
  let volume = stage().fade ? Math.max(FADE_FLOOR, 1 - t / total) : 1;
  const left = total - t;
  if (left < TAIL_S) volume *= Math.max(0, left / TAIL_S);
  return Math.min(1, Math.max(0, volume));
}

function playItem() {
  const it = item();
  const next = it.kind === "video" ? video : audio;
  for (const m of players) {
    if (m !== next && m.hasAttribute("src")) {
      m.pause();
      m.removeAttribute("src");
      m.load();
    }
  }
  el = next;
  started = false;
  pendingSeek = it.start_s;
  deadline = Date.now() + START_TIMEOUT_MS;
  lastProgress = Date.now();
  el.loop = it.loop;
  el.src = it.url;
  el.volume = targetVolume();
  document.body.classList.toggle("has-video", it.kind === "video");
  $("title").textContent = it.title;
  $("credit").textContent = it.credit_url ? "source" : "";
  $("credit").href = it.credit_url || "#";
  el.play().catch((err) => {
    // No tap yet (the ?buzz= bookmark). Other failures arrive as error events
    // or run into the start deadline.
    if (err.name === "NotAllowedError" && el === next) waitForTap();
  });
}

function waitForTap() {
  needsTap = true;
  document.body.classList.add("awake");
  $("title").textContent = "Tap anywhere to begin";
}

function nextItem(rejectedGroup) {
  const queue = stage().queue;
  let i = itemIdx + 1;
  while (rejectedGroup && i < queue.length && queue[i].group === rejectedGroup) i++;
  if (i >= queue.length) return enterStage(stageIdx + 1);
  itemIdx = i;
  playItem();
}

function enterStage(i) {
  if (i >= plan.stages.length) return finish();
  stageIdx = i;
  itemIdx = -1;
  stageStart = Date.now();
  document.body.classList.toggle("dim", stage().dim);
  $("stage").textContent = stage().label;
  nextItem();
}

// Leave the stage early or on time, keeping the book's place.
function advanceStage() {
  if (started && item().serial_index !== null) report("progress");
  enterStage(stageIdx + 1);
}

function finish() {
  clearInterval(timer);
  plan = null;
  el = null;
  for (const m of players) {
    m.pause();
    m.removeAttribute("src");
    m.load();
  }
  document.body.classList.remove("has-video", "awake");
  document.body.classList.add("dim");
  show("end");
}

// Runs every second, and on every timeupdate: phones slow timers down when
// locked, but playing media keeps reporting its time.
function tick() {
  if (!plan || !el || needsTap) return;
  if (elapsed() >= stage().minutes * 60) return advanceStage();
  if (Date.now() > deadline) return nextItem();
  el.volume = targetVolume();
  if (started && item().serial_index !== null && Date.now() - lastProgress >= PROGRESS_EVERY_MS) {
    lastProgress = Date.now();
    report("progress");
  }
}

for (const m of players) {
  m.addEventListener("loadedmetadata", () => {
    if (m === el && pendingSeek > 0) {
      m.currentTime = pendingSeek;
      pendingSeek = 0;
    }
  });
  m.addEventListener("playing", () => {
    if (m !== el || !plan) return;
    deadline = Infinity;
    if (!started) {
      started = true;
      report("started");
    }
  });
  m.addEventListener("ended", () => {
    if (m !== el || !plan) return;
    report("finished");
    nextItem();
  });
  m.addEventListener("error", () => {
    if (m !== el || !plan) return;
    nextItem();
  });
  m.addEventListener("timeupdate", () => {
    if (m === el) tick();
  });
}

async function begin(buzz) {
  // Must happen inside the tap, before anything is awaited.
  for (const m of players) {
    m.src = SILENCE;
    m.play().catch(() => {});
  }
  $("status").textContent = "Finding something for tonight...";
  try {
    const response = await post("/api/session", { buzz });
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    plan = await response.json();
  } catch (err) {
    $("status").textContent = `Could not start: ${err.message}`;
    return;
  }
  $("status").textContent = "";
  show("player");
  enterStage(0);
  timer = setInterval(tick, 1000);
}

$("skip").addEventListener("click", () => {
  if (!plan) return;
  report("skipped");
  nextItem(item().group);
});
$("sleepier").addEventListener("click", () => plan && advanceStage());
$("stop").addEventListener("click", () => {
  if (!plan) return;
  if (started && item().serial_index !== null) report("progress");
  finish();
});

// On the black screen a tap shows the controls for a few seconds. This listens
// for click, not pointerdown, so the tap that wakes them cannot also press one.
document.addEventListener("click", () => {
  if (!plan) return;
  if (needsTap) {
    needsTap = false;
    stageStart = Date.now();
    deadline = Date.now() + START_TIMEOUT_MS;
    $("title").textContent = item().title;
    el.play().catch(() => {});
  }
  document.body.classList.add("awake");
  clearTimeout(awakeTimer);
  awakeTimer = setTimeout(() => document.body.classList.remove("awake"), AWAKE_MS);
});

async function init() {
  try {
    const response = await fetch("/api/profiles");
    for (const profile of await response.json()) {
      const button = document.createElement("button");
      button.type = "button";
      const label = document.createElement("span");
      label.textContent = profile.label;
      const length = document.createElement("small");
      length.textContent = `${profile.minutes} min`;
      button.append(label, length);
      button.addEventListener("click", () => begin(profile.buzz));
      $("choices").append(button);
    }
  } catch (err) {
    $("status").textContent = "The Somnus server is not answering.";
    return;
  }
  const buzz = params.get("buzz");
  if (buzz) begin(buzz);
}

init();
