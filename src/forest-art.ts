import * as T from "three";
import { randomGenerator, type Tree } from "./world";

// Each drooping branch carries a ragged fan of needles. All silhouettes share one mesh.
export function forestGeometry(trees: Tree[], detail: number) {
  const pos: number[] = [],
    colors: number[] = [];
  let tint = new T.Color();
  function tri(a: number[], b: number[], c: number[]) {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  for (const tree of trees) {
    const { x, z, height: h, radius: r } = tree,
      rand = randomGenerator(tree.seed),
      base = -8;
    const topX = x + (rand() - 0.5) * 1.3,
      topZ = z + (rand() - 0.5);
    const sides = 7,
      phase = rand() * 6.28;
    for (let j = 0; j < sides; j++) {
      const a = (j * 6.283) / sides,
        b = ((j + 1) * 6.283) / sides;
      tint.setRGB(
        0.013 + 0.009 * Math.cos(a),
        0.022 + 0.01 * Math.cos(a),
        0.022 + 0.011 * Math.cos(a),
      );
      tri(
        [x + r * Math.cos(a), base, z + r * Math.sin(a)],
        [x + r * Math.cos(b), base, z + r * Math.sin(b)],
        [topX, base + h, topZ],
      );
    }
    const tiers = Math.round(11 + detail * 7 + rand() * 5),
      crown = 0.22 + rand() * 0.16;
    for (let i = 0; i < tiers; i++) {
      const level = i / tiers,
        y = base + h * (crown + (1 - crown) * level);
      const width = h * (0.105 + rand() * 0.058) * (1 - level) ** 0.78;
      const branches = 6 + Math.floor(rand() * 4);
      for (let j = 0; j < branches; j++) {
        const a = phase + i * 2.39 + (j * 6.283) / branches + rand() * 0.25,
          dx = Math.cos(a),
          dz = Math.sin(a);
        const length = width * (0.72 + 0.46 * rand()),
          drop = length * (0.12 + rand() * 0.22);
        const cx = x + ((topX - x) * (y - base)) / h,
          cz = z + ((topZ - z) * (y - base)) / h;
        const light = 0.013 + 0.013 * rand() + 0.009 * (1 - dx);
        tint.setRGB(light * 0.49, light * 1.05, light * 0.96);
        const tip = [cx + dx * length, y - drop, cz + dz * length];
        tri(
          [cx, y + h * 0.065, cz],
          [
            cx - dz * length * 0.2 + dx * length * 0.55,
            y - drop * 0.9,
            cz + dx * length * 0.2 + dz * length * 0.55,
          ],
          tip,
        );
        for (let k = 0; k < 4 + detail * 3; k++) {
          const t = rand() * 0.9,
            side = rand() < 0.5 ? -1 : 1;
          const span = length * (1 - t) * 0.43 * side;
          tri(
            [
              cx + dx * t * length,
              y + (1 - t) * h * 0.043,
              cz + dz * t * length,
            ],
            [
              cx + dx * (t + 0.2) * length,
              y - t * drop,
              cz + dz * (t + 0.2) * length,
            ],
            [
              cx + dx * (t + 0.25) * length - dz * span,
              y - drop * t - Math.abs(span) * 0.65,
              cz + dz * (t + 0.25) * length + dx * span,
            ],
          );
        }
      }
    }
    // Ground vegetation anchors trunks and breaks the silhouette of the forest floor.
    for (let k = 0; k < 22 * detail; k++) {
      const gx = x + (rand() - 0.5) * 7,
        gz = z + (rand() - 0.5) * 7,
        w = 0.04 + rand() * 0.08;
      tint.setRGB(0.013, 0.024 + rand() * 0.018, 0.023);
      tri(
        [gx - w, base, gz],
        [gx + w, base, gz],
        [gx + (rand() - 0.5) * 0.7, base + 0.3 + rand() * 0.7, gz],
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return geo;
}
