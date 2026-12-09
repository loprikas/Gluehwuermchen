import { expect, it } from "vitest";
import { defaults, keys, specs, validate } from "../src/config";
import { Simulation } from "../src/simulation";
import { forest } from "../src/world";

it("hält die Referenzbahn auch in einem sehr kleinen Flugraum innerhalb der Grenzen", () => {
  const c=validate({...defaults,halfExtentX:2,halfExtentY:2,halfExtentZ:2,mainMaxDeviation:1.5,
    mainWander:1.5,mainRadiusX:5,mainRadiusY:5,mainDepthAmplitude:3,mainCenterX:10,mainCenterY:-4,mainCenterZ:10});
  expect(Math.abs(c.mainCenterX)+c.mainRadiusX+c.mainWander+c.mainMaxDeviation).toBeLessThanOrEqual(2);
  expect(Math.abs(c.mainCenterY-1)+c.mainRadiusY+c.mainWander+c.mainMaxDeviation).toBeLessThanOrEqual(2);
  expect(Math.abs(c.mainCenterZ)+c.mainDepthAmplitude+c.mainMaxDeviation).toBeLessThanOrEqual(2);
});
it("bildet bei deaktivierter Aufhellung weiterhin Paare", () => {
  const c=validate({...defaults,count:2,coupling:false,frequencyMin:0.55,frequencyMax:0.55,treeCount:0});
  const sim=new Simulation(48,c);
  sim.flies[1].p.copy(sim.flies[0].p); sim.flies[1].p.x+=0.7;
  sim.step(1/60,c);
  expect(sim.flies[1].partner).toBe(0);
  expect(sim.flies[1].boost).toBe(0);
});
it("erzeugt bei abgeschalteten Kräften keine Flugbeschleunigung im freien Raum", () => {
  const c=validate({...defaults,count:2,treeCount:0,attractionStrength:0,wanderStrength:0,
    danceStrength:0,speedGain:0,drag:0,boundaryStrength:0,separationStrength:0});
  const sim=new Simulation(8,c), f=sim.flies[1];
  f.p.set(2,1,1); f.v.set(0,0,0);sim.step(1/60,c);
  expect(f.v.lengthSq()).toBe(0);
});
it.each(["min","max"] as const)("liefert endliche Zustände bei Reglerextrem %s", bound => {
  const c=validate({...Object.fromEntries(keys.map(k=>[k,specs[k][bound]])),count:8});
  const sim=new Simulation(105,c);
  for(let i=0;i<60;i++) sim.step(1/60,c);
  for(const f of sim.flies) {
    expect([...f.p.toArray(),...f.v.toArray(),f.phase,f.light,f.boost].every(Number.isFinite)).toBe(true);
    expect(f.light).toBeLessThanOrEqual(c.maxEmittedLight);
  }
});
it("erhält bestehende Baumpositionen bei einer Erhöhung der Baumzahl", () => {
  expect(forest(2,{...defaults,treeCount:11}).slice(0,10)).toEqual(forest(2,{...defaults,treeCount:10}));
});

