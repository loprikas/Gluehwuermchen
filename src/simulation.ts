import { Vector3 as V } from "three";
import { keys, type Config } from "./config";
import { forest, randomGenerator, type Tree } from "./world";

const turn = Math.PI * 2;
const cellKey = (x: number, y: number, z: number) =>
  (x + 256) * 1048576 + (y + 256) * 1024 + z + 256;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (dt: number, tau: number) =>
  tau > 0 ? -Math.expm1(-dt / tau) : 1;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export function resonance(distance: number, difference: number, c: Config) {
  const x = clamp(distance / c.interactionRadius, 0, 1);
  return (
    Math.exp(-0.5 * (difference / c.frequencyTolerance) ** 2) *
    (1 - x * x * (3 - 2 * x))
  );
}
export function pulse(phase: number, c: Config) {
  return mix(c.minGlow, 1, ((1 + Math.sin(phase)) / 2) ** c.pulseShape);
}
class Fly {
  p = new V();
  v = new V();
  force = new V();
  release = new V();
  frequency = 0;
  phase = 0;
  boost = 0;
  light = 0;
  seen = 0;
  size = 0;
  influence = 0;
  partner = -1;
  target = -1;
  cooldown = 0;
  releasing = 0;
  fade = 1;
  constructor(
    readonly id: number,
    readonly q: number[],
  ) {}
}
type Pair = {
  a: Fly;
  b: Fly;
  age: number;
  duration: number;
  weak: number;
  end: number;
  angle: number;
  u: V;
  v: V;
  initial: number;
};
const scratch = new V(),
  offset = new V(),
  center = new V(),
  tangent = new V();
