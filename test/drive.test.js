import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { walkable } from "../src/city-world.js";
import {
  startTrip,
  advance,
  starts,
  fleet,
  roadsFor,
} from "../src/drive/motion.js";

const data = (k) =>
  JSON.parse(
    gunzipSync(
      readFileSync(new URL("../public/toronto/" + k + ".gz", import.meta.url)),
    ),
  );
const land = data("terrain");
const roads = roadsFor(land),
  canStep = walkable(data("blocks"));
function run(v, seconds, options = {}, weather = "summer", hz = 60) {
  const input = { steer: 0, gas: 1, reverse: 0, stop: false, ...options };
  for (let i = 0; i < Math.round(hz * seconds); i++)
    advance(v, input, 1 / hz, roads, canStep, weather);
  return v;
}

test("Every vehicle can leave each starting street without hitting a building or curb", () => {
  assert.equal(land.roads.length, land.names.length);
  for (const key of Object.keys(starts))
    for (const kind of Object.keys(fleet)) {
      const v = startTrip(roads, key, kind);
      const tag = kind + " on " + key;
      assert(v.name, tag);
      run(v, 4);
      assert(v.travel > 15 && !v.blocked, tag);
    }
});

test("Braking stops motion and reverse backs out from a curb", () => {
  const v = startTrip(roads, "king", "coupe");
  run(v, 2, { steer: 1 });
  assert(v.blocked);
  const distance = v.travel;
  run(v, 0.8, { gas: 0, reverse: 1 });
  assert(v.speed < 0 && v.travel < distance);
  run(v, 1, { gas: 0, stop: true });
  assert.equal(Math.abs(v.speed), 0);
});

test("Travel distance is stable at different frame rates and grip changes with snow", () => {
  const start = () => startTrip(roads, "union", "taxi");
  const normal = run(start(), 6, {}, "summer", 60);
  const slow = run(start(), 6, {}, "summer", 20);
  assert(Math.abs(normal.travel - slow.travel) < 0.1);
  assert(run(start(), 6, {}, "snow").travel < normal.travel);
  assert(run(start(), 6, {}, "rain").travel < normal.travel);
});

test("Bicycle pedals, leans, slows and stops at the edge of the rideable surface", () => {
  const v = startTrip(roads, "quay", "bike");
  run(v, 1);
  run(v, 0.5, { steer: -1 });
  assert(v.roll > 0 && v.travel > 0);
  run(v, 8, { steer: -1 });
  assert(v.blocked);
});

test("The park ride starts on the illustrated path and allows a straight cycling run", () => {
  const v = startTrip(roads, "park", "bike");
  run(v, 10);
  assert(v.travel > 65 && !v.blocked);
  assert.equal(v.name, "Roundhouse Park");
});
