/* The Rust core behind the same calls as core.js. This is all the glue there is: write bytes in, call, read bytes out. */
function makeRustCore(wasmBytes) {
  "use strict";
  return WebAssembly.instantiate(wasmBytes, {}).then(function (made) {
    var w = made.instance.exports, size = 0;
    function send(bytes) { var at = w.inbox(bytes.length); new Uint8Array(w.memory.buffer, at, bytes.length).set(bytes); }
    function sendNumbers(numbers) { var at = w.numbers(numbers.length); new Float64Array(w.memory.buffer, at, numbers.length).set(numbers); }
    return {
      addTile: function (bytes) { send(bytes); return w.add_tile(); },     // the copy in
      setFont: function (bytes) { send(bytes); w.set_font(); },
      setLabels: function (numbers) { sendNumbers(numbers); w.set_labels(); },
      nameTile: function (id, left, top, tile) { w.name_tile(id, left, top, tile); },
      drawNames: function () { w.draw_names(); },
      freeTile: function (id) { w.free_tile(id); },
      setSteps: function (numbers) { sendNumbers(numbers); w.set_steps(); },
      clear: function (width, height, px, py) { size = width * height; w.clear(width, height, px, py); },
      drawTile: function (id, left, top, tile, x0, y0, x1, y1, useTable) { w.draw_tile(id, left, top, tile, x0, y0, x1, y1, useTable); },
      // A window onto the wasm memory, no copy. Made anew each time: it goes stale when the memory grows.
      pixels: function () { return new Uint8Array(w.memory.buffer, w.pixels(), size); }
    };
  });
}
if (typeof module === "object") module.exports = makeRustCore;
