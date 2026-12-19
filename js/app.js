/* Page controls for checker.html. Everything runs in the browser. Text from files is only ever added as plain text. */
"use strict";

const byId = (id) => document.getElementById(id);
const STORAGE_KEY = "caption-checker-v1";
const KNOWN_SERVICES = ["Master", "Verbit", "eStream", "Panopto"];
const TYPE_NAMES = { S: "Substitution", D: "Deletion", I: "Insertion" };
const TYPE_LABELS = { S: "Wrong word", D: "Missing", I: "Extra" };
const FIRST_ROWS = 100;

let files = []; // { name, text, video, service }
let results = {}; // results[video][service] = scored comparison
let rowsShown = FIRST_ROWS;
let choices = loadChoices(); // the user's major/minor decisions

/* ---------- Small helpers ---------- */

function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function clock(seconds) {
  return [seconds / 3600, (seconds / 60) % 60, seconds % 60]
    .map((n) => String(Math.floor(n)).padStart(2, "0"))
    .join(":");
}
function say(text) {
  byId("message").textContent = text;
}

/* ---------- Saved choices ---------- */

function loadChoices() {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")));
  } catch {
    return new Map();
  }
}
function saveChoices() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(choices)));
  } catch {
    /* storage is off: choices last until the page closes */
  }
  showSavedCount();
}
function showSavedCount() {
  byId("saved-status").textContent = choices.size === 0 ? "No saved choices." : `${choices.size} saved.`;
}
function choiceKey(video, service, error) {
  return [
    video,
    service,
    error.op,
    error.r ? error.r.raw.toLowerCase() : "",
    error.h ? error.h.raw.toLowerCase() : "",
    Math.round(error.t),
  ].join("|");
}

/* ---------- Step 1: files ---------- */

