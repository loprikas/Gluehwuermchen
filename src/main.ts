import "./styles.css";
import { SimulationClock } from "./clock";
const clock = new SimulationClock();
import { defaults, presets, validate, type Config } from "./config";
import { Renderer } from "./renderer";
import { Simulation } from "./simulation";
import { forest } from "./world";
import { createPanel, el } from "./panel";

const key = "lichtschwarm.v1",
  preset = el<HTMLSelectElement>("preset"),
  seedField = el<HTMLInputElement>("seed");
let config = { ...defaults },
  seed = 24051,
  name = "Balance",
  custom = new Map<string, Config>();
let notice = 0;
function message(text: string, persistent = false) {
  clearTimeout(notice);
  el("message").textContent = text;
  el("message").hidden = false;
  if (!persistent)
    notice = window.setTimeout(() => (el("message").hidden = true), 4200);
}
function readSeed(value: unknown) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 4294967295
  )
    throw Error(
      "Der Seed muss eine ganze Zahl zwischen 0 und 4294967295 sein.",
    );
  return value;
}
try {
  const raw = localStorage.getItem(key);
  if (raw) {
    const data = JSON.parse(raw);
    if (data.version !== 1) throw Error();
    config = validate(data.config);
    seed = readSeed(data.seed);
    for (const [label, c] of Object.entries(data.custom ?? {}))
      if (!Object.hasOwn(presets, label)) custom.set(label, validate(c));
    name = typeof data.name === "string" ? data.name : "Eigene Einstellung";
  }
} catch {
  message("Lokale Einstellungen konnten nicht geladen werden.");
}
let pendingSave = 0;
function persist() {
  clearTimeout(pendingSave);
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        config,
        seed,
        name,
        custom: Object.fromEntries(custom),
      }),
    );
  } catch {
    message("Der Browser konnte die Einstellungen nicht speichern.");
  }
}
function saveSoon() {
  clearTimeout(pendingSave);
  pendingSave = window.setTimeout(persist, 250);
}
function refreshNames() {
  preset.replaceChildren();
  for (const label of [...Object.keys(presets), ...custom.keys()])
    preset.add(new Option(label, label));
  if (![...preset.options].some((o) => o.value === name))
    preset.add(new Option(name, name));
  preset.value = name;
  el("current").textContent = name;
  el<HTMLButtonElement>("rename").disabled = el<HTMLButtonElement>(
    "remove",
  ).disabled = !custom.has(name);
}
let sim = new Simulation(seed, config),
  renderer: Renderer;
const canvas = el<HTMLCanvasElement>("scene");
let rebuild = 0,
  frame = 0,
  last = 0,
  paused = false,
  lost = false;
const geometryKeys = [
  "treeCount",
  "treeWidthMin",
  "treeWidthMax",
  "treeHeightMin",
  "treeHeightMax",
  "clearingRadius",
  "mainCenterX",
  "mainCenterZ",
  "mainRadiusX",
  "mainDepthAmplitude",
  "mainWander",
  "mainMaxDeviation",
  "quality",
] as const;
function rebuildForest() {
  sim.trees = forest(seed, config);
  renderer?.setForest(sim.trees, config.quality);
}
const refreshPanel = createPanel((patch) =>
  apply({ ...config, ...patch }, "Eigene Einstellung"),
);
function apply(data: unknown, label: string) {
  const next = validate(data);
  if (geometryKeys.some((k) => next[k] !== config[k])) {
    clearTimeout(rebuild);
    rebuild = window.setTimeout(rebuildForest, 220);
  }
  config = next;
  name = label;
  refreshPanel(config);
  refreshNames();
  saveSoon();
}
preset.onchange = () => {
  const value = custom.get(preset.value) ?? presets[preset.value];
  if (value) apply(value, preset.value);
};
function restart(nextSeed: number) {
  seed = nextSeed;
  seedField.value = String(seed);
  sim = new Simulation(seed, config);
  clock.reset();
  last = 0;
  rebuildForest();
  saveSoon();
}
el("restart").onclick = () => {
  try {
    restart(readSeed(seedField.valueAsNumber));
  } catch (e) {
    message(String(e));
  }
};
el("variation").onclick = () =>
  restart(crypto.getRandomValues(new Uint32Array(1))[0]);
el("reset").onclick = () => apply(defaults, "Balance");
function chooseName(rename: boolean) {
  const label = prompt(
    "Name des Presets",
    rename ? name : "Mein Schwarm",
  )?.trim();
  if (!label || (rename && label === name)) return;
  if (
    label === "Eigene Einstellung" ||
    Object.hasOwn(presets, label) ||
    custom.has(label)
  ) {
    message("Dieser Name ist bereits vergeben.");
    return;
  }
  if (rename) custom.delete(name);
  custom.set(label, { ...config });
  name = label;
  refreshNames();
  saveSoon();
}
el("save").onclick = () => chooseName(false);
el("rename").onclick = () => chooseName(true);
el("remove").onclick = () => {
  if (custom.has(name) && confirm("Preset „" + name + "“ löschen?")) {
    custom.delete(name);
    name = "Eigene Einstellung";
    refreshNames();
    saveSoon();
  }
};
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
el("export").onclick = () =>
  download(
    new Blob([JSON.stringify({ version: 1, name, seed, config }, null, 2)], {
      type: "application/json",
    }),
    "lichtschwarm.json",
  );
