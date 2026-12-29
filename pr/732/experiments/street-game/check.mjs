// Are generated maps good enough for 单王? The same questions its own test asks of a hand-drawn map, and a scripted rider.
//   node experiments/street-game/check.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const generateMap = require("./generate.js"), judge = require("./judge.js"), cities = require("./fake-cities.js")();
const box = { Math }; vm.createContext(box);
for (const f of ["00-map.js", "10-rules.js"]) vm.runInContext(readFileSync(new URL("../../registry/apps/courier-king/src/" + f, import.meta.url), "utf8"), box);
require("./slopes.js")(box.CK);
let bad = 0;
const line = (name, j) => console.log(name.padEnd(12), `${j.nodes} corners, ${j.roads} roads, ${j.shops} shops, ${j.doors} doors | awake ${j.awake} sleepy ${j.sleepy} (orders to 小飞's) | ${j.crashes} crashes`, j.wrong.length ? "WRONG: " + j.wrong.slice(0, 3).join("; ") : "");
for (const k of ["GUOMAO", "BUND", "WUYI"]) line(k + " (hand)", judge(box.CK, box.CK[k]));
for (const [name, city] of Object.entries(cities)) {
  const t = performance.now(), m = generateMap(city, { ride: (map) => judge(box.CK, map, true).awake.split(":").map(Number) });
  if (!m) { bad++; console.log(name, "no map"); continue; }
  const j = judge(box.CK, m.map); bad += j.wrong.length;
  line(name, j); console.log("   ", `half ${m.half} m, apart ${m.apart}, score ${m.score.toFixed(1)}, ${m.map.signs.length + m.map.words.length} names, ${m.bridges} bridges, water ${m.map.waters.length ? "named" : m.map.wet ? "yes" : "none"}, marks ${m.map.marks.map((k) => k.art).join(" ") || "none"}, bare ${m.bare}, small ${m.small.toFixed(1)}, skew ${m.skew.toFixed(2)}, turned ${Math.round(m.angle * 180 / Math.PI)}, ${Math.round(performance.now() - t)} ms`, m.dropped.join(", "), m.notes.join(", "));
}
process.exit(bad ? 1 : 0);
