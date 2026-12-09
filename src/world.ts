import type { Config } from "./config";

export function randomGenerator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
export type Tree = {
  x: number;
  z: number;
  radius: number;
  height: number;
  seed: number;
};
export function forest(seed: number, c: Config): Tree[] {
  const rand = randomGenerator(seed ^ 0x3e417);
  const trees: Tree[] = [];
  for (let i = 0; i < c.treeCount; i++) {
    const x = (rand() - 0.5) * 112,
      z = rand() * 76 - 54;
    const radius =
      (c.treeWidthMin + rand() * (c.treeWidthMax - c.treeWidthMin)) / 2;
    const height =
      c.treeHeightMin + rand() * (c.treeHeightMax - c.treeHeightMin);
    const treeSeed = Math.floor(rand() * 1e8);
    const reserve = Math.max(
      c.clearingRadius,
      c.mainRadiusX + c.mainMaxDeviation + c.mainWander + radius,
    );
    const nearMain = Math.abs(z - c.mainCenterZ) < Math.max(reserve + 1, c.mainDepthAmplitude + c.mainMaxDeviation + radius);
    const minX = nearMain ? reserve : z > 9 ? 7 : 0;
    const dx = x - c.mainCenterX;
    trees.push({
      x:
        Math.abs(dx) < minX
          ? c.mainCenterX + (Math.sign(dx) || 1) * (minX + Math.abs(dx))
          : x,
      z,
      radius,
      height,
      seed: treeSeed,
    });
  }
  return trees;
}
