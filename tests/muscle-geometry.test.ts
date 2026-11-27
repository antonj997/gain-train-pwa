import test from "node:test";
import assert from "node:assert/strict";
import { MUSCLES, isMuscle, type Muscle } from "../src/data/muscles.ts";
import { ICON_ZONES } from "../src/lib/muscle-figure.ts";
import { FIGURES } from "../src/components/muscles/detailed-geometry.ts";
import {
  ICON_BODY,
  ICON_HEART,
  ICON_ZONE_SHAPES,
} from "../src/components/muscles/icon-geometry.ts";

const LISTS = ["front", "frontArm", "back", "backArm"] as const;
const path = /^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/;

for (const [figure, geometry] of Object.entries(FIGURES)) {
  test(`every shape of the ${figure} map takes the colour of real muscles`, () => {
    for (const list of LISTS) {
      const ids = new Set<string>();
      for (const [id, muscles, d] of geometry[list]) {
        assert.ok(!ids.has(id), `${figure} ${list}: ${id} is listed once`);
        ids.add(id);
        assert.ok(muscles.length > 0, `${figure} ${list}: ${id} has muscles`);
        for (const muscle of muscles)
          assert.ok(isMuscle(muscle), `${figure} ${list}: ${id} → ${muscle}`);
        assert.match(d, path, `${figure} ${list}: ${id} is a path`);
      }
    }
  });

  test(`every muscle shows on the ${figure} map`, () => {
    const shown = new Set<Muscle>();
    for (const list of LISTS)
      for (const [, muscles] of geometry[list])
        for (const muscle of muscles) shown.add(muscle);
    for (const muscle of MUSCLES)
      assert.ok(shown.has(muscle), `${muscle} is on the ${figure} map`);
  });

  test(`the ${figure} figure's outlines are paths`, () => {
    for (const key of [
      "torsoFront",
      "torsoBack",
      "arm",
      "hand",
      "head",
    ] as const) {
      const value = geometry[key];
      const paths =
        typeof value === "string"
          ? [value]
          : [value.neck, ...(value.hair ? [value.hair] : [])];
      for (const d of paths) assert.match(d, path, `${figure} ${key}`);
    }
  });
}

test("the woman has a bob and the man does not", () => {
  assert.ok(FIGURES.f.head.hair);
  assert.equal(FIGURES.m.head.hair, undefined);
});

test("the small icon's two views together show every muscle", () => {
  const shown = new Set<Muscle>();
  for (const view of ["front", "back"] as const)
    for (const [zone, d] of ICON_ZONE_SHAPES[view]) {
      assert.match(d, path, `${view} ${zone}`);
      for (const muscle of ICON_ZONES[zone]) shown.add(muscle);
    }
  assert.deepEqual([...shown].sort(), [...MUSCLES].sort());
});

test("the small icon shows the chest and core from the front, the back and glutes from behind", () => {
  const zones = (view: "front" | "back") =>
    new Set(ICON_ZONE_SHAPES[view].map(([zone]) => zone));
  const front = zones("front");
  const back = zones("back");
  for (const zone of ["chest", "core"] as const) {
    assert.ok(front.has(zone), zone);
    assert.ok(!back.has(zone), zone);
  }
  for (const zone of ["traps", "midBack", "lowerBack", "glutes"] as const) {
    assert.ok(back.has(zone), zone);
    assert.ok(!front.has(zone), zone);
  }
  for (const zone of [
    "shoulders",
    "upperArm",
    "forearms",
    "thighs",
    "calves",
  ] as const) {
    assert.ok(front.has(zone) && back.has(zone), zone);
  }
});

test("the small icon stays on its 24 × 24 grid", () => {
  const numbers = [
    ...ICON_BODY,
    ICON_HEART,
    ...ICON_ZONE_SHAPES.front.map(([, d]) => d),
    ...ICON_ZONE_SHAPES.back.map(([, d]) => d),
  ].flatMap((d) => d.match(/-?\d+(\.\d+)?/g)!.map(Number));
  for (const n of numbers) assert.ok(n >= 0 && n <= 24, String(n));
});

test("the cardio heart is about 6 units wide, centred on the chest", () => {
  const xs = ICON_HEART.match(/-?\d+(\.\d+)?/g)!
    .map(Number)
    .filter((_, i) => i % 2 === 0);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  assert.ok(right - left >= 5.5 && right - left <= 6.5, `${right - left}`);
  assert.equal((left + right) / 2, 12);
});