const file = el<HTMLInputElement>("file");
el("import").onclick = () => file.click();
file.onchange = async () => {
  try {
    const f = file.files?.[0];
    if (!f) return;
    if (f.size > 1000000) throw Error("Datei ist zu groß.");
    const data = JSON.parse(await f.text());
    if (data?.version !== 1) throw Error("Unbekannte Schemaversion.");
    const c = validate(data.config),
      nextSeed = data.seed === undefined ? seed : readSeed(data.seed);
    apply(c, "Eigene Einstellung");
    seedField.value = String(nextSeed);
    message(
      "Parameter geladen. Der importierte Seed steht für den nächsten Neustart bereit.",
    );
  } catch (e) {
    message(
      "Import fehlgeschlagen. " +
        (e instanceof Error ? e.message : "Ungültige Datei."),
    );
  }
  file.value = "";
};
el("shot").onclick = () => {
  if (!renderer || lost) return;
  renderer.render(sim, displayConfig());
  canvas.toBlob((blob) => {
    if (blob) download(blob, "lichtschwarm-" + seed + ".png");
  }, "image/png");
};
function panel(open: boolean) {
  el("panel").hidden = !open;
  el("controls").setAttribute("aria-expanded", String(open));
}
el("controls").onclick = () => panel(el("panel").hidden);
el("close").onclick = () => {
  panel(false);
  el("controls").focus();
};
function pause() {
  paused = !paused;
  clock.reset();
  last = 0;
  document.body.classList.toggle("paused", paused);
  el("status").textContent = paused
    ? "Simulation pausiert"
    : "Simulation läuft";
  el("pause").textContent = paused ? "▶" : "Ⅱ";
  el("pause").setAttribute(
    "aria-label",
    paused ? "Simulation fortsetzen" : "Simulation pausieren",
  );
}
el("pause").onclick = pause;
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    message("Vollbild ist in dieser Ansicht nicht verfügbar.");
  }
}
el("full").onclick = fullscreen;
let entered = 0;
function present() {
  entered = performance.now();
  document.body.classList.add("present");
  (document.activeElement as HTMLElement)?.blur();
}
function wake() {
  document.body.classList.remove("present");
}
el("present").onclick = present;
window.addEventListener("pointermove", () => {
  if (performance.now() - entered > 400) wake();
});
window.addEventListener("pointerdown", wake);
window.addEventListener("keydown", (e) => {
  if (document.body.classList.contains("present")) {
    wake();
    return;
  }
  if (
    (e.target as HTMLElement).matches(
      "input,select,textarea,[contenteditable=true]",
    ) ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.repeat
  )
    return;
  if (
    e.code === "Space" &&
    !(e.target as HTMLElement).matches("button,summary")
  ) {
    e.preventDefault();
    pause();
  }
  if (e.key.toLowerCase() === "h") panel(el("panel").hidden);
  if (e.key.toLowerCase() === "f") void fullscreen();
  if (e.key.toLowerCase() === "p") present();
});
document.addEventListener("visibilitychange", () => {
  last = 0;
  clock.reset();
});
window.addEventListener("pagehide", persist);
let fps = 0,
  measure = 0,
  previousDraw = 0,
  framesMeasured = 0,
  windowTime = 0;
function displayConfig() {
  return paused ? config : sim.config;
}
function tick(now: number) {
  frame = requestAnimationFrame(tick);
  if (lost || document.hidden) return;
  const elapsed = last ? (now - last) / 1000 : 0;
  last = now;
  const started = performance.now();
  clock.advance(elapsed, config.timeScale, paused, dt => sim.step(dt, config));
  const ms = performance.now() - started;
  renderer.render(sim, displayConfig());
  if (elapsed > 0) {
    windowTime += elapsed;
    framesMeasured++;
  }
  if (windowTime >= 1) {
    fps = framesMeasured / windowTime;
    windowTime = 0;
    framesMeasured = 0;
  }
  el("debug").hidden = !config.debug;
  if (config.debug && now - previousDraw > 250) {
    previousDraw = now;
    measure = sim.flies.reduce((m, f) => Math.max(m, f.light), 0);
    el("debug").textContent =
      Math.round(fps) +
      " FPS · " +
      ms.toFixed(1) +
      " ms Simulation\n" +
      sim.flies.length +
      " Glühwürmchen · " +
      sim.pairs.length +
      " Paare\nLichtmaximum " +
      measure.toFixed(2) + " · Laufzeit " + Math.floor(sim.time/60) + " min";
  }
}
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  lost = true;
  message(
    "Grafikkontext unterbrochen. Die Simulation wartet auf die Wiederherstellung.",
    true,
  );
});
canvas.addEventListener("webglcontextrestored", () => {
  requestAnimationFrame(() => {
    renderer.dispose();
    renderer = new Renderer(canvas);
    rebuildForest();
    lost = false;
    last = 0;
    el("message").hidden = true;
  });
});
seedField.value = String(seed);
refreshNames();
refreshPanel(config);
try {
  renderer = new Renderer(canvas);
  rebuildForest();
  frame = requestAnimationFrame(tick);
} catch (e) {
  message(
    "Die Waldszene benötigt WebGL 2. Bitte Hardwarebeschleunigung im Browser aktivieren.",
    true,
  );
  console.error(e);
}
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelAnimationFrame(frame);
    renderer?.dispose();
    location.reload();
  });
