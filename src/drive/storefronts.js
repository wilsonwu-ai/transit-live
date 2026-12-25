import { signTexture } from "../rolling-stock.js";

// A small atlas of original street-level materials, shared by the city blocks.
export function shopWindows() {
  return signTexture(1024, 2048, (ctx) => {
    const rect = (color, ...xy) => {
      ctx.fillStyle = color;
      ctx.fillRect(...xy);
    };
    const shops = [
      ["BOOKS", "#283a37"],
      ["COFFEE", "#a72c28"],
      ["MARKET", "#265747"],
      ["", "#3f4853"],
      ["STUDIO", "#263e56"],
      ["BAKERY", "#753429"],
      ["RECORDS", "#25202c"],
      ["", "#222933"],
    ];
    for (let j = 0; j < shops.length; j++) {
      const [name, color] = shops[j];
      ctx.save();
      ctx.translate(0, j * 256);
      rect("#635d54", 0, 0, 1024, 256);
      rect("#152127", 11, 52, 1002, 204);
      for (let i = 0; i < 10; i++) {
        const x = 20 + i * 99;
        const glass = ctx.createLinearGradient(0, 60, 0, 256);
        glass.addColorStop(0, "#121b23");
        glass.addColorStop(0.6, "#637882");
        glass.addColorStop(1, "#263340");
        rect(glass, x, 60, 94, 186);
        if (name) {
          rect("#efe4bb", x + 13, 81, 68, 5);
          for (const dy of [146, 186, 221]) {
            rect("#252b2b", x, dy, 94, 5);
            for (let k = 0; k < 14; k++) {
              const h = 11 + Math.sin(x * k + dy) * 7;
              rect(
                ["#675343", "#876448", "#5b5a51", "#ceb59b"][(k + i * j) % 4],
                x + k * 7,
                dy - h,
                5,
                h,
              );
            }
          }
        }
        rect("#b7cede38", x + 1, 60, 4, 186);
        rect("#111920", x, 116, 95, 5);
      }
      for (let x of [408, 501]) {
        rect("#b9c4bb", x, 85, 93, 167);
        rect("#29343c", x + 4, 89, 85, 158);
        rect("#b5c5c5", x + 74, 153, 4, 42);
      }
      rect("#080f17", 11, 44, 1003, 14);
      rect(color, 10, 6, 1004, 43);
      rect("#ece4bd", 13, 47, 999, 2);
      ctx.font = "bold 32px Arial";
      ctx.fillStyle = "#fff6db";
      ctx.textAlign = "center";
      ctx.fillText([...name].join("  "), 512, 39);
      ctx.restore();
    }
  });
}