// v6 D3, D3b (rounds 7 and 8): the fuller front, gluteus medius under
// maximus, the iliopsoas band and a clear shin-bone gap.
type Box = { x0: number; x1: number; y0: number; y1: number };
function box(d: string): Box {
  const v = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const xs = v.filter((_, i) => i % 2 === 0);
  const ys = v.filter((_, i) => i % 2 === 1);
  return {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    y0: Math.min(...ys),
    y1: Math.max(...ys),
  };
}
/** An absolute M/L/C/Z path as a polygon, each curve in 12 steps. */
function polygon(d: string): [number, number][] {
  const points: [number, number][] = [];
  const tokens = d.match(/[MLCZ]|-?\d*\.?\d+/g) ?? [];
  let i = 0;
  let command = "";
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[MLCZ]/.test(tokens[i])) command = tokens[i++];
    if (command === "Z") continue;
    if (command === "M" || command === "L") points.push([num(), num()]);
    else if (command === "C") {
      const [x0, y0] = points.at(-1)!;
      const [x1, y1, x2, y2, x3, y3] = [
        num(),
        num(),
        num(),
        num(),
        num(),
        num(),
      ];
      for (let s = 1; s <= 12; s++) {
        const t = s / 12;
        const u = 1 - t;
        points.push([
          u * u * u * x0 +
            3 * u * u * t * x1 +
            3 * u * t * t * x2 +
            t * t * t * x3,
          u * u * u * y0 +
            3 * u * u * t * y1 +
            3 * u * t * t * y2 +
            t * t * t * y3,
        ]);
      }
    }
  }
  return points;
}
function inside([x, y]: [number, number], poly: [number, number][]) {
  let hit = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a];
    const [xb, yb] = poly[b];
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa)
      hit = !hit;
  }
  return hit;
}
function edgeDistance([x, y]: [number, number], poly: [number, number][]) {
  let best = Infinity;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a];
    const [xb, yb] = poly[b];
    const len = (xb - xa) ** 2 + (yb - ya) ** 2 || 1;
    const t = Math.max(
      0,
      Math.min(1, ((x - xa) * (xb - xa) + (y - ya) * (yb - ya)) / len),
    );
    best = Math.min(
      best,
      Math.hypot(x - xa - t * (xb - xa), y - ya - t * (yb - ya)),
    );
  }
  return best;
}
/**
 * How deep two shapes overlap: over the points inside both, the largest
 * distance to the nearer outline (0 when they do not overlap). Neighbours
 * that only share an edge stay well under half a unit.
 */
function overlap(a: string, b: string) {
  const pa = polygon(a);
  const pb = polygon(b);
  const ba = box(a);
  let depth = 0;
  for (let x = ba.x0; x <= ba.x1; x += 0.1)
    for (let y = ba.y0; y <= ba.y1; y += 0.1)
      if (inside([x, y], pa) && inside([x, y], pb))
        depth = Math.max(
          depth,
          Math.min(edgeDistance([x, y], pa), edgeDistance([x, y], pb)),
        );
  return depth;
}
const shapeOf = (
  list: readonly (readonly [string, readonly string[], string])[],
  id: string,
) => list.find(([sid]) => sid === id);

for (const [figure, geometry] of Object.entries(FIGURES)) {
  test(`the ${figure} front has the hip flexors, drawn last`, () => {
    assert.equal(geometry.front.at(-1)?.[0], "hipFlexors");
    assert.deepEqual(geometry.front.at(-1)?.[1], ["hipFlexors"]);
  });

  test(`the ${figure} front has no soleusF and no calfFL`, () => {
    assert.equal(shapeOf(geometry.front, "soleusF"), undefined);
    assert.equal(shapeOf(geometry.front, "calfFL"), undefined);
    // Soleus still shows from behind.
    assert.ok(geometry.back.some(([, muscles]) => muscles.includes("soleus")));
  });

  test(`the ${figure} shin bone shows between tibialis and the calf`, () => {
    const tib = box(shapeOf(geometry.front, "tibialis")![2]);
    const calf = box(shapeOf(geometry.front, "calfF")![2]);
    const gap = Math.max(tib.x0 - calf.x1, calf.x0 - tib.x1);
    assert.ok(gap >= 2.5, `gap ${gap}`);
  });

  test(`the ${figure} gluteus medius is drawn before maximus`, () => {
    const ids = geometry.back.map(([id]) => id);
    assert.ok(ids.indexOf("gluteMed") >= 0);
    assert.ok(ids.indexOf("gluteMed") < ids.indexOf("gluteMax"));
  });

  test(`the ${figure} hip flexors sit between rectus femoris and the adductors`, () => {
    const hip = shapeOf(geometry.front, "hipFlexors")![2];
    const band = box(hip);
    // A slim band under the groin line, running down and inwards.
    assert.ok(band.y1 - band.y0 >= 8, "it runs down the thigh");
    for (const id of ["rFem", "adductors", "obliques"]) {
      const other = shapeOf(geometry.front, id)![2];
      const depth = overlap(hip, other);
      assert.ok(depth <= 0.5, `${id}: ${depth}`);
    }
  });
}
