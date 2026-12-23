import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  network,
  live,
  scheduled,
  position,
  track,
  along,
  distance,
} from "../src/engine.js";
import { advisories } from "../src/gtfs.js";
const read = (name) =>
  JSON.parse(readFileSync("public/data/" + name + ".json"));
for (const mode of [
  "ttc",
  "streetcar",
  "ttcbus",
  "subway",
  "bus",
  "mnr",
  "lirr",
  "path",
]) {
  test(mode + " has valid route geometry and timetable references", () => {
    const n = network(mode, read(mode));
    assert.ok(n.patterns.length);
    const timetables = read(mode + "-times");
    assert.ok(timetables.schedule.length);
    for (const route of Object.values(n.routes)) {
      const p = route.patterns[0];
      if (!p) continue;
      const tr = track(p);
      assert(tr.length > 1);
      assert.equal(tr.offsets.length, p.s.length);
      for (let i = 1; i < tr.offsets.length; i++)
        assert(tr.offsets[i] >= tr.offsets[i - 1]);
    }
    for (const [svc, i, start, t] of timetables.schedule)
      assert.ok(n.patterns[i] && (!t || n.patterns[i].s.length === t.length));
  });
}
test("service day supports trips crossing midnight", () => {
  const net = network("rail", {
    routes: { r: { id: "r" } },
    stops: { x: ["X", -74, 41], y: ["Y", -74, 41.01] },
    shapes: {},
    patterns: [{ r: "r", s: ["x", "y"], t: [0, 600] }],
  });
  const data = {
    calendar: { a: ["20261222", "20261222", "1111100"] },
    exceptions: {},
    schedule: [["a", 0, 86100, [0, 600]]],
  };
  const t = Date.parse("2026-12-23T05:00:00Z") / 1000;
  const vs = scheduled(net, data, t);
  assert.equal(vs.length, 1);
  assert(distance(position(vs[0], t).xy, [-74, 41.005]) < 1);
  data.exceptions.a = { 20261222: 2 };
  assert.equal(scheduled(net, data, t).length, 0);
});
test("live interpolation follows a TTC route and rejects expired feeds", () => {
  const net = network("ttc", read("ttc"));
  const p = net.routes["1"].patterns[0],
    t = 1800000000;
  const data = [
    {
      header: { time: t },
      rows: [
        {
          update: {
            trip: { id: "123", route: "1" },
            times: p.s
              .slice(3, 7)
              .map((stop, i) => ({ stop, arr: { time: t + 100 * i } })),
          },
        },
      ],
    },
  ];
  const result = live(net, data, t);
  assert.equal(result.length, 1);
  assert.equal(result[0].source, "Estimated");
  assert.ok(position(result[0], t + 80).d > position(result[0], t).d);
  assert.equal(live(net, data, t + 900).length, 0);
});
test("alerts respect effective periods", () => {
  const sample = {
    rows: [
      {
        alert: {
          headline: { texts: [{ text: "Closed" }] },
          periods: [{ start: 10, end: 15 }],
        },
      },
    ],
  };
  assert.equal(advisories(sample, 11).length, 1);
  assert.equal(advisories(sample, 16).length, 0);
});
