import {expect, it} from "vitest";
import {SimulationClock} from "../src/clock";
import {defaults} from "../src/config";
import {Simulation} from "../src/simulation";

it("erzeugt bei 30, 60 und 144 Renderbildern dieselbe Sekunde Simulation", () => {
  const states = [30,60,144].map(fps => {
    const clock = new SimulationClock(), config = {...defaults,count:4};
    const swarm = new Simulation(11,config);
    for(let i=0;i<fps;i++) clock.advance(1/fps,1,false,dt=>swarm.step(dt,config));
    return swarm.flies;
  });
  expect(states[0]).toEqual(states[1]);
  expect(states[1]).toEqual(states[2]);
});

it("friert die virtuelle Zeit ein und begrenzt das Aufholen", () => {
  const clock = new SimulationClock(); let steps=0;
  clock.advance(500,3,true,()=>steps++); expect(steps).toBe(0);
  clock.advance(500,3,false,()=>steps++); expect(steps).toBe(5);
});

