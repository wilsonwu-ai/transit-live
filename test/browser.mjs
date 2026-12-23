import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const base = process.env.BASE || "http://localhost:5278/";
const errors = [];
async function test(city, mobile, modes) {
  const page = await browser.newPage({
    geolocation:
      city === "nyc"
        ? { longitude: -73.985, latitude: 40.755 }
        : { longitude: -79.379, latitude: 43.651 },
    permissions: ["geolocation"],
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1310, height: 810 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.setDefaultTimeout(24000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith(base))
      errors.push(r.status() + " " + r.url());
  });
  await page.goto(base + "?city=" + city);
  const click = (sel) => page.locator(sel).first().click();
  const check = async (label) => {
    await page.waitForSelector("#ride", { state: "visible" });
    console.log(
      label,
      await page.locator("#fresh").innerText(),
      await page.locator("#sheet .headline").innerText(),
      await page.locator("#sheet .status").innerText(),
    );
    assert(
      await page.evaluate(() =>
        [...document.querySelectorAll(".bar,.modes,#sheet,#find,.tools")].every(
          (b) =>
            b.getBoundingClientRect().right <= innerWidth &&
            b.scrollWidth <= b.clientWidth + 1,
        ),
      ),
    );
  };
  await check(city);
  await click("#status");
  await click("#replay");
  await page.waitForFunction(() =>
    document.querySelector("#fresh").textContent.includes("Replay"),
  );
  await click("#status");
  await click("#replay");
  await page.waitForFunction(
    () => !document.querySelector("#fresh").textContent.includes("Replay"),
  );
  await click("#flag");
  assert(
    (await page.locator("#submitReport").getAttribute("href")).includes(
      "/issues/new?",
    ),
  );
  await click("#modal .close");
  await click("#near");
  await page.waitForSelector("#result [data-stop]");
  await click("#modal .close");
  await click("#search");
  await page.locator("#query").fill(city === "nyc" ? "Times Sq" : "Union");
  await click("#result [data-stop]");
  console.log("stop", await page.locator("#info h2").innerText());
  await click("#info .close");
  await click("#alerts");
  console.log("alerts", await page.locator("details").count());
  await click("#modal .close");
  for (const mode of modes) {
    await click('[data-mode="' + mode + '"]');
    await check(mode);
    if (process.env.SHOTS) {
      await page.waitForTimeout(1500);
      await page.screenshot({
        path: process.env.SHOTS + mode + ".jpg",
        quality: 85,
      });
    }
  }
  await click("#city");
  assert((await page.locator("dialog a").count()) === 2);
  await page.close();
}
try {
  await test("toronto", true, ["streetcar", "ttcbus", "ttc"]);
  await test("nyc", false, ["lirr", "mnr", "path", "bus", "subway"]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
