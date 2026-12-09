import { keys, specs, switches, type Config, type Key } from "./config";
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const descriptions: Partial<Record<Key, string>> = {
  count: "Gesamtzahl einschließlich des Hauptglühwürmchens.",
  minDanceDuration:
    "Gilt ab der nächsten Paarbildung. Laufende Tänze behalten ihre geplante Dauer.",
  maxDanceDuration:
    "Gilt ab der nächsten Paarbildung. Stärkere Resonanz verlängert die Dauer.",
  frequencyTolerance:
    "Je größer die Toleranz, desto stärker reagieren auch unterschiedlich schnell blinkende Nachbarn.",
  distanceFalloff:
    "Bei null zählen in globaler Wahrnehmung allein die Lichtwerte.",
  attractionRange: "Wirkt bei eingeschalteter lokaler Wahrnehmung.",
  targetSwitchMargin:
    "Erforderlicher Helligkeitsvorsprung vor einem Zielwechsel.",
  pulseShape: "Höhere Werte verkürzen die hellste Phase eines Pulses.",
};
export function createPanel(change: (patch: Partial<Config>) => void) {
  const groups = new Map<string, HTMLElement>(),
    refresh: ((c: Config) => void)[] = [];
  function group(name: string) {
    if (!groups.has(name)) {
      const d = document.createElement("details"),
        s = document.createElement("summary");
      s.textContent = name;
      d.append(s);
      el("groups").append(d);
      groups.set(name, d);
    }
    return groups.get(name)!;
  }
  for (const key of keys) {
    const s = specs[key],
      label = document.createElement("label"),
      output = document.createElement("output"),
      input = document.createElement("input");
    label.className = "field";
    label.append(s.label, output, input);
    label.title =
      descriptions[key] ??
      s.label + " · " + s.min + " bis " + s.max + " " + s.unit;
    input.type = "range";
    input.min = String(s.min);
    input.max = String(s.max);
    input.step = String(s.step);
    input.setAttribute("aria-label", s.label);
    input.oninput = () => change({ [key]: Number(input.value) });
    refresh.push((c) => {
      input.value = String(c[key]);
      output.textContent =
        Number(c[key].toFixed(3)).toLocaleString("de-DE") + " " + s.unit;
    });
    group(s.group).append(label);
  }
  for (const k of Object.keys(switches) as (keyof typeof switches)[]) {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.type = "checkbox";
    label.className = "field";
    label.append(switches[k], input);
    input.onchange = () => change({ [k]: input.checked });
    group(
      k === "pairing" || k === "coupling"
        ? "Resonanz & Tanz"
        : k === "local"
          ? "Lichtanziehung"
          : "Wald & Kamera",
    ).append(label);
    refresh.push((c) => {
      input.checked = c[k];
    });
  }
  const quality = document.createElement("select"),
    ql = document.createElement("label");
  for (const v of ["Niedrig", "Mittel", "Hoch"]) quality.add(new Option(v, v));
  ql.className = "field";
  ql.append("Bildqualität", quality);
  group("Wald & Kamera").append(ql);
  quality.onchange = () =>
    change({ quality: quality.value as Config["quality"] });
  refresh.push((c) => {
    quality.value = c.quality;
  });
  const color = document.createElement("input"),
    cl = document.createElement("label");
  color.type = "color";
  cl.className = "field";
  cl.append("Nebelfarbe", color);
  group("Wald & Kamera").append(cl);
  color.oninput = () => {
    const n = parseInt(color.value.slice(1), 16),
      r = (n >> 16) / 255,
      g = ((n >> 8) & 255) / 255,
      b = (n & 255) / 255,
      m = Math.max(r, g, b),
      l = Math.min(r, g, b),
      d = m - l;
    const h = !d
      ? 0
      : m === r
        ? (g - b) / d
        : m === g
          ? 2 + (b - r) / d
          : 4 + (r - g) / d;
    change({
      backgroundHue: (((h * 60) % 360) + 360) % 360,
      backgroundSaturation: d ? (100 * d) / (1 - Math.abs(m + l - 1)) : 0,
    });
  };
  refresh.push((c) => {
    const h = c.backgroundHue / 30,
      s = c.backgroundSaturation / 100;
    const channel = (n: number) => {
      const k = (n + h) % 12;
      return Math.round(
        255 * (0.5 - s * 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1))),
      )
        .toString(16)
        .padStart(2, "0");
    };
    color.value = "#" + channel(0) + channel(8) + channel(4);
  });
  return (c: Config) => refresh.forEach((fn) => fn(c));
}
