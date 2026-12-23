// Only crawl the agency endpoints defined by this application. A failed feed
// is isolated so schedules and other modes are still deployable.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { decode } from "../src/gtfs.js";
const urls = JSON.parse(await readFile("src/feeds.json"));
const dest = "dist/feed";
await mkdir(dest, { recursive: true });
const list = Object.entries(urls);
let count = 0;
async function collect() {
  while (list.length) {
    const [name, url] = list.shift();
    let buf;
    for (let i = 0; i < 2; i++) {
      try {
        const { stdout } = await promisify(execFile)(
          "curl",
          [
            "--fail",
            "--silent",
            "--show-error",
            "--location",
            "--max-time",
            "12",
            url,
          ],
          { encoding: "buffer", maxBuffer: 12000000 },
        );
        if (name === "path") {
          if (!JSON.parse(stdout).results?.length)
            throw Error("No PATH arrivals");
        } else {
          const data = decode(Uint8Array.from(stdout));
          if (
            !data.header.time ||
            (!name.endsWith("alerts") && !data.rows?.length)
          )
            throw Error("Empty snapshot");
        }
        buf = stdout;
        break;
      } catch (e) {
        console.warn(name, e.message);
        if (i === 0) await new Promise((done) => setTimeout(done, 1500));
      }
    }
    await writeFile(dest + "/" + name, buf || "");
    if (buf) {
      console.log("Cached", name, buf.length);
      count++;
    }
  }
}
await Promise.all(Array.from({ length: 7 }, collect));
console.log("Received", count, "of", Object.keys(urls).length);
if (!count) throw Error("All feeds failed, retaining the previous deployment");
await writeFile(
  dest + "/stamp.json",
  JSON.stringify({ at: Math.floor(Date.now() / 1000) }),
);
