import { performance } from "node:perf_hooks";
import { defaults } from "../src/config";
import { Simulation } from "../src/simulation";

// Run the actual fixed-step core for half an exhibition hour, independent of display refresh.
const sim = new Simulation(24051, defaults);
const started = performance.now();
let highestLight = 0,
  peakPairs = 0;
for (let step = 1; step <= 108000; step++) {
  sim.step(1 / 60, defaults);
  if (step % 60 !== 0) continue;
  if (sim.flies.length !== defaults.count)
    throw Error("Teilchenzahl verändert");
  for (const f of sim.flies) {
    if (
      ![f.p.x, f.p.y, f.p.z, f.v.x, f.v.y, f.v.z, f.light, f.phase].every(
        Number.isFinite,
      )
    )
      throw Error("Ungültiger Zustand");
    if (
      f.light > defaults.maxEmittedLight ||
      (f.partner >= 0 && sim.flies[f.partner]?.partner !== f.id)
    )
      throw Error("Inkonsistenter Schwarm");
    highestLight = Math.max(highestLight, f.light);
  }
  peakPairs = Math.max(peakPairs, sim.pairs.length);
  if (step % 18000 === 0) {
    global.gc?.();
    const heapMiB = process.memoryUsage().heapUsed / 1048576;
    console.log(Math.round(sim.time / 60) + " virtuelle Minuten · JS-Heap " + heapMiB.toFixed(1) + " MiB");
  }
}
console.log(
  JSON.stringify({
    steps: 108000,
    seed: sim.seed,
    count: sim.flies.length,
    maxLight: highestLight,
    maxPairs: peakPairs,
    elapsedSeconds: (performance.now() - started) / 1000,
  }),
);
