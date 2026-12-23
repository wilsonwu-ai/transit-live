import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
const feeds = JSON.parse(readFileSync("./src/feeds.json"));
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "dev-feed-relay",
      configureServer(server) {
        server.middlewares.use("/feed/", (req, res, next) => {
          let key = req.url.split("?")[0].slice(1);
          if (!Object.hasOwn(feeds, key)) return next();
          execFile(
            "curl",
            ["-fsSL", "--max-time", "15", feeds[key]],
            { encoding: "buffer", maxBuffer: 1e7 },
            (error, buf) => {
              res.statusCode = error ? 502 : 200;
              res.end(error ? "Unavailable" : buf);
            },
          );
        });
      },
    },
  ],
  build: { chunkSizeWarningLimit: 1300 },
});