export class Simulation {
  flies: Fly[] = [];
  pairs: Pair[] = [];
  trees: Tree[];
  time = 0;
  angle = 0;
  deviation = new V();
  config: Config;
  private random: () => number;
  private grid = new Map<number, Fly[]>();
  private candidates: [Fly, Fly, number][] = [];
  private noiseTime = 0;
  private driftTime = 0;
  constructor(
    readonly seed: number,
    c: Config,
  ) {
    this.config = { ...c };
    this.random = randomGenerator(seed);
    this.trees = forest(seed, c);
    this.resize(c.count, true);
    this.flies[0].p.set(
      c.mainCenterX + c.mainRadiusX,
      c.mainCenterY,
      c.mainCenterZ,
    );
    this.step(0, c);
  }
  getSnapshot() {
    return this.flies as readonly Fly[];
  }
  private resize(count: number, initial = false) {
    const c = this.config,
      r = this.random;
    while (this.flies.length < count) {
      const f = new Fly(this.flies.length, Array.from({ length: 7 }, r));
      f.phase = r() * turn;
      for (let attempt = 0; attempt < 24; attempt++) {
        f.p.set(
          (2 * r() - 1) * c.halfExtentX,
          1 + (2 * r() - 1) * c.halfExtentY,
          (2 * r() - 1) * c.halfExtentZ,
        );
        if (
          !this.trees.some(
            (t) => Math.hypot(f.p.x - t.x, f.p.z - t.z) < t.radius + 0.2,
          )
        )
          break;
      }
      f.v
        .set(r() - 0.5, r() - 0.5, r() - 0.5)
        .normalize()
        .multiplyScalar(mix(c.speedMin, c.speedMax, f.q[2]));
      f.fade = initial ? 1 : 0;
      this.flies.push(f);
    }
  }
  private neighbors(c: Config) {
    const size = c.interactionRadius;
    this.grid.clear();
    this.candidates.length = 0;
    for (const f of this.flies) {
      if (f.id >= c.count) continue;
      const x = Math.floor(f.p.x / size),
        y = Math.floor(f.p.y / size),
        z = Math.floor(f.p.z / size);
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++)
          for (let k = z - 1; k <= z + 1; k++) {
            const cell = this.grid.get(cellKey(i, j, k));
            if (!cell) continue;
            for (const other of cell) {
              const d = f.p.distanceTo(other.p);
              if (d >= size) continue;
              const weight = resonance(d, f.frequency - other.frequency, c);
              f.influence += weight;
              other.influence += weight;
              if (
                c.pairing &&
                weight >= c.pairEnterThreshold &&
                f.partner < 0 &&
                other.partner < 0 &&
                !f.cooldown &&
                !other.cooldown
              )
                this.candidates.push([other, f, weight]);
              if (d < c.separationRadius) {
                scratch.subVectors(f.p, other.p);
                if (!d) scratch.set(1, 0, 0);
                scratch
                  .normalize()
                  .multiplyScalar(
                    c.separationStrength * (1 - d / c.separationRadius),
                  );
                f.force.add(scratch);
                other.force.sub(scratch);
              }
            }
          }
      const key = cellKey(x, y, z),
        cell = this.grid.get(key);
      if (cell) cell.push(f);
      else this.grid.set(key, [f]);
    }
  }
  private dances(dt: number, c: Config) {
    this.candidates.sort(
      (a, b) => b[2] - a[2] || a[0].id - b[0].id || a[1].id - b[1].id,
    );
    for (const [a, b, w] of this.candidates) {
      if (a.partner >= 0 || b.partner >= 0) continue;
      a.partner = b.id;
      b.partner = a.id;
      const u = new V().subVectors(b.p, a.p).normalize();
      if (!u.lengthSq()) u.set(1, 0, 0);
      const v = new V(
        this.random() - 0.5,
        this.random() - 0.5,
        this.random() - 0.5,
      )
        .cross(u)
        .normalize();
      this.pairs.push({
        a,
        b,
        u,
        v,
        initial: w,
        angle: 0,
        age: 0,
        end: -1,
        weak: 0,
        duration: mix(c.minDanceDuration, c.maxDanceDuration, w),
      });
    }
    for (let i = this.pairs.length - 1; i >= 0; i--) {
      const pair = this.pairs[i],
        { a, b, u, v } = pair,
        d = a.p.distanceTo(b.p);
      pair.age += dt;
      pair.angle = (pair.angle + c.danceAngularSpeed * dt) % turn;
      const w = resonance(d, a.frequency - b.frequency, c);
      pair.weak = w < c.pairExitThreshold ? pair.weak + dt : 0;
      if (
        pair.end < 0 &&
        (pair.age >= pair.duration ||
          !c.pairing ||
          d > c.interactionRadius * 1.3 ||
          (w < c.pairExitThreshold && pair.weak >= c.pairExitHoldTime))
      )
        pair.end = 0;
      if (pair.end >= 0) pair.end += dt;
      if (pair.end >= c.danceFadeTime || b.id >= c.count || a.id >= c.count) {
        b.release.subVectors(b.p, a.p).normalize();
        a.release.copy(b.release).negate();
        a.releasing = b.releasing = c.releaseDuration;
        a.cooldown = b.cooldown = c.pairCooldown;
        a.partner = b.partner = -1;
        this.pairs.splice(i, 1);
        continue;
      }
      center.copy(a.p);
      if (a.id !== 0) center.lerp(b.p, 0.5);
      const cos = Math.cos(pair.angle),
        sin = Math.sin(pair.angle);
      offset
        .copy(u)
        .multiplyScalar(cos)
        .addScaledVector(v, sin)
        .multiplyScalar(c.danceRadius);
      tangent
        .copy(v)
        .multiplyScalar(cos)
        .addScaledVector(u, -sin)
        .multiplyScalar(c.danceRadius * c.danceAngularSpeed);
      const envelope = Math.min(
        1,
        pair.age / c.danceFadeTime,
        1 - Math.max(0, pair.end) / c.danceFadeTime,
      );
      for (const f of [a, b]) {
        if (!f.id) continue;
        const sign = f === a ? -1 : 1;
        scratch
          .copy(center)
          .addScaledVector(offset, sign)
          .sub(f.p)
          .multiplyScalar(c.dancePositionGain)
          .addScaledVector(tangent, sign)
          .sub(f.v)
          .multiplyScalar(c.danceVelocityGain)
          .clampLength(0, c.danceStrength)
          .multiplyScalar(envelope * (0.5 + 0.5 * w));
        f.force.add(scratch);
      }
    }
  }
  step(dt: number, target: Config) {
    const c = this.config,
      smoothing = smooth(dt, target.parameterTransitionTime);
    for (const k of keys) c[k] = mix(c[k], target[k], smoothing);
    Object.assign(c, {
      count: target.count,
      pairing: target.pairing,
      coupling: target.coupling,
      local: target.local,
      bloom: target.bloom,
      fog: target.fog,
      trails: target.trails,
      drift: target.drift,
      quality: target.quality,
      debug: target.debug,
    });
    this.time += dt;
    this.noiseTime += dt * c.wanderRate;
    this.driftTime += dt * c.frequencyDriftRate;
    this.resize(c.count);
    for (const f of this.flies) {
      f.fade = clamp(f.fade + (f.id < c.count ? 1 : -1) * dt * 3, 0, 1);
      f.cooldown = Math.max(0, f.cooldown - dt);
      f.influence = 0;
      f.force.set(0, 0, 0);
      f.frequency = f.id
        ? mix(c.frequencyMin, c.frequencyMax, f.q[0]) *
          (1 +
            (c.frequencyDrift / 100) *
              Math.sin(this.driftTime * turn + f.q[4] * turn))
        : c.mainFrequency;
      f.phase = (f.phase + turn * f.frequency * dt) % turn;
      f.size = f.id ? mix(c.sizeMin, c.sizeMax, f.q[3]) : c.mainSize;
    }
    this.neighbors(c);
    this.dances(dt, c);
    while (
      this.flies.length > c.count &&
      this.flies[this.flies.length - 1].fade === 0
    )
      this.flies.pop();
    let first: Fly | undefined, second: Fly | undefined;
    for (const f of this.flies) {
      const boost = c.coupling ? 1 - Math.exp(-c.brightnessCoupling * f.influence) : 0;
      f.boost = mix(
        f.boost,
        boost,
        smooth(dt, boost > f.boost ? c.boostRiseTime : c.boostDecayTime),
      );
      const own =
        (f.id
          ? mix(c.brightnessMin, c.brightnessMax, f.q[1])
          : c.mainBrightness) * pulse(f.phase, c);
      f.light =
        Math.min(c.maxEmittedLight, own * (1 + c.maxBoost * f.boost)) * f.fade;
      f.seen =
        dt === 0
          ? f.light
          : mix(f.seen, f.light, smooth(dt, c.tauLightPerception));
      if (f.id >= c.count) continue;
      if (!first || f.seen > first.seen) {
        second = first;
        first = f;
      } else if (!second || f.seen > second.seen) second = f;
    }
    for (const f of this.flies) {
      const score = (o: Fly | undefined) => {
        if (!o || o === f || o.id >= c.count) return -1;
        const d2 = f.p.distanceToSquared(o.p);
        if (c.local && d2 > c.attractionRange ** 2) return -1;
        return (
          o.seen / (1 + (c.distanceFalloff * d2) / c.referenceDistance ** 2)
        );
      };
      let best = first === f ? second : first;
      if (c.local || c.distanceFalloff > 0) {
        best = undefined;
        let high = -1;
        const consider = (o: Fly) => {
          const s = score(o);
          if (s > high || (s >= 0 && s === high && best && o.id < best.id)) {
            high = s;
            best = o;
          }
        };
        const cells = Math.ceil(c.attractionRange / c.interactionRadius);
        if (c.local && (2 * cells + 1) ** 3 < this.flies.length) {
          const x = Math.floor(f.p.x / c.interactionRadius),
            y = Math.floor(f.p.y / c.interactionRadius),
            z = Math.floor(f.p.z / c.interactionRadius);
          for (let i = x - cells; i <= x + cells; i++)
            for (let j = y - cells; j <= y + cells; j++)
              for (let k = z - cells; k <= z + cells; k++) {
                const bucket = this.grid.get(cellKey(i, j, k));
                if (bucket) for (const other of bucket) consider(other);
              }
        } else for (const other of this.flies) consider(other);
      }
      const old = this.flies[f.target];
      if (
        old &&
        score(old) >= 0 &&
        score(best) <= score(old) * (1 + c.targetSwitchMargin / 100)
      )
        best = old;
      f.target = best?.id ?? -1;
      scratch.set(0, 0, 0);
      if (best) {
        const s = score(best),
          d = f.p.distanceTo(best.p);
        scratch
          .subVectors(best.p, f.p)
          .multiplyScalar(
            (c.attractionStrength * s) /
              (s + c.lightReference) /
              Math.max(c.targetSoftRadius, d),
          );
      }
      if (!f.id) {
        this.deviation.lerp(
          scratch
            .multiplyScalar(c.mainAttractionInfluence)
            .clampLength(0, c.mainMaxDeviation),
          smooth(dt, 0.6),
        );
        continue;
      }
      const bound = f.partner >= 0;
      f.force.addScaledVector(scratch, bound ? c.danceAttractionMultiplier : 1);
      const t = this.noiseTime,
        seed = f.q[4] * 113;
      scratch.set(
        Math.sin(t + seed) + 0.4 * Math.cos(1.7 * t - seed),
        Math.sin(0.71 * t + seed * 3),
        Math.cos(1.13 * t + seed * 7),
      );
      f.force.addScaledVector(
        scratch,
        c.wanderStrength * (bound ? c.danceWanderMultiplier : 1),
      );
      const speed = f.v.length(),
        wanted =
          mix(c.speedMin, c.speedMax, f.q[2]) *
          (bound ? c.danceSpeedMultiplier : 1);
      if (speed > 0)
        f.force.addScaledVector(f.v, ((wanted - speed) * c.speedGain) / speed);
      if (f.releasing > 0) {
        f.force.addScaledVector(
          f.release,
          c.releaseStrength *
            Math.min(1, f.releasing / Math.max(0.001, c.releaseDuration)),
        );
        f.releasing = Math.max(0, f.releasing - dt);
      }
      for (const [axis, extent] of axes) {
        const pos = f.p[axis] - (axis === "y" ? 1 : 0);
        f.force[axis] -=
          Math.sign(pos) *
          c.boundaryStrength *
          Math.max(
            0,
            (Math.abs(pos) - c[extent] + c.boundaryMargin) / c.boundaryMargin,
          );
      }
      for (const tree of this.trees) {
        if (f.p.y > tree.height - 8) continue;
        const dx = f.p.x - tree.x,
          dz = f.p.z - tree.z,
          range = tree.radius + c.obstacleMargin + f.size;
        if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
        const d = Math.hypot(dx, dz),
          push =
            (c.obstacleStrength * Math.max(0, 1 - d / range)) /
            Math.max(d, 0.001);
        f.force.x += dx * push;
        f.force.z += dz * push;
      }
    }
    this.angle = (this.angle + c.mainAngularSpeed * dt) % (turn * 2);
    for (const f of this.flies) {
      if (!f.id) {
        const a = this.angle,
          r = c.mainWander * Math.sin(a * 0.5);
        f.p
          .set(
            c.mainCenterX + (c.mainRadiusX + Math.min(c.mainRadiusX,1)*r) * Math.cos(a),
            c.mainCenterY + (c.mainRadiusY + Math.min(c.mainRadiusY,1)*r) * Math.sin(a),
            c.mainCenterZ + c.mainDepthAmplitude * Math.sin(a / 2),
          )
          .add(this.deviation);
        continue;
      }
      f.v
        .addScaledVector(f.force.clampLength(0, c.maxAcceleration), dt)
        .multiplyScalar(Math.exp(-c.drag * dt))
        .clampLength(0, c.maxSpeed);
      f.p.addScaledVector(f.v, dt);
      for (const tree of this.trees) {
        const dx = f.p.x - tree.x,
          dz = f.p.z - tree.z,
          r = tree.radius + f.size;
        if (Math.abs(dx) >= r || Math.abs(dz) >= r || f.p.y > tree.height - 8)
          continue;
        const d = Math.hypot(dx, dz);
        if (d < r) {
          f.p.x += (d ? dx / d : 1) * (r - d);
          f.p.z += (d ? dz / d : 0) * (r - d);
        }
      }
      for (const [axis, extent] of axes) {
        const mid = axis === "y" ? 1 : 0;
        f.p[axis] = clamp(f.p[axis], mid - c[extent], mid + c[extent]);
      }
    }
  }
}
const axes = [
  ["x", "halfExtentX"],
  ["y", "halfExtentY"],
  ["z", "halfExtentZ"],
] as const;
