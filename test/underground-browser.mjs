import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const base = process.env.BASE || "http://localhost:5293/";
const issues = [];
async function check(city, mobile) {
  const p = await browser.newPage({
    isMobile: mobile,
    hasTouch: mobile,
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1280, height: 810 },
    permissions: ["geolocation"],
    geolocation: mobile
      ? { latitude: 43.652, longitude: -79.385 }
      : { latitude: 40.752, longitude: -73.983 },
  });
  p.on("pageerror", (e) => {
    issues.push(e.message);
    console.error(e.stack);
  });
  p.setDefaultTimeout(24000);
  const click = (s) => p.locator(s).first().click();
  const film = async () => {
    await p.waitForSelector(".in-tunnel #sub-scene canvas");
    assert.equal(await p.locator("#sub-scene canvas").count(), 1);
  };
  const ready = () => p.waitForSelector("#night-overview #start-trip:enabled");
  const shot = async (id) => {
    if (process.env.SHOTS) {
      await p.waitForTimeout(650);
      await p.screenshot({
        path: process.env.SHOTS + city + id + ".jpg",
        quality: 90,
      });
    }
  };
  try {
    await p.goto(base + "?city=" + city);
    await p.waitForSelector(".dive-link");
    await shot("-day");
    assert.equal(await p.locator("#underground").count(), 1);
    const key = await p.locator(".dive-link").getAttribute("href");
    assert(key.includes("underground=1&trip="));
    await click(".dive-link");
    await film();
    await click("#sub-details");
    await p.waitForSelector("#sheet #flag");
    await click("#flag");
    await click('[data-kind="packed"]');
    assert.equal(await p.locator(".cars").count(), 3);
    await click("#modal .close");
    await click("#sheet .close");
    await p.waitForSelector("#sub-trip");
    for (const view of ["Side", "Cab", "Skyline", "Chase"]) {
      await click("#sub-view");
      assert.equal(await p.innerText("#sub-view small"), view);
    }
    await click("#leave-trip");
    await ready();
    await p.waitForTimeout(1450);
    await shot("-overview");
    console.log(
      city,
      "opened from the daytime map, reporting, camera selection and return passed",
    );
    await click("#sub-stations");
    await p.fill("#query", mobile ? "Union" : "Times Sq");
    await click("#result [data-stop]");
    await p.waitForSelector("#info #report-stop");
    await click("#info .close");
    await click("#sub-locate");
    await p.waitForSelector("#result [data-stop]");
    await click("#modal .close");
    await click("#sub-lines");
    await click("[data-night-line]");
    await p.waitForSelector("#info .scroll");
    if (await p.locator("#info [data-v]").count()) {
      await click("#info [data-v]");
      await film();
      await click("#leave-trip");
    } else await click("#info .close");
    await ready();
    console.log(city, "station, location and line browsing passed");
    await click("#sub-watch");
    await film();
    await p.waitForFunction(
      () => document.querySelector("#sub-view small")?.textContent === "Side",
    );
    await click("#sub-watch");
    assert.equal(await p.getAttribute("#sub-watch", "aria-pressed"), "false");
    await click("#sub-random");
    await film();
    await p.mouse.move(180, 310);
    await p.mouse.down();
    await p.mouse.move(260, 328, { steps: 3 });
    await p.mouse.up();
    assert(
      await p.evaluate(() =>
        ["night-nav", "sub-trip", "daylink"].every((id) => {
          const el = document.getElementById(id);
          const r = el.getBoundingClientRect();
          return (
            r.x >= 0 &&
            r.right <= innerWidth + 1 &&
            r.bottom <= innerHeight + 1 &&
            el.scrollWidth <= el.clientWidth + 1
          );
        }),
      ),
    );
    await p.keyboard.press("Escape");
    await ready();
    await click("#daylink");
    await p.waitForSelector("#ride");
    console.log(city, "Watch, pause, random, orbit, layout and exit passed");
  } catch (e) {
    console.error((await p.locator("body").innerText()).slice(0, 450));
    await shot("-error");
    throw e;
  } finally {
    await p.close();
  }
}
try {
  await check("toronto", true);
  await check("nyc", false);
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
