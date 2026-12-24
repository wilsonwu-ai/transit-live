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
        : { width: 1320, height: 805 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /WebGL|shader/i.test(m.text()))
        errors.push(m.text().slice(-500));
    });
    const payloads = [];
    page.on("request", (r) => {
      if (r.url().includes("/toronto/")) payloads.push(r.url());
    });
    await page.goto(base + "?city=toronto");
    await page.waitForSelector("#city3d");
    assert.equal(payloads.length, 0);
    const rect = await page.locator("#city3d").boundingBox();
    assert(rect.x + rect.width <= page.viewportSize().width);
    await page.click("#city3d");
    await page.waitForSelector("#dock");
    assert(payloads.some((p) => p.endsWith("terrain.gz")));
    assert(payloads.some((p) => p.endsWith("blocks.gz")));
    await page.waitForSelector(".station-marker:visible");
    assert.equal(await page.locator("h1").textContent(), "Toronto skyline");
    await page.click("#toggle-ttc");
    await page.locator("#markers").waitFor({ state: "hidden" });
    await page.click("#toggle-ttc");
    await page.waitForSelector(".station-marker:visible");
    await page.click('[data-light="night"]');
    assert((await page.url()).includes("light=night"));
    await page.click("#places");
    await page.click('[data-place="tower"]');
    await page.waitForSelector('[data-place="tower"][aria-current="true"]', {
      state: "attached",
    });
    const heading = await page.locator("#bearing").innerText();
    await page.mouse.move(191, 389);
    await page.mouse.down();
    await page.mouse.move(81, 359, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(
      (s) => document.querySelector("#bearing").innerText !== s,
      heading,
    );
    await page.click("#walk");
    await page.waitForSelector('#walk[aria-pressed="true"]');
    await page.click("[data-light=day]");
    await page.click("#help");
    await page.click("#dismiss");
    await page.click("#places");
    await page.click("[data-place=union]");
    await page.click("[data-light=golden]");
    await page.waitForSelector("#union-link");
    assert.equal(await page.locator("h1").textContent(), "Union Station");
    console.log(
      mobile ? "mobile" : "desktop",
      await page.locator("#service").textContent(),
    );
    await page.click("#union-link");
    await page.waitForSelector("#info .dive-link");
    assert.match(
      await page.locator("#info").textContent(),
      /Union Station in 3D/,
    );
    await page.click("#info .dive-link");
    await page.waitForSelector("#union-link");
    assert.equal(
      await page.locator("[data-light=golden]").getAttribute("aria-pressed"),
      "true",
    );
    await page.click("#fly");
    if (!mobile) {
      await page.click("#places");
      await page.click("[data-place=harbour]");
      await page.waitForFunction(
        () =>
          !document.querySelector("#service").textContent.includes("Loading"),
      );
      if (
        await page
          .locator(".car-marker:visible")
          .first()
          .waitFor({ timeout: 5000 })
          .then(
            () => true,
            () => false,
          )
      ) {
        await page.locator(".car-marker:visible").first().click();
        await page.waitForSelector('[data-mode="streetcar"].active');
        await page.waitForSelector("#sheet .headline");
        console.log(
          "streetcar",
          await page.locator("#sheet .headline").innerText(),
        );
      }
    } else {
      await page.click(".top-left a");
      await page.waitForSelector("#city3d");
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("Toronto 3D passed");
} finally {
  await browser.close();
}
