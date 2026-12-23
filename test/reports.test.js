import assert from "node:assert/strict";
import test from "node:test";
import {
  visible,
  expires,
  tripKey,
  describe,
  options,
  places,
  vehicleName,
} from "../src/reports.js";

const minute = 60_000;
const first = { created: 0, confirmed: 0, yes: 0, gone: 0 };
test("Reports clear 30 minutes after the last confirmation", () => {
  assert(visible(first, 30 * minute - 1));
  assert(!visible(first, 30 * minute));
  const renewed = { ...first, confirmed: 22 * minute, yes: 1 };
  assert.equal(expires(renewed), 52 * minute);
  assert(visible(renewed, 51 * minute));
  assert(!visible(renewed, 52 * minute));
});
test("Two Gone votes clear a report when they outnumber confirmations", () => {
  for (const [yes, gone, shown] of [
    [0, 1, true],
    [0, 2, false],
    [1, 2, false],
    [2, 2, true],
    [2, 3, false],
  ]) {
    assert.equal(visible({ ...first, yes, gone }, minute), shown);
  }
});
test("Vehicle reports follow a particular trip across stop updates", () => {
  const trip = { key: "ttc:3300", source: "Estimated", line: { id: "1" } };
  const key = tripKey(trip);
  assert.match(key, /^[0-9a-f]{16}$/);
  assert.equal(key, tripKey({ ...trip, source: "GPS", times: [] }));
  assert.notEqual(key, tripKey({ ...trip, key: "ttc:3301" }));
  assert.notEqual(key, tripKey({ ...trip, source: "Scheduled" }));
  assert.notEqual(key, tripKey({ ...trip, line: { id: "4" } }));
});
test("The form distinguishes stops, train cars and surface vehicles", () => {
  for (const mode of [
    "bus",
    "ttcbus",
    "streetcar",
    "ttc",
    "subway",
    "path",
    "lirr",
    "mnr",
  ]) {
    const trip = { mode, trip: "id", kind: "packed", section: "middle" };
    assert.deepEqual(places(mode, true), ["back", "middle", "front"]);
    assert(!places(mode, false).includes("middle"));
    assert(!options(mode, true).includes("lift"));
    assert.equal(
      describe(trip),
      vehicleName(mode) === "train"
        ? "Packed · middle cars"
        : "Packed · middle",
    );
    assert.equal(
      describe({ ...trip, trip: "", section: "platform" }),
      "Packed · platform",
    );
    assert.equal(describe({ ...trip, section: "" }), "Packed");
  }
});
