import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = process.env.BASE || "http://localhost:5173/";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    page.setDefaultTimeout(30000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /WebGL|shader/i.test(m.text()))
        errors.push(m.text().slice(-420));
    });
    const click = (s) => (mobile ? page.tap(s) : page.click(s));
    const speed = () =>
      page.waitForFunction(
        () => Number(document.querySelector("#speed").textContent) > 3,
      );
    const stopped = () =>
      page.waitForFunction(
        () => Number(document.querySelector("#speed").textContent) === 0,
      );
    await page.goto(base + "?city=toronto&view=3d");
    await click("#drive");
    await page.waitForSelector("#instruments");
    assert.equal(await page.locator(".choices:visible").count(), 0);
    assert.match(await page.innerText("#street-name"), /King/);
    const heading = await page.textContent("#bearing");
    if (mobile) {
      const client = await page.context().newCDPSession(page);
      const finger = async (k, id) => {
        const b = await page.locator('[data-hold="' + k + '"]').boundingBox();
        return { id, x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      const gas = await finger("w", 1),
        left = await finger("a", 2);
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [gas],
      });
      await speed();
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [gas, left],
      });
      await page.waitForFunction(
        (h) => document.querySelector("#bearing").textContent !== h,
        heading,
      );
      await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    } else {
      await page.keyboard.down("w");
      await speed();
      await page.keyboard.down("d");
      await page.waitForFunction(
        (h) => document.querySelector("#bearing").textContent !== h,
        heading,
      );
      await page.keyboard.up("d");
      await page.keyboard.up("w");
      await page.keyboard.down("Space");
      await stopped();
      await page.keyboard.up("Space");
      await page.keyboard.down("ArrowDown");
      await page.waitForFunction(
        () => document.querySelector("#gear").textContent === "R",
      );
      await page.keyboard.up("ArrowDown");
    }
    await click("#restart");
    await stopped();
    await click("#camera");
    assert.equal(await page.getAttribute("#camera", "data-view"), "cab");
    await click("#season");
    await click("[data-weather=rain]");
    await click("[data-light=night]");
    await click("#garage");
    await click("[data-vehicle=pickup]");
    await click("#places");
    await click("[data-street=gardiner]");
    await page.waitForFunction(() =>
      document.querySelector("#street-name").textContent.includes("Gardiner"),
    );
    await page.reload();
    await page.waitForSelector("#instruments");
    assert.equal(await page.innerText("#vehicle-name"), "Pickup");
    assert.equal(await page.getAttribute("#season", "data-season"), "rain");
    await click("#bike");
    await click("#places");
    await click("[data-street=park]");
    assert.equal(await page.innerText("#street-name"), "Roundhouse Park");
    await click("#places");
    await click("[data-street=quay]");
    await click("#season");
    await click("[data-weather=fall]");
    await click("#camera");
    assert.equal(await page.getAttribute("#camera", "data-view"), "wide");
    await click("#walk");
    await page.waitForSelector("#instruments", { state: "hidden" });
    assert(!page.url().includes("vehicle="));
    await click("#fly");
    await page.waitForSelector('#fly[aria-pressed="true"]');
    console.log(
      mobile ? "mobile multitouch" : "desktop keyboard",
      "driving, steering, switching, cameras, weather, reset, dismount passed",
    );
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
