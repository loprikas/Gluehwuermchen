/** Bounded accumulator for a fixed 60 Hz simulation, independent of display refresh. */
export class SimulationClock {
  readonly step = 1 / 60;
  private remainder = 0;
  reset() { this.remainder = 0; }
  advance(elapsed: number, scale: number, paused: boolean, update: (dt: number) => void) {
    if (paused) { this.reset(); return; }
    this.remainder = Math.min(this.remainder + Math.min(elapsed, 0.12) * scale, this.step * 5);
    while (this.remainder + 1e-10 >= this.step) {
      update(this.step);
      this.remainder -= this.step;
    }
  }
}

