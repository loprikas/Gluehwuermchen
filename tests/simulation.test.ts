import { describe, it, expect } from "vitest";
import { defaults, validate, type Config } from "../src/config";
import { Simulation, resonance, pulse } from "../src/simulation";

const dt = 1 / 60;
function run(sim: Simulation, steps: number, c = sim.config) {
  for (let i = 0; i < steps; i++) sim.step(dt, c);
}
const quiet = (overrides: Partial<Config> = {}) =>
  validate({
    ...defaults,
    treeCount: 0,
    parameterTransitionTime: 0,
    count: 3,
    wanderStrength: 0,
    attractionStrength: 0,
    speedGain: 0,
    drag: 0,
    mainAngularSpeed: 0,
    mainRadiusX: 0,
    mainRadiusY: 0,
    mainWander: 0,
    mainFrequency: 0.5,
    frequencyMin: 0.5,
    frequencyMax: 0.5,
    ...overrides,
  });
function encounter(distance: number, extra: Partial<Config> = {}) {
  const c = quiet(extra),
    s = new Simulation(17, c);
  s.flies.forEach((f, i) => {
    f.p.set(distance * i, 1, 0);
    f.v.set(0, 0, 0);
    f.phase = 0;
    f.cooldown = 0;
  });
  s.flies[2]?.p.set(15, 1, 0);
  s.step(dt, c);
  return s;
}
describe("Konfiguration", () => {
  it("prüft Typen und koppelt abhängige Grenzen", () => {
    expect(() => validate({ count: Infinity })).toThrow();
    expect(() => validate({ fog: "ja" })).toThrow();
    const c = validate({
      count: 30000,
      speedMin: 5,
      maxSpeed: 0.1,
      pairEnterThreshold: 0.05,
      pairExitThreshold: 0.8,
      unknown: 1,
    });
    expect(c.count).toBe(1500);
    expect(c.speedMax).toBe(5);
    expect(c.maxSpeed).toBe(5);
    expect(c.pairExitThreshold).toBeLessThan(c.pairEnterThreshold);
    expect(c).not.toHaveProperty("unknown");
  });
});
describe("Schwarm", () => {
  it("bleibt bei gleichem Seed und gleicher Schrittfolge reproduzierbar", () => {
    const c = quiet({ count: 20, wanderStrength: 1 }),
      a = new Simulation(23, c),
      b = new Simulation(23, c),
      other = new Simulation(24, c);
    run(a, 90);
    run(b, 90);
    run(other, 90);
    expect(a.flies).toEqual(b.flies);
    expect(other.flies[2].p).not.toEqual(a.flies[2].p);
    expect(other.flies[2].q).not.toEqual(a.flies[2].q);
  });
  it("pulsiert bei 0,5 Hz alle zwei Sekunden und behält die Phase bei Reglerwechsel", () => {
    const c = quiet(),
      s = new Simulation(1, c),
      f = s.flies[1],
      initial = f.phase;
    run(s, 120);
    expect(pulse(initial, c)).toBeCloseTo(pulse(f.phase, c), 10);
    const previous = f.phase;
    s.step(dt, { ...c, frequencyMin: 1, frequencyMax: 1 });
    expect(Math.sin(f.phase)).toBeCloseTo(
      Math.sin(previous + 2 * Math.PI * dt),
      10,
    );
  });
  it("berechnet symmetrische Resonanz mit Frequenz- und Distanzabfall", () => {
    const near = resonance(1, 0.01, defaults);
    expect(near).toBe(resonance(1, -0.01, defaults));
    expect(near).toBeGreaterThan(resonance(1, 0.45, defaults));
    expect(near).toBeGreaterThan(resonance(2, 0.01, defaults));
    expect(resonance(4, 0, defaults)).toBe(0);
  });
  it("erhöht Boost und geplante Tanzdauer für nähere Paare", () => {
    const a = encounter(0.5),
      b = encounter(1.7);
    expect(a.flies[1].boost).toBeGreaterThan(b.flies[1].boost);
    expect(a.pairs[0].duration).toBeGreaterThan(b.pairs[0].duration);
    expect(a.flies[0].partner).toBe(1);
    expect(a.flies[1].partner).toBe(0);
  });
  it("lässt zusätzliche Helligkeit nach der Trennung abklingen", () => {
    const s = encounter(0.6, { pairing: false });
    run(s, 180);
    const boost = s.flies[1].boost;
    expect(boost).toBeGreaterThan(0.1);
    s.flies[1].p.x = -15;
    run(s, 600);
    expect(s.flies[1].boost).toBeLessThan(boost * 0.01);
    const off = encounter(0.6, { brightnessCoupling: 0 });
    run(off, 60);
    expect(off.flies[1].boost).toBe(0);
  });
  it("erzeugt eine Umlaufbewegung und löst den Tanz samt Cooldown", () => {
    const s = encounter(0.7, { minDanceDuration: 3, maxDanceDuration: 3 });
    const pair = s.pairs[0];
    run(s, 75);
    expect(s.flies[1].p.clone().sub(s.flies[0].p).dot(pair.v)).toBeGreaterThan(
      0.2,
    );
    run(s, 150);
    expect(s.pairs).toHaveLength(0);
    expect(s.flies[1].cooldown).toBeGreaterThan(0);
  });
  it("bereinigt Partner bei sinkender Anzahl und behält das Haupttier", () => {
    const s = encounter(0.6),
      main = s.flies[0];
    run(s, 60, { ...s.config, count: 1 });
    expect(s.flies).toHaveLength(1);
    expect(s.flies[0]).toBe(main);
    expect(main.partner).toBe(-1);
    expect(main.target).toBe(-1);
  });
  it("wählt global das hellste andere Tier und respektiert die lokale Sichtweite", () => {
    const c = quiet({
      pairing: false,
      minGlow: 1,
      brightnessCoupling: 0,
      mainBrightness: 10,
      attractionStrength: 1,
      tauLightPerception: 0.01,
      targetSwitchMargin: 0,
    });
    const s = new Simulation(12, c);
    s.flies[1].p.set(15, 1, 0);
    s.flies[2].p.set(15.5, 1, 0);
    run(s, 6, c);
    expect(s.flies[1].target).toBe(0);
    expect(s.flies[0].target).not.toBe(0);
    run(s, 1, { ...c, local: true, attractionRange: 2 });
    expect(s.flies[1].target).toBe(2);
  });
  it("hält die Hauptbahn und begrenzt Licht auch bei überlappenden Tieren", () => {
    const c = quiet({
      count: 20,
      attractionStrength: 10,
      maxBoost: 8,
      mainMaxDeviation: 0.2,
      mainAttractionInfluence: 1,
      maxEmittedLight: 0.5,
    });
    const s = new Simulation(56, c);
    for (const f of s.flies) f.p.set(0, 1, 0);
    run(s, 600, c);
    for (const f of s.flies) {
      expect(f.p.toArray().every(Number.isFinite)).toBe(true);
      expect(f.light).toBeLessThanOrEqual(0.5);
    }
    expect(s.deviation.length()).toBeLessThanOrEqual(0.200001);
  }, 30000);
});
