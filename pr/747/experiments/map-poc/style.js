/* How the map looks: the list of painting steps for a zoom. Both cores get the same list, so the look has one home.
   A step is 5 numbers: [class, radius, toneA, toneB, mask]. radius 0 fills the shape, more draws a line that thick.
   Tones: 0 ink, 1 dark, 2 mid, 3 paper, 255 leave what is there. The mask is 4 x 4 bits, 1 = toneA, 0 = toneB. */
function mapSteps(zoom) {
  "use strict";
  // The class numbers are the ones in core.js and lib.rs.
  var GREEN = 0, WATER = 1, RIVER = 2, PIER = 3, BUILDING = 4, PLAZA = 5, PATH = 6, SERVICE = 7, MINOR = 8, MEDIUM = 9,
      MAJOR = 10, MOTORWAY = 11, RAIL = 12, BORDER = 13, TUNNEL = 14;
  var SOLID = 0xffff, HALF = 0x5a5a, WAVES = 0x0c03, DOTS = 0x0401, KEEP = 255;
  var out = [];
  function step(cls, radius, a, b, mask) { out.push(cls, radius, a, b, mask); }
  // A road's half width in pixels: `at14` at zoom 14, growing by `grow` a zoom level.
  function r(at14, grow) { return Math.max(0.5, at14 * Math.pow(grow, zoom - 14)); }
  function road(cls, radius, edge, inside) {
    if (radius < 1.2) { step(cls, 0.5, edge, KEEP, SOLID); return; }
    step(cls, radius + 1, edge, KEEP, SOLID);
    roads.push([cls, radius, inside]);
  }
  var roads = [];

  step(GREEN, 0, 2, KEEP, DOTS);
  step(RIVER, r(0.8, 1.6), 2, KEEP, SOLID);
  step(WATER, 0, 1, 2, WAVES);
  step(PIER, 0, 3, KEEP, SOLID);
  if (zoom >= 15.5) step(PLAZA, 0, 3, KEEP, SOLID);
  step(BUILDING, 0, 2, KEEP, zoom >= 15.5 ? SOLID : HALF);
  step(BORDER, 0.9, 0, KEEP, SOLID);
  if (zoom >= 15.5) step(PATH, 0.5, 1, KEEP, HALF);
  if (zoom >= 14.5) step(RAIL, Math.max(1, r(0.5, 1.4)), 0, KEEP, HALF);
  if (zoom >= 11) step(TUNNEL, Math.max(1, r(1, 1.5)), 0, KEEP, HALF);    // under the ground: a row of dots
  // All the edges first and all the insides after, so that streets run into each other at a crossing.
  if (zoom >= 15) road(SERVICE, r(0.4, 1.6), 1, 3);
  if (zoom >= 13) road(MINOR, r(1.2, 1.7), 1, 3);
  if (zoom >= 10) road(MEDIUM, r(1.7, 1.7), 1, 3);
  if (zoom >= 8) road(MAJOR, r(2, 1.7), 0, 3);
  road(MOTORWAY, r(2.2, 1.6), 0, 1);
  for (var i = 0; i < roads.length; i++) step(roads[i][0], roads[i][1], roads[i][2], KEEP, SOLID);
  return new Float64Array(out);
}

/* Which names to write at a zoom, the most wanted first: a name is left out where one before it already stands.
   Three numbers a class: [class, mark, apart]. mark: 0 none, 1 a square, 2 a diamond. The same name is not written again
   closer than `apart` pixels; along a street it comes back about that often. */
function mapLabels(zoom) {
  "use strict";
  var CITY = 15, TOWN = 16, AREA = 17, STATION = 18, SIGHT = 19, PUBLIC = 20, WATER = 21, MAJOR = 22, MEDIUM = 23, MINOR = 24;
  var out = [];
  function label(from, to, cls, mark, apart) { if (zoom >= from && zoom < to) out.push(cls, mark, apart); }
  label(3, 12, CITY, 0, 200);
  label(8, 13.5, TOWN, 0, 200);
  label(13, 19, STATION, 1, 120);
  label(12.5, 19, MAJOR, 0, 230);
  label(14.3, 19, SIGHT, 2, 120);
  label(11, 15.5, AREA, 0, 200);
  label(13.5, 19, MEDIUM, 0, 210);
  label(11, 19, WATER, 0, 250);
  label(15.3, 19, PUBLIC, 2, 120);
  label(14.5, 19, MINOR, 0, 210);
  return new Float64Array(out);
}
if (typeof module === "object") module.exports = { mapSteps: mapSteps, mapLabels: mapLabels };