function guessDetails(path) {
  const name = path.split("/").pop();
  const base = name.replace(/\.\w+$/, "");
  const find = (text) =>
    /master|reference/i.test(text)
      ? "Master"
      : /verbit/i.test(text)
        ? "Verbit"
        : /panopto|panoto|captions_english/i.test(text)
          ? "Panopto"
          : /estream|whisper|whiser|editedmp4/i.test(text)
            ? "eStream"
            : "";
  const folders = path.split("/").slice(1, -1).join("/"); // skip the top folder: its name may mention a service
  const video = (base.match(/^[A-Za-z0-9]+?(?=Edited|[_\-. ]|$)/) || [base])[0];
  const rest = base.slice(video.length).replace(/^[_\-. ]+/, "");
  return { video, service: find(name) || find(folders) || rest || "Other" };
}
async function addFiles(list) {
  let skipped = 0,
    repeated = 0;
  for (const file of list) {
    const path = file.webkitRelativePath || file.name;
    if (!/\.(srt|vtt|txt)$/i.test(path)) continue;
    const text = await file.text();
    if (CapEngine.parse(text).length === 0) {
      skipped++;
      continue;
    }
    if (files.some((f) => f.text === text)) {
      repeated++;
      continue;
    }
    files.push({ name: path, text, ...guessDetails(path) });
  }
  drawFiles();
  say(
    `${files.length} caption files ready.` +
      (skipped ? ` ${skipped} skipped: no timings found.` : "") +
      (repeated ? ` ${repeated} skipped: same content as another file.` : ""),
  );
}
function drawFiles() {
  byId("file-area").hidden = files.length === 0;
  byId("file-list").replaceChildren(
    ...files.map((file, index) => {
      const row = make("tr");
      const input = (field, size) => {
        const box = make("input");
        box.value = file[field];
        box.size = size;
        box.setAttribute("aria-label", `${field === "video" ? "Video" : "Service"} for ${file.name}`);
        box.addEventListener("change", () => {
          file[field] = box.value.trim();
        });
        return box;
      };
      const service = input("service", 14);
      service.setAttribute("list", "service-names");
      const remove = make("button", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      remove.addEventListener("click", () => {
        files.splice(index, 1);
        drawFiles();
        say(`Removed ${file.name}.`);
        byId("folder").focus();
      });
      row.append(make("td", file.name));
      for (const control of [input("video", 10), service, remove]) {
        const cell = make("td");
        cell.append(control);
        row.append(cell);
      }
      return row;
    }),
  );
}
function clearAll() {
  files = [];
  results = {};
  drawFiles();
  drawResults();
}

/* ---------- Step 2: compare ---------- */

async function compareAll() {
  const problems = [];
  results = {};
  say("Comparing...");
  await new Promise((done) => setTimeout(done, 30)); // let the message appear
  for (const video of new Set(files.map((f) => f.video))) {
    const group = files.filter((f) => f.video === video);
    const masters = group.filter((f) => f.service.toLowerCase() === "master");
    if (masters.length !== 1) {
      problems.push(`${video} needs one Master file, but has ${masters.length}.`);
      continue;
    }
    const done = new Map();
    for (const file of group.filter((f) => f !== masters[0])) {
      if (done.has(file.service)) {
        problems.push(`${video} has two files for ${file.service}. Only the first was used.`);
        continue;
      }
      const result = CapEngine.score(masters[0].text, file.text);
      result.ops.forEach((step, index) => {
        step.index = index;
        step.t = (step.r || step.h).t;
        step.guess = step.sev;
        if (step.op !== "=" && choices.has(choiceKey(video, file.service, step)))
          step.sev = choices.get(choiceKey(video, file.service, step));
      });
      done.set(file.service, result);
    }
    if (done.size) results[video] = Object.fromEntries(done);
    else problems.push(`${video} has a master but no captions to compare.`);
  }
  say(problems.length ? problems.join(" ") : "Done. The results are below.");
  drawResults();
  if (Object.keys(results).length) byId("results-title").focus();
}

/* ---------- Results ---------- */

function serviceNames() {
  const order = (name) => {
    const i = KNOWN_SERVICES.indexOf(name);
    return i < 0 ? 99 : i;
  };
  return [...new Set(Object.values(results).flatMap((r) => Object.keys(r)))].sort(
    (a, b) => order(a) - order(b) || a.localeCompare(b),
  );
}
function summaryRows() {
  const rows = [],
    totals = new Map();
  for (const video of Object.keys(results))
    for (const service of serviceNames()) {
      const result = results[video][service];
      if (!result) continue;
      rows.push({ video, service, score: CapEngine.summarise(result.ops, result.N) });
      const total = totals.get(service) || { ops: [], N: 0 };
      totals.set(service, { ops: total.ops.concat(result.ops), N: total.N + result.N });
    }
  if (Object.keys(results).length > 1)
    for (const [service, total] of totals)
      rows.push({ video: "All videos", service, score: CapEngine.summarise(total.ops, total.N), total: true });
  return rows;
}
function scoreCells(s) {
  return [
    s.N,
    s.wer.toFixed(2),
    s.wwer.toFixed(2),
    s.wordWer.toFixed(2),
    (s.majorRate * 10).toFixed(1),
    s.filler + s.repeat,
  ];
}
function drawSummary() {
  byId("summary").replaceChildren(
    ...summaryRows().map((item) => {
      const row = make("tr", null, item.total ? "total" : "");
      const heading = make("th", item.video);
      heading.scope = "row";
      row.append(heading, make("td", item.service), ...scoreCells(item.score).map((value) => make("td", value, "num")));
      return row;
    }),
  );
}
function drawDoubts() {
  const rows = [];
  for (const video of Object.keys(results))
    for (const step of CapEngine.masterDoubts(Object.values(results[video]))) {
      const row = make("tr");
      row.append(
        make("td", video),
        make("td", clock(step.t)),
        make("td", step.r ? step.r.raw : "(nothing)"),
        make("td", step.h ? step.h.raw : "(nothing)"),
      );
      rows.push(row);
    }
  byId("doubt-list").replaceChildren(...rows);
  byId("doubts").hidden = rows.length === 0;
}
function drawResults() {
  const ready = Object.keys(results).length > 0;
  byId("results").hidden = byId("review").hidden = !ready;
  byId("doubts").hidden = true;
  if (!ready) return;
  drawSummary();
  drawDoubts();
  byId("pick-video").replaceChildren(...Object.keys(results).map((v) => make("option", v)));
  drawServicePicker();
}

/* ---------- Review ---------- */

function drawServicePicker() {
  captionRecording();
  const video = byId("pick-video").value,
    picker = byId("pick-service"),
    before = picker.value;
  const names = serviceNames().filter((s) => results[video][s]);
  picker.replaceChildren(...names.map((s) => make("option", s)));
  if (names.includes(before)) picker.value = before;
  rowsShown = FIRST_ROWS;
  drawErrors();
}
const FILTERS = {
  major: (e) => e.sev === 2,
  minor: (e) => e.sev === 1 && e.cls === "word",
  filler: (e) => e.sev > 0 && e.cls !== "word",
  ignored: (e) => e.sev === 0,
  all: () => true,
};
function nearbyWords(ops, index, direction) {
  const words = [];
  for (let i = index + direction; words.length < 5 && i >= 0 && i < ops.length; i += direction) {
    if (ops[i].r && ops[i].r.raw !== words[words.length - 1]) words.push(ops[i].r.raw);
  }
  return (direction < 0 ? words.reverse() : words).join(" ");
}
function sameError(a, b) {
  return a.op === b.op && (a.r ? a.r.n : "") === (b.r ? b.r.n : "") && (a.h ? a.h.n : "") === (b.h ? b.h.n : "");
}
function drawErrors() {
  const video = byId("pick-video").value,
    service = byId("pick-service").value;
  const { ops } = results[video][service];
  const list = ops.filter((e) => e.op !== "=" && FILTERS[byId("pick-kind").value](e));
  byId("error-count").textContent = `${list.length} errors in this list for ${video}, ${service}`;
  byId("show-more").hidden = list.length <= rowsShown;
  if (list.length === 0) {
    const empty = make("td", "Nothing in this list. Choose another service or type of error.");
    empty.colSpan = 6;
    const row = make("tr");
    row.append(empty);
    byId("error-list").replaceChildren(row);
    return;
  }
  byId("error-list").replaceChildren(...list.slice(0, rowsShown).map((error) => errorRow(error, ops, video, service)));
}
function errorRow(error, ops, video, service) {
  const row = make("tr"),
    time = make("td"),
    context = make("td"),
    count = make("td");
  if (byId("player").hidden) time.textContent = clock(error.t);
  else {
    const play = make("button", `Play ${clock(error.t)}`);
    play.type = "button";
    play.addEventListener("click", () => {
      const p = byId("player");
      p.currentTime = Math.max(0, error.t - 2);
      p.play();
    });
    time.append(play);
  }
  context.append(
    nearbyWords(ops, error.index, -1) + " ",
    make("b", error.r ? error.r.raw : "(extra)"),
    " " + nearbyWords(ops, error.index, 1),
  );
  const select = make("select");
  for (const [value, label] of [
    ["2", "Major"],
    ["1", "Minor"],
    ["0", "Not counted"],
  ]) {
    const o = make("option", label);
    o.value = value;
    select.append(o);
  }
  select.value = String(error.sev);
  select.setAttribute("aria-label", `Count ${error.r ? error.r.raw : error.h.raw} at ${clock(error.t)} as`);
  const choose = (item, value) => {
    item.sev = value;
    const key = choiceKey(video, service, item);
    if (value === item.guess) choices.delete(key);
    else choices.set(key, value);
  };
  const matches = ops.filter((e) => e.op !== "=" && sameError(e, error));
  select.addEventListener("change", () => {
    choose(error, Number(select.value));
    saveChoices();
    drawSummary();
    if (matches.length > 1 && !count.querySelector("button")) {
      const all = make("button", `Apply to all ${matches.length} like this`);
      all.type = "button";
      all.addEventListener("click", () => {
        matches.forEach((m) => choose(m, Number(select.value)));
        saveChoices();
        drawSummary();
        drawErrors();
        byId("saved-status").textContent = `Changed ${matches.length} errors.`;
        byId("pick-kind").focus();
      });
      count.append(" ", all);
      byId("saved-status").textContent += ` You can apply this to all ${matches.length} errors like it.`;
    }
  });
  count.append(select);
  row.append(
    time,
    make("td", TYPE_LABELS[error.op]),
    make("td", error.r ? error.r.raw : ""),
    make("td", error.h ? error.h.raw : ""),
    context,
    count,
  );
  return row;
}

/* Shows the master transcript as captions on the recording. */
function captionRecording() {
  const player = byId("player");
  if (player.hidden) return;
  const track = player.textTracks[0] || player.addTextTrack("captions", "Master transcript", "en-GB");
  track.mode = "showing";
  while (track.cues && track.cues.length) track.removeCue(track.cues[0]);
  const video = byId("pick-video").value;
  const master = files.find((f) => f.video === video && f.service.toLowerCase() === "master");
  if (!master) return;
  for (const cue of CapEngine.parse(master.text)) {
    if (cue.end > cue.start) track.addCue(new VTTCue(cue.start, cue.end, cue.text));
  }
}

/* ---------- Downloads ---------- */

function csvCell(value) {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; // stop Excel from running caption text as a formula
  return `"${text.replace(/"/g, '""')}"`;
}
function download(name, rows) {
  const link = make("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function resultsTable() {
  return [
    [
      "Video",
      "Service",
      "Words in master",
      "WER %",
      "Weighted error rate %",
      "WER % without fillers",
      "Major errors per 1,000 words",
      "Fillers and repeats",
    ],
    ...summaryRows().map((r) => [r.video, r.service, ...scoreCells(r.score)]),
  ];
}
function logTable() {
  const rows = [
    ["Video", "Service", "Time", "Error type", "Number of errors", "Weighting", "Kind", "Master", "Captions"],
  ];
  for (const [video, services] of Object.entries(results))
    for (const [service, result] of Object.entries(services))
      for (const e of result.ops) {
        if (e.op !== "=")
          rows.push([
            video,
            service,
            clock(e.t),
            TYPE_NAMES[e.op],
            1,
            e.sev,
            e.cls,
            e.r ? e.r.raw : "",
            e.h ? e.h.raw : "",
          ]);
      }
  return rows;
}

/* ---------- Start ---------- */

async function useSample() {
  clearAll();
  files = SAMPLE_FILES.map((f) => ({ ...f, ...guessDetails(f.name) }));
  drawFiles();
  await compareAll();
}
byId("service-names").append(
  ...KNOWN_SERVICES.map((name) => {
    const o = make("option");
    o.value = name;
    return o;
  }),
);
for (const id of ["folder", "files"])
  byId(id).addEventListener("change", async (event) => {
    await addFiles(event.target.files);
    event.target.value = "";
  });
byId("sample").addEventListener("click", useSample);
byId("compare").addEventListener("click", compareAll);
byId("start-again").addEventListener("click", () => {
  clearAll();
  say("All files removed.");
  byId("folder").focus();
});
byId("pick-video").addEventListener("change", drawServicePicker);
for (const id of ["pick-service", "pick-kind"])
  byId(id).addEventListener("change", () => {
    rowsShown = FIRST_ROWS;
    drawErrors();
  });
byId("show-more").addEventListener("click", () => {
  rowsShown += 200;
  drawErrors();
});
byId("recording").addEventListener("change", (event) => {
  const player = byId("player"),
    file = event.target.files[0];
  if (player.src) URL.revokeObjectURL(player.src);
  if (file) player.src = URL.createObjectURL(file);
  else player.removeAttribute("src");
  player.hidden = !file;
  captionRecording();
  drawErrors();
});
byId("download-results").addEventListener("click", () => download("caption-results.csv", resultsTable()));
byId("download-log").addEventListener("click", () => download("caption-error-log.csv", logTable()));
byId("clear-saved").addEventListener("click", () => {
  choices = new Map();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing was stored */
  }
  for (const services of Object.values(results))
    for (const result of Object.values(services))
      result.ops.forEach((e) => {
        e.sev = e.guess;
      });
  if (Object.keys(results).length) {
    drawSummary();
    drawErrors();
  }
  showSavedCount();
});
showSavedCount();
if (location.hash === "#sample") useSample();
