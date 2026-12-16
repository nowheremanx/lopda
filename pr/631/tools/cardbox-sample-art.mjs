// Lo-PDA: the pictures of Card Box's sample deck (tools/make-cardbox-sample.py): scenes of the english-travel course
// (registry/apps/english-travel/src/scenes*.js, drawn in code, MIT) rendered at 160 x 96 into four-tone indexed PNGs.
//   node tools/cardbox-sample-art.mjs <repoRoot> <outDir> <scene>...
// Copyright (c) 2026 Haowei Wu. MIT License.
import vm from "node:vm"; import fs from "node:fs"; import zlib from "node:zlib";
const R = process.argv[2], out = process.argv[3];
const ctx = { console, Math, Date, setTimeout, clearTimeout, window: {} }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(R + "/sdk/lo-learn.js", "utf8") + "\nthis.LoLearn=LoLearn;", ctx);
vm.runInContext(fs.readFileSync(R + "/sdk/lo-course.js", "utf8") + "\nthis.LoCourse=LoCourse;", ctx);
const src = R + "/registry/apps/english-travel/src/";
let code = ["scenes.js", ...fs.readdirSync(src).filter((f) => /^scenes-u\d/.test(f)).sort()].map((f) => fs.readFileSync(src + f, "utf8")).join("\n");
vm.runInContext(code + "\nthis.Scenes=Scenes;", ctx);
const S = ctx.Scenes, TONES = [[0x1f,0x2a,0x14],[0x4a,0x5a,0x32],[0x7d,0x8a,0x58],[0xa3,0xad,0x7e]];
function crc(b){ let c=~0; for (const x of b){ c^=x; for(let k=0;k<8;k++) c=(c>>>1)^(0xEDB88320&-(c&1)); } return ~c>>>0; }
function chunk(t,d){ const l=Buffer.alloc(4); l.writeUInt32BE(d.length); const td=Buffer.concat([Buffer.from(t),d]); const c=Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l,td,c]); }
function png(W,H,buf){ // indexed 2-bit palette
  const raw=[]; for(let y=0;y<H;y++){ raw.push(0); for(let x=0;x<W;x+=4){ let b=0; for(let k=0;k<4;k++) b|=(buf[y*W+x+k]&3)<<(6-2*k); raw.push(b);} }
  const ih=Buffer.alloc(13); ih.writeUInt32BE(W,0); ih.writeUInt32BE(H,4); ih[8]=2; ih[9]=3;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ih),chunk("PLTE",Buffer.from(TONES.flat())),chunk("IDAT",zlib.deflateSync(Buffer.from(raw),{level:9})),chunk("IEND",Buffer.alloc(0))]);
}
fs.mkdirSync(out,{recursive:true});
for (const name of process.argv.slice(4)) {
  const sc = S[name]; if (!sc || !sc.draw) { console.log("no scene", name); continue; }
  const g = { W:160, H:96, buf:new Uint8Array(160*96).fill(3) };
  sc.draw(g, 1500, { talk:false, act:"", show:[] });
  fs.writeFileSync(`${out}/${name}.png`, png(160,96,g.buf)); console.log(name, fs.statSync(`${out}/${name}.png`).size);
}
