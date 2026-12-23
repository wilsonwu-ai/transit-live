import { chromium } from "playwright";
import assert from "node:assert/strict";
// This test submits artificial reports. Block all nonlocal Firebase traffic.
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
const site = "http://localhost:5291/";
const shots = process.env.SHOTS;
const photo = async (p, id) => {
  if (shots) await p.waitForTimeout(380);
  if (shots) await p.screenshot({ path: shots + id + ".jpg", quality: 92 });
};
async function open(city, width) {
  const p = await browser.newPage({
    viewport: { width, height: width < 500 ? 844 : 820 },
    isMobile: width < 500,
    hasTouch: width < 500,
  });
  await p.route("**/*", (r) => {
    const h = new URL(r.request().url()).hostname;
    if (!["localhost", "127.0.0.1", "tiles.openfreemap.org"].includes(h))
      return r.abort();
    return r.continue();
  });
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.text().includes("Firestore") || m.text().includes("Firebase"))
      console.log(m.text().slice(0, 300));
  });
  await p.goto(site + "?city=" + city);
  await p.waitForSelector("#flag");
  await p.click("#alerts");
  await p.locator("#rider-feed").filter({ hasNotText: "Connecting" }).waitFor();
  await p.click("#modal .close");
  return p;
}
let a, b;
try {
  for (const city of ["toronto", "nyc"]) {
    [a, b] = await Promise.all([open(city, 390), open(city, 1160)]);
    await a.click("#ride");
    await a.click("#flag");
    await photo(a, city + "-form");
    await a.click('[data-kind="threat"]');
    await photo(a, city + "-sections");
    await a.click('[data-section="middle"]');
    await a.waitForSelector("#sheet .observation");
    assert.match(await a.innerText("#sheet .observation"), /middle cars/);
    await photo(a, city + "-owned");
    await b.click("#alerts");
    await b.waitForSelector("#rider-feed .where-link");
    await b.click("#rider-feed .where-link");
    await b.waitForSelector("#sheet .observation");
    await b.click('#sheet [data-report-action="help"]');
    await b.waitForSelector('a[href="tel:911"]');
    await b.click("#modal .close");
    await b.click('#sheet [data-report-action="yes"]');
    await a.waitForSelector("#sheet .observation:has-text('2 riders')");
    await b.waitForSelector('#sheet [aria-pressed="true"]');
    await b.click("#expand-arrow");
    await photo(b, city + "-voted");
    await a.tap("#expand");
    await a.waitForSelector(".next-stops");
    await photo(a, city + "-expanded");
    await a.click('#sheet [data-report-action="remove"]');
    await b.waitForSelector("#sheet .observation", { state: "detached" });
    console.log(city, "trip sync, help, confirmation and removal passed");
    await b.click("#search");
    await b.fill("#query", city === "nyc" ? "Times Sq" : "Union");
    await b.locator("#result [data-stop]").first().click();
    await b.click("#report-stop");
    await b.click('[data-kind="packed"]');
    await photo(b, city + "-station");
    await b.click('[data-section="platform"]');
    await b.waitForSelector("#station-reports .observation");
    await a.waitForSelector(".report-marker", { state: "attached" });
    await a.click("#alerts");
    await a.click('#rider-feed [data-report-action="gone"]');
    await b.waitForSelector("#station-reports .observation:has-text('1 gone')");
    await b.click("#toast button");
    await a.waitForSelector(".report-marker", { state: "detached" });
    assert.equal(await a.locator("#rider-feed .observation").count(), 0);
    console.log(city, "station report, marker, gone and Undo passed");
    await a.close();
    await b.close();
  }
  assert.deepEqual(errors, []);
} catch (e) {
  for (const p of [a, b])
    if (p && !p.isClosed()) {
      console.error((await p.locator("body").innerText()).slice(0, 950));
      await photo(p, p === a ? "faila" : "failb");
    }
  throw e;
} finally {
  await browser.close();
}
