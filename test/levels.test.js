import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profile, surface, height, structure } from "../src/levels.js";
const grids = JSON.parse(
  readFileSync(new URL("../src/structures.json", import.meta.url)),
);
test("Each city has a track grid with tunnels and bridges", () => {
  for (const city of Object.values(grids)) {
    assert(city.levels["1"].length > 0);
    assert(city.levels["-1"].length > 0);
    assert.equal(surface(city)([0, 0]), undefined);
  }
});
test("Distinguish a subway tunnel, a surface route, an open cut and a viaduct", () => {
  const sample = surface(grids.toronto);
  assert.equal(structure(height(sample([-79.379688, 43.645849]))), "Tunnel");
  assert.equal(structure(height(sample([-79.388589, 43.677249]))), "Surface");
  assert.equal(structure(height(-0.5)), "Open cut");
  assert.equal(
    structure(height(surface(grids.nyc)([-73.995959, 40.67358]))),
    "Elevated",
  );
});
test("Illustrative grade changes transition smoothly and clamp at the ends", () => {
  const track = {
    xy: [
      [0, 0],
      [1, 0],
    ],
    length: 840,
    offsets: [0, 840],
    ds: [0, 840],
  };
  const levels = profile({ s: ["A01N", "A02N"] }, track, () => undefined, {
    A01: -1,
    A02: 1,
  });
  assert.equal(levels(-1), -14);
  assert.equal(levels(900), 8);
  assert(levels(420) > -14 && levels(420) < 8);
  for (let i = 0; i < 840; i++)
    assert(Math.abs(levels(i) - levels(i + 1)) < 0.15);
});
