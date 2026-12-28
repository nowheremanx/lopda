//! The map core in Rust, built to WebAssembly. ../core.js is the same program in plain JS: same steps, same names, same
//! order, so the two can be read side by side and their timings compared.
//!
//! No crates and no `unsafe`, apart from the `#[unsafe(no_mangle)]` that gives each function at the end its plain name.
//! The file reads top to bottom: 1. decoding, 2. painting, 3. names, 4. what the page calls.

use std::cell::RefCell;

// Feature classes, the same numbers as in style.js and core.js.
const GREEN: usize = 0;
const WATER: usize = 1;
const RIVER: usize = 2;
const PIER: usize = 3;
const BUILDING: usize = 4;
const PLAZA: usize = 5;
const PATH: usize = 6;
const SERVICE: usize = 7;
const MINOR: usize = 8;
const MEDIUM: usize = 9;
const MAJOR: usize = 10;
const MOTORWAY: usize = 11;
const RAIL: usize = 12;
const BORDER: usize = 13;
const TUNNEL: usize = 14;
// From here on, names.
const CITY: usize = 15;
const TOWN: usize = 16;
const AREA: usize = 17;
const STATION: usize = 18;
const SIGHT: usize = 19;
const PUBLIC: usize = 20;
const WATER_NAME: usize = 21;
const MAJOR_NAME: usize = 22;
const MEDIUM_NAME: usize = 23;
const MINOR_NAME: usize = 24;
const CLASSES: usize = 25;

/* ---------- 1. decoding ---------- */

/// Reads protobuf: a row of fields, each a varint tag (field number << 3 | wire type) and then the value.
/// `'a` says that what it hands out points into the tile's own bytes; nothing is copied.
struct Reader<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn new(bytes: &'a [u8]) -> Self {
        Reader { bytes, pos: 0 }
    }
    fn more(&self) -> bool {
        self.pos < self.bytes.len()
    }
    fn varint(&mut self) -> u64 {
        let mut value = 0;
        let mut shift = 0;
        loop {
            let b = self.bytes[self.pos];
            self.pos += 1;
            value |= u64::from(b & 127) << shift;
            shift += 7;
            if b & 128 == 0 || shift > 63 {
                return value;
            }
        }
    }
    /// The next field's number and wire type.
    fn tag(&mut self) -> (u64, u64) {
        let tag = self.varint();
        (tag >> 3, tag & 7)
    }
    /// A field with a length in front: text, or a message of its own.
    fn chunk(&mut self) -> &'a [u8] {
        let len = self.varint() as usize;
        let from = self.pos;
        self.pos += len;
        &self.bytes[from..self.pos]
    }
    fn skip(&mut self, wire: u64) {
        match wire {
            0 => _ = self.varint(),
            1 => self.pos += 8,
            2 => _ = self.chunk(),
            _ => self.pos += 4,
        }
    }
}

fn zigzag(n: u64) -> i32 {
    let n = n as u32;
    (n >> 1) as i32 ^ -((n & 1) as i32)
}

/// One property value. Booleans are numbers 0 and 1; floats are not needed and read as 0.
#[derive(Clone, Copy)]
enum Value<'a> {
    Text(&'a [u8]),
    Number(u64),
}

impl<'a> Value<'a> {
    fn read(bytes: &'a [u8]) -> Self {
        let mut r = Reader::new(bytes);
        let mut value = Value::Number(0);
        while r.more() {
            match r.tag() {
                (1, _) => value = Value::Text(r.chunk()),
                (6, 0) => value = Value::Number(zigzag(r.varint()) as u64),
                (_, 0) => value = Value::Number(r.varint()),
                (_, wire) => r.skip(wire),
            }
        }
        value
    }
    fn text(self) -> &'a [u8] {
        match self {
            Value::Text(t) => t,
            Value::Number(_) => b"",
        }
    }
    fn number(self) -> u64 {
        match self {
            Value::Text(_) => 0,
            Value::Number(n) => n,
        }
    }
    fn is_true(self) -> bool {
        self.number() != 0
    }
}

/// The properties of a feature that decide its class.
#[derive(Default)]
struct Props<'a> {
    kind: &'a [u8],
    tunnel: bool,
    rail: bool,
    level: u64,
    maritime: bool,
    poi: Option<usize>,
    name: &'a [u8],
    name_en: &'a [u8],
}

/// A named point worth showing: something to see, or something to go to.
fn poi_class(key: &[u8], value: &[u8]) -> Option<usize> {
    match (key, value) {
        (b"tourism", b"attraction" | b"museum" | b"gallery" | b"zoo" | b"theme_park" | b"viewpoint")
        | (b"historic", b"castle" | b"fort" | b"monument")
        | (b"leisure", b"stadium")
        | (b"man_made", b"tower" | b"lighthouse")
        | (b"shop", b"mall" | b"department_store") => Some(SIGHT),
        (b"amenity", b"theatre" | b"arts_centre" | b"university" | b"hospital" | b"library" | b"townhall") => Some(PUBLIC),
        _ => None,
    }
}

/// `None` is a feature this map does not show.
fn classify(layer: &[u8], p: &Props) -> Option<usize> {
    let class = match layer {
        b"ocean" => WATER,
        b"water_polygons" if p.kind != b"glacier" => WATER,
        b"water_lines" if !p.tunnel => RIVER,
        b"pier_polygons" => PIER,
        b"buildings" => BUILDING,
        b"street_polygons" if !p.tunnel => PLAZA,
        b"boundaries" if p.level == 2 && !p.maritime => BORDER,
        b"pois" => return p.poi,
        b"water_polygons_labels" => WATER_NAME,
        b"public_transport" => match p.kind {
            b"station" | b"halt" | b"aerodrome" => STATION,
            _ => return None,
        },
        b"place_labels" => match p.kind {
            b"capital" | b"state_capital" | b"city" => CITY,
            b"town" => TOWN,
            b"suburb" | b"quarter" | b"neighbourhood" | b"village" | b"hamlet" | b"island" => AREA,
            _ => return None,
        },
        b"street_labels" => match p.kind {
            b"motorway" | b"trunk" | b"primary" => MAJOR_NAME,
            b"secondary" | b"tertiary" => MEDIUM_NAME,
            b"unclassified" | b"residential" | b"living_street" | b"pedestrian" => MINOR_NAME,
            _ => return None,
        },
        b"land" => match p.kind {
            b"forest" | b"grass" | b"meadow" | b"orchard" | b"vineyard" | b"allotments" | b"village_green"
            | b"recreation_ground" | b"heath" | b"scrub" | b"grassland" | b"golf_course" | b"park" | b"garden"
            | b"cemetery" => GREEN,
            _ => return None,
        },
        b"streets" if p.rail => {
            if p.tunnel {
                return None;
            }
            RAIL
        }
        b"streets" if p.tunnel => match p.kind {
            b"motorway" | b"trunk" | b"primary" | b"secondary" | b"tertiary" => TUNNEL,
            _ => return None,
        },
        b"streets" => match p.kind {
            b"motorway" => MOTORWAY,
            b"trunk" | b"primary" => MAJOR,
            b"secondary" | b"tertiary" => MEDIUM,
            b"unclassified" | b"residential" | b"living_street" | b"pedestrian" | b"busway" => MINOR,
            b"service" => SERVICE,
            b"footway" | b"path" | b"cycleway" | b"steps" | b"track" => PATH,
            _ => return None,
        },
        _ => return None,
    };
    Some(class)
}

fn wanted(layer: &[u8]) -> bool {
    matches!(
        layer,
        b"ocean" | b"water_polygons" | b"water_lines" | b"pier_polygons" | b"buildings" | b"street_polygons"
            | b"boundaries" | b"land" | b"streets" | b"street_labels" | b"public_transport" | b"pois"
            | b"place_labels" | b"water_polygons_labels"
    )
}

#[derive(Clone, Copy)]
struct Point {
    x: i32,
    y: i32,
}

/// A feature is a run of parts (rings or lines), and a part is a run of points; both live in the tile's long lists.
struct Feature {
    name: Option<Name>,
    extent: f64,
    first_point: usize,
    first_part: usize,
    last_part: usize,
    min: Point,
    max: Point,
}

struct Tile {
    points: Vec<Point>,
    /// `part_ends[i]` is where part `i` stops in `points`.
    part_ends: Vec<usize>,
    by_class: [Vec<Feature>; CLASSES],
}

impl Tile {
    fn decode(bytes: &[u8], font: &Font) -> Tile {
        let mut tile = Tile { points: Vec::new(), part_ends: Vec::new(), by_class: Default::default() };
        // A point takes at least two bytes, so the list never has to grow.
        tile.points.reserve(bytes.len() / 2);
        let mut r = Reader::new(bytes);
        while r.more() {
            match r.tag() {
                (3, _) => tile.decode_layer(r.chunk(), font),
                (_, wire) => r.skip(wire),
            }
        }
        tile.points.shrink_to_fit();
        tile
    }

    /// The keys and values a feature refers to come after the features, so a layer is read twice: first where things are.
    fn decode_layer(&mut self, bytes: &[u8], font: &Font) {
        let mut name: &[u8] = b"";
        let (mut features, mut keys, mut values) = (Vec::new(), Vec::new(), Vec::new());
        let mut extent = 4096;
        let mut r = Reader::new(bytes);
        while r.more() {
            match r.tag() {
                (1, _) => {
                    name = r.chunk();
                    if !wanted(name) {
                        return;
                    }
                }
                (2, _) => features.push(r.chunk()),
                (3, _) => keys.push(r.chunk()),
                (4, _) => values.push(Value::read(r.chunk())),
                (5, _) => extent = r.varint(),
                (_, wire) => r.skip(wire),
            }
        }
        for feature in features {
            self.decode_feature(feature, name, &keys, &values, extent as f64, font);
        }
    }

    fn decode_feature(
        &mut self, bytes: &[u8], layer: &[u8], keys: &[&[u8]], values: &[Value], extent: f64, font: &Font,
    ) {
        let mut props = Props::default();
        let mut geometry: &[u8] = b"";
        let mut r = Reader::new(bytes);
        while r.more() {
            match r.tag() {
                (2, _) => {
                    let mut tags = Reader::new(r.chunk());
                    while tags.more() {
                        let key = keys[tags.varint() as usize];
                        let value = values[tags.varint() as usize];
                        match key {
                            b"kind" => props.kind = value.text(),
                            b"tunnel" => props.tunnel = value.is_true(),
                            b"rail" => props.rail = value.is_true(),
                            b"admin_level" => props.level = value.number(),
                            b"maritime" => props.maritime = value.is_true(),
                            b"name" => props.name = value.text(),
                            b"name_en" => props.name_en = value.text(),
                            _ if layer == b"pois" && props.poi.is_none() => props.poi = poi_class(key, value.text()),
                            _ => {}
                        }
                    }
                }
                (4, _) => geometry = r.chunk(),
                (_, wire) => r.skip(wire),
            }
        }
        let Some(class) = classify(layer, &props) else { return };
        // The local name, if the font can write it.
        let name = match class {
            CITY.. => Name::read(props.name, font).or_else(|| Name::read(props.name_en, font)),
            _ => None,
        };
        if class >= CITY && name.is_none() {
            return;
        }

        let first_point = self.points.len();
        let mut f = Feature {
            name,
            extent,
            first_point,
            first_part: self.part_ends.len(),
            last_part: 0,
            min: Point { x: i32::MAX, y: i32::MAX },
            max: Point { x: i32::MIN, y: i32::MIN },
        };
        let mut at = Point { x: 0, y: 0 };
        let mut r = Reader::new(geometry);
        while r.more() {
            let command = r.varint();
            if command & 7 == 7 {
                continue; // ClosePath: rings are always closed when they are filled
            }
            if command & 7 == 1 && self.points.len() > first_point {
                self.part_ends.push(self.points.len()); // MoveTo starts a new part
            }
            for _ in 0..command >> 3 {
                at.x += zigzag(r.varint());
                at.y += zigzag(r.varint());
                self.points.push(at);
                f.min = Point { x: f.min.x.min(at.x), y: f.min.y.min(at.y) };
                f.max = Point { x: f.max.x.max(at.x), y: f.max.y.max(at.y) };
            }
        }
        if self.points.len() > first_point {
            self.part_ends.push(self.points.len());
        }
        f.last_part = self.part_ends.len();
        self.by_class[class].push(f);
    }
}

/* ---------- 2. painting ---------- */

const SKIP_TONE: u8 = 255;
const SOLID: u32 = 0xffff;

/// One line of the style: which class, a line's half width (0 fills the shape), two tones and the 4 x 4 pattern.
struct Step {
    class: usize,
    radius: f64,
    ink: Ink,
}

#[derive(Clone, Copy)]
struct Ink {
    a: u8,
    b: u8,
    mask: u32,
}

/// The part of the screen that may be painted: x0..x1 and y0..y1.
#[derive(Clone, Copy, Default)]
struct Clip {
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
}

/// The first pixel whose centre is at or right of (below) v.
fn pixel(v: f64) -> i32 {
    (v - 0.5).ceil() as i32
}

#[derive(Default)]
struct Canvas {
    width: usize,
    height: usize,
    pattern_x: i32,
    pattern_y: i32,
    clip: Clip,
    out: Vec<u8>,
}

impl Canvas {
    /// One row of pixels from x = from up to, not including, x = to. In the pattern a 1 is tone a, a 0 is tone b.
    fn span(&mut self, y: i32, from: i32, to: i32, ink: Ink) {
        let from = from.max(self.clip.x0);
        let to = to.min(self.clip.x1);
        if from >= to {
            return;
        }
        let row = y as usize * self.width;
        let pixels = &mut self.out[row + from as usize..row + to as usize];
        if ink.mask == SOLID {
            pixels.fill(ink.a);
            return;
        }
        let bits = ink.mask >> (((y + self.pattern_y) & 3) * 4) & 15;
        for (x, p) in (from + self.pattern_x..).zip(pixels) {
            let tone = if bits >> (x & 3) & 1 == 1 { ink.a } else { ink.b };
            if tone != SKIP_TONE {
                *p = tone;
            }
        }
    }

    /// Lines. Every piece of a line is a capsule: all the points within `r` of it. Round ends make the corners fit.
    /// On one row a capsule is one span, from the leftmost to the rightmost of its two circles and two long sides.
    fn capsule(&mut self, mut ax: f64, mut ay: f64, mut bx: f64, mut by: f64, r: f64, ink: Ink) {
        if ay > by {
            (ax, ay, bx, by) = (bx, by, ax, ay);
        }
        if ax.max(bx) + r < f64::from(self.clip.x0) || ax.min(bx) - r > f64::from(self.clip.x1) {
            return;
        }
        let y0 = pixel(ay - r).max(self.clip.y0);
        let y1 = pixel(by + r).min(self.clip.y1);
        if y0 >= y1 {
            return;
        }
        let (dx, dy) = (bx - ax, by - ay);
        let len = (dx * dx + dy * dy).sqrt();
        let (mut nx, mut ny, mut slope) = (0.0, 0.0, 0.0);
        if dy > 0.0 {
            (nx, ny, slope) = (dy / len * r, dx / len * r, dx / dy);
        }
        for y in y0..y1 {
            let yc = f64::from(y) + 0.5;
            let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
            for (cx, cy) in [(ax, ay), (bx, by)] {
                let d = yc - cy;
                if d > -r && d < r {
                    let h = (r * r - d * d).sqrt();
                    lo = lo.min(cx - h);
                    hi = hi.max(cx + h);
                }
            }
            if dy > 0.0 {
                // The side on the right starts at (ax + nx, ay - ny), the one on the left at (ax - nx, ay + ny).
                for (sx, sy) in [(ax + nx, ay - ny), (ax - nx, ay + ny)] {
                    let d = yc - sy;
                    if d >= 0.0 && d <= dy {
                        let x = sx + d * slope;
                        lo = lo.min(x);
                        hi = hi.max(x);
                    }
                }
            }
            if lo < hi {
                self.span(y, pixel(lo), pixel(hi), ink);
            }
        }
    }
}

/// Filling. An edge is a side of a ring that crosses at least one row of pixel centres; it is good for the rows from..to
/// and at row y it stands at x + (y + 0.5 - its y) * slope.
struct Edge {
    x: f64,
    y: f64,
    slope: f64,
    from: i32,
    to: i32,
    dir: i32,
    /// The next edge that starts on the same row (the edge table's linked lists).
    next: Option<u32>,
}

impl Edge {
    /// `None` if it lies between two rows, off the screen, or right of it.
    fn new(a: (f64, f64), b: (f64, f64), clip: Clip) -> Option<Edge> {
        let ((ax, ay), (bx, by), dir) = if a.1 > b.1 { (b, a, -1) } else { (a, b, 1) };
        let from = pixel(ay).max(clip.y0);
        let to = pixel(by).min(clip.y1);
        let right = f64::from(clip.x1);
        if from >= to || (ax >= right && bx >= right) {
            return None;
        }
        Some(Edge { x: ax, y: ay, slope: (bx - ax) / (by - ay), from, to, dir, next: None })
    }
    fn x_at(&self, y: i32) -> f64 {
        self.x + (f64::from(y) + 0.5 - self.y) * self.slope
    }
}

struct Crossing {
    x: f64,
    edge: usize,
}

/// Lists that are filled again for every shape; kept between shapes so that their memory is used again.
#[derive(Default)]
struct Filler {
    edges: Vec<Edge>,
    first_edge: Vec<Option<u32>>,
    crossings: Vec<Crossing>,
}

impl Filler {
    /// The plain way: for every row, ask every edge whether it crosses.
    fn fill_naive(&mut self, y0: i32, y1: i32, canvas: &mut Canvas, ink: Ink) {
        for y in y0..y1 {
            self.crossings.clear();
            for (i, e) in self.edges.iter().enumerate() {
                if e.from <= y && y < e.to {
                    self.crossings.push(Crossing { x: e.x_at(y), edge: i });
                }
            }
            self.sort_and_paint(y, canvas, ink);
        }
    }

    /// The edge table: edges are first filed under the row they start on (a linked list per row). Going down the rows,
    /// only the edges in play are kept, still in order from the row above; the ones that start here join at the end.
    fn fill_table(&mut self, y0: i32, y1: i32, canvas: &mut Canvas, ink: Ink) {
        self.first_edge.resize(canvas.height, None);
        self.first_edge[y0 as usize..y1 as usize].fill(None);
        for (i, e) in self.edges.iter_mut().enumerate() {
            // Put this edge in front of the row's list, and the old front behind it.
            e.next = self.first_edge[e.from as usize].replace(i as u32);
        }
        self.crossings.clear();
        for y in y0..y1 {
            let edges = &self.edges;
            self.crossings.retain(|c| edges[c.edge].to > y);
            let mut next = self.first_edge[y as usize];
            while let Some(i) = next {
                self.crossings.push(Crossing { x: 0.0, edge: i as usize });
                next = edges[i as usize].next;
            }
            for c in &mut self.crossings {
                c.x = edges[c.edge].x_at(y);
            }
            self.sort_and_paint(y, canvas, ink);
        }
    }

    /// Sort the crossings of a row left to right, then paint where the winding number is not zero (so holes stay open).
    fn sort_and_paint(&mut self, y: i32, canvas: &mut Canvas, ink: Ink) {
        // An insertion sort, as in core.js.
        let list = &mut self.crossings;
        for i in 1..list.len() {
            let mut j = i;
            while j > 0 && list[j - 1].x > list[j].x {
                list.swap(j - 1, j);
                j -= 1;
            }
        }
        let (mut winding, mut start) = (0, 0.0);
        for c in list {
            if winding == 0 {
                start = c.x;
            }
            winding += self.edges[c.edge].dir;
            if winding == 0 {
                canvas.span(y, pixel(start), pixel(c.x), ink);
            }
        }
        if winding != 0 {
            canvas.span(y, pixel(start), canvas.clip.x1, ink); // its other side was dropped: it is right of the screen
        }
    }
}

/// Where a tile stands on the screen: its corner, and pixels per tile unit.
#[derive(Clone, Copy)]
struct Place {
    left: f64,
    top: f64,
    scale: f64,
}

impl Place {
    fn on_screen(self, p: Point) -> (f64, f64) {
        (self.left + f64::from(p.x) * self.scale, self.top + f64::from(p.y) * self.scale)
    }
}

/// The parts of a feature, each a slice of points.
fn parts<'a>(tile: &'a Tile, f: &'a Feature) -> impl Iterator<Item = &'a [Point]> {
    let mut from = f.first_point;
    tile.part_ends[f.first_part..f.last_part].iter().map(move |&end| {
        let part = &tile.points[from..end];
        from = end;
        part
    })
}

fn fill(tile: &Tile, f: &Feature, at: Place, filler: &mut Filler, canvas: &mut Canvas, ink: Ink, use_table: bool) {
    filler.edges.clear();
    for ring in parts(tile, f) {
        let mut a = at.on_screen(ring[ring.len() - 1]); // the last point joins the first
        for &p in ring {
            let b = at.on_screen(p);
            filler.edges.extend(Edge::new(a, b, canvas.clip));
            a = b;
        }
    }
    let y0 = filler.edges.iter().map(|e| e.from).min().unwrap_or(0);
    let y1 = filler.edges.iter().map(|e| e.to).max().unwrap_or(0);
    if use_table {
        filler.fill_table(y0, y1, canvas, ink);
    } else {
        filler.fill_naive(y0, y1, canvas, ink);
    }
}

fn stroke(tile: &Tile, f: &Feature, at: Place, canvas: &mut Canvas, ink: Ink, r: f64) {
    for line in parts(tile, f) {
        let mut a = at.on_screen(line[0]);
        for &p in &line[1..] {
            let b = at.on_screen(p);
            canvas.capsule(a.0, a.1, b.0, b.1, r, ink);
            a = b;
        }
    }
}

/* ---------- 3. names ---------- */

const LINE: i32 = 13;
const WIDEST: i32 = 78;
const MARK: i32 = 4;

/// One letter of the pixel font: 14 rows of dots, the leftmost in the lowest bit.
struct Letter {
    code: u32,
    width: i32,
    rows: [u16; 14],
}

impl Letter {
    fn is_wide(&self) -> bool {
        self.code >= 0x2e80 // Chinese, kana and their like
    }
}

#[derive(Default)]
struct Font {
    letters: Vec<Letter>,
}

impl Font {
    /// 32 bytes a letter, in order of letter (see font.js).
    fn read(bytes: &[u8]) -> Font {
        let letter = |b: &[u8]| {
            let head = u32::from_le_bytes([b[0], b[1], b[2], b[3]]);
            let rows = std::array::from_fn(|y| u16::from_le_bytes([b[4 + y * 2], b[5 + y * 2]]));
            Letter { code: head >> 8, width: (head & 255) as i32, rows }
        };
        Font { letters: bytes.chunks_exact(32).map(letter).collect() }
    }
    fn find(&self, code: u32) -> Option<usize> {
        self.letters.binary_search_by_key(&code, |l| l.code).ok()
    }
}

/// A name is turned into letters of the font once, when its tile is decoded: `letters` are places in the font. For names
/// that stand on a point it is also cut into lines.
struct Name {
    letters: Vec<usize>,
    width: i32,
    lines: Vec<Line>,
}

struct Line {
    from: usize,
    to: usize,
    width: i32,
}

impl Name {
    /// `None` if it is empty or the font cannot write it.
    fn read(bytes: &[u8], font: &Font) -> Option<Name> {
        if bytes.is_empty() {
            return None;
        }
        let text = String::from_utf8_lossy(bytes);
        let letters = text.chars().map(|c| font.find(c as u32)).collect::<Option<Vec<usize>>>()?;
        let width = Name::width_of(&letters, font);
        let lines = Name::cut_lines(&letters, font);
        Some(Name { letters, width, lines })
    }
    fn width_of(letters: &[usize], font: &Font) -> i32 {
        letters.iter().map(|&l| font.letters[l].width).sum()
    }
    fn cut_lines(letters: &[usize], font: &Font) -> Vec<Line> {
        let letter = |i: usize| &font.letters[letters[i]];
        let line = |from, to| Line { from, to, width: Name::width_of(&letters[from..to], font) };
        let is_space = |i: usize| letter(i).code == 32;
        let (mut lines, mut start, mut cut, mut width) = (Vec::new(), 0, None, 0);
        for i in 0..letters.len() {
            if is_space(i) || (i > start && (letter(i).is_wide() || letter(i - 1).is_wide())) {
                cut = Some(i);
            }
            if let Some(at) = cut
                && width + letter(i).width > WIDEST
                && at > start
            {
                lines.push(line(start, at));
                start = if is_space(at) { at + 1 } else { at };
                cut = None;
                width = if start < i { Name::width_of(&letters[start..i], font) } else { 0 };
            }
            width += letter(i).width;
        }
        if start < letters.len() {
            lines.push(line(start, letters.len()));
        }
        lines
    }
}

fn nearest(v: f64) -> i32 {
    (v + 0.5).floor() as i32
}

#[derive(Clone, Copy)]
struct Area {
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
}

/// Which names to write, from style.js: a class, a mark (0 none, 1 a square, 2 a diamond), and how far apart the same
/// name must be.
struct Label {
    class: usize,
    mark: i32,
    apart: f64,
}

/// A name already on the map: whose letters, and where.
struct Written {
    letters: Vec<usize>,
    x: f64,
    y: f64,
}

/// Every name is tried in the order of the label list, and written only where it covers none written before.
#[derive(Default)]
struct Writer {
    /// The room taken so far.
    areas: Vec<Area>,
    /// What stands where, so that no name comes twice nearby.
    written: Vec<Written>,
    /// Used again from name to name: the room this one wants, its letters' corners, and the street it follows.
    mine: Vec<Area>,
    spots: Vec<(i32, i32)>,
    path: Path,
}

impl Writer {
    fn is_repeat(&self, letters: &[usize], x: f64, y: f64, apart: f64) -> bool {
        self.written.iter().any(|o| {
            let (dx, dy) = (o.x - x, o.y - y);
            dx * dx + dy * dy < apart * apart && o.letters == letters
        })
    }
    /// Is all of `mine` free, and at least some of it on the screen?
    fn is_free(&self, canvas: &Canvas) -> bool {
        let (w, h) = (canvas.width as i32, canvas.height as i32);
        let free = |a: &Area| !self.areas.iter().any(|b| a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
        self.mine.iter().any(|a| a.x0 < w && a.x1 > 0 && a.y0 < h && a.y1 > 0) && self.mine.iter().all(free)
    }
    fn take(&mut self, letters: &[usize], x: f64, y: f64) {
        self.areas.extend_from_slice(&self.mine);
        self.written.push(Written { letters: letters.to_vec(), x, y });
    }

    /// A name on a point: under it, or else above, right or left of it. mark 0: no mark, the name stands on the point.
    fn name_on_point(&mut self, name: &Name, at: (f64, f64), label: &Label, font: &Font, canvas: &mut Canvas) {
        let (x, y) = (nearest(at.0), nearest(at.1));
        if name.lines.len() > 3 || self.is_repeat(&name.letters, x.into(), y.into(), label.apart) {
            return;
        }
        let w = name.lines.iter().map(|l| l.width).max().unwrap_or(0);
        let h = name.lines.len() as i32 * LINE;
        let gap = MARK + 2;
        let around = [
            (x - w / 2, y + gap),
            (x - w / 2, y - gap - h),
            (x + gap, y - h / 2),
            (x - gap - w, y - h / 2),
        ];
        let on_it = [(x - w / 2, y - h / 2)];
        let corners = if label.mark > 0 { &around[..] } else { &on_it[..] };
        for &(left, top) in corners {
            self.mine.clear();
            self.mine.push(Area { x0: left - 1, y0: top - 1, x1: left + w + 1, y1: top + h });
            if label.mark > 0 {
                self.mine.push(Area { x0: x - MARK, y0: y - MARK, x1: x + MARK + 1, y1: y + MARK + 1 });
            }
            if !self.is_free(canvas) {
                continue;
            }
            self.take(&name.letters, x.into(), y.into());
            for halo in [true, false] {
                for (line, top) in name.lines.iter().zip((top..).step_by(LINE as usize)) {
                    let mut at = left + (w - line.width) / 2;
                    for &l in &name.letters[line.from..line.to] {
                        canvas.letter(&font.letters[l], at, top, false, halo);
                        at += font.letters[l].width;
                    }
                }
            }
            if label.mark > 0 {
                canvas.mark(label.mark, x, y);
            }
            return;
        }
    }

    /// A name along a street. The letters stand upright (or all lie on their back when the street is steep) and only step
    /// up and down with it: a turned pixel letter would be a smudge. Chinese goes down a steep street letter by letter.
    fn name_street(
        &mut self, tile: &Tile, f: &Feature, name: &Name, at: Place, apart: f64, font: &Font, canvas: &mut Canvas,
    ) {
        let width = f64::from(name.width);
        for line in parts(tile, f) {
            self.path.set(line.iter().map(|&p| at.on_screen(p)));
            let length = self.path.length();
            if length < width {
                continue;
            }
            // In the middle, and again every `apart` pixels both ways: places that stay put when the map is dragged.
            let each = ((length - width) / 2.0 / apart).floor() as i32;
            for j in -each..=each {
                self.name_along(name, length / 2.0 + f64::from(j) * apart, apart, font, canvas);
            }
        }
    }

    fn name_along(&mut self, name: &Name, middle: f64, apart: f64, font: &Font, canvas: &mut Canvas) {
        let letters = &name.letters;
        let reach = f64::from(name.width);
        let (mx, my) = self.path.point_at(middle);
        if mx < -reach || mx > canvas.width as f64 + reach || my < -reach || my > canvas.height as f64 + reach {
            return;
        }
        let a = self.path.point_at(middle - reach / 2.0);
        let b = self.path.point_at(middle + reach / 2.0);
        let (dx, dy) = (b.0 - a.0, b.1 - a.1);
        let chord = (dx * dx + dy * dy).sqrt();
        if chord < reach * 0.94 {
            return; // too much of a bend
        }
        let steep = dy.abs() > dx.abs();
        let stacked = steep && font.letters[letters[0]].is_wide();
        let turned = steep && !stacked;
        let total = if stacked { letters.len() as i32 * LINE } else { name.width };
        let half = f64::from(total) / 2.0;
        let stretch = chord / dx.abs().max(dy.abs());
        if f64::from(total) * stretch / 2.0 > middle.min(self.path.length() - middle)
            || self.is_repeat(letters, mx, my, apart * 0.9)
        {
            return;
        }
        // Read left to right, top to bottom, or from the bottom up.
        let forward = if stacked { dy > 0.0 } else if turned { dy < 0.0 } else { dx > 0.0 };
        let way = if forward { 1.0 } else { -1.0 };
        let x0 = nearest(mx - half);
        let y0 = nearest(if turned { my + half } else { my - half });
        let mut done = 0;
        self.mine.clear();
        self.spots.clear();
        for &l in letters {
            let w = font.letters[l].width;
            let step = if stacked { LINE } else { w };
            let (px, py) = self.path.point_at(middle + way * (f64::from(done) + f64::from(step) / 2.0 - half) * stretch);
            let (x, y) = if stacked {
                (nearest(px - f64::from(w) / 2.0), y0 + done)
            } else if turned {
                (nearest(px - 6.0), y0 - done - w)
            } else {
                (x0 + done, nearest(py - 6.0))
            };
            let (wide, high) = if turned { (13, w + 1) } else { (w + 1, 13) };
            self.spots.push((x, y));
            self.mine.push(Area { x0: x - 1, y0: y - 1, x1: x + wide, y1: y + high });
            done += step;
        }
        if !self.is_free(canvas) {
            return;
        }
        self.take(letters, mx, my);
        for halo in [true, false] {
            for (&l, &(x, y)) in letters.iter().zip(&self.spots) {
                canvas.letter(&font.letters[l], x, y, turned, halo);
            }
        }
    }
}

/// A street on the screen, and how far along it each of its points is.
#[derive(Default)]
struct Path {
    points: Vec<(f64, f64, f64)>,
}

impl Path {
    fn set(&mut self, points: impl Iterator<Item = (f64, f64)>) {
        self.points.clear();
        let mut length = 0.0;
        for (x, y) in points {
            if let Some(&(px, py, _)) = self.points.last() {
                let (dx, dy) = (x - px, y - py);
                let piece = (dx * dx + dy * dy).sqrt();
                if piece == 0.0 {
                    continue;
                }
                length += piece;
            }
            self.points.push((x, y, length));
        }
    }
    fn length(&self) -> f64 {
        self.points.last().map_or(0.0, |p| p.2)
    }
    /// The point d pixels along the path. Needs at least two points.
    fn point_at(&self, d: f64) -> (f64, f64) {
        let mut i = 1;
        while i < self.points.len() - 1 && self.points[i].2 < d {
            i += 1;
        }
        let ((ax, ay, a), (bx, by, b)) = (self.points[i - 1], self.points[i]);
        let t = (d - a) / (b - a);
        (ax + (bx - ax) * t, ay + (by - ay) * t)
    }
}

impl Canvas {
    fn dot(&mut self, x: i32, y: i32, tone: u8) {
        if x >= 0 && (x as usize) < self.width && y >= 0 && (y as usize) < self.height {
            self.out[y as usize * self.width + x as usize] = tone;
        }
    }

    /// One letter with its corner at x, y; turned: lying on its back, read from the bottom up. halo paints the paper-
    /// coloured edge around it instead of the letter: its dots, spread by one in every direction.
    fn letter(&mut self, letter: &Letter, x: i32, y: i32, turned: bool, halo: bool) {
        let tone = if halo { 3 } else { 0 };
        // Bit 0 is one dot left of the letter.
        let row = |y: i32| if (0..14).contains(&y) { u32::from(letter.rows[y as usize]) << 1 } else { 0 };
        for gy in -1..=14 {
            let mut bits = row(gy);
            if halo {
                bits |= row(gy - 1) | row(gy + 1);
                bits |= bits << 1 | bits >> 1;
            }
            let mut gx = -1;
            while bits != 0 {
                if bits & 1 == 1 {
                    if turned {
                        self.dot(x + gy, y + letter.width - 1 - gx, tone);
                    } else {
                        self.dot(x + gx, y + gy, tone);
                    }
                }
                gx += 1;
                bits >>= 1;
            }
        }
    }

    fn mark(&mut self, mark: i32, x: i32, y: i32) {
        for dy in -MARK..=MARK {
            for dx in -MARK..=MARK {
                let (ax, ay) = (dx.abs(), dy.abs());
                let far = if mark == 1 { ax.max(ay) } else { ax + ay }; // 1 a square, 2 a diamond
                if far <= MARK {
                    let paper = far == MARK || (mark == 1 && far == 1);
                    self.dot(x + dx, y + dy, if paper { 3 } else { 0 });
                }
            }
        }
    }
}

/* ---------- 4. what the page calls ---------- */

#[derive(Default)]
struct Core {
    /// Bytes on their way in: the page writes a tile here, then calls add_tile.
    inbox: Vec<u8>,
    /// Style numbers on their way in, 5 a step.
    numbers: Vec<f64>,
    tiles: Vec<Option<Tile>>,
    steps: Vec<Step>,
    canvas: Canvas,
    filler: Filler,
    font: Font,
    labels: Vec<Label>,
    /// The tiles whose names are wanted: which, and left, top and size.
    named: Vec<(usize, f64, f64, f64)>,
    writer: Writer,
}

thread_local! {
    // The one core of this page. RefCell checks at run time what the borrow checker cannot see across calls from JS.
    static CORE: RefCell<Core> = RefCell::default();
}

fn with<T>(f: impl FnOnce(&mut Core) -> T) -> T {
    CORE.with_borrow_mut(f)
}

/// Room for `len` bytes of a tile or the font; answers the address to write them to.
#[unsafe(no_mangle)]
pub extern "C" fn inbox(len: usize) -> *mut u8 {
    with(|core| {
        core.inbox.resize(len, 0);
        core.inbox.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn add_tile() -> usize {
    with(|core| {
        core.tiles.push(Some(Tile::decode(&core.inbox, &core.font)));
        core.tiles.len() - 1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn free_tile(id: usize) {
    with(|core| core.tiles[id] = None);
}

/// Room for `len` style numbers; answers the address to write them to.
#[unsafe(no_mangle)]
pub extern "C" fn numbers(len: usize) -> *mut f64 {
    with(|core| {
        core.numbers.resize(len, 0.0);
        core.numbers.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn set_steps() {
    with(|core| {
        let step = |n: &[f64]| Step {
            class: n[0] as usize,
            radius: n[1],
            ink: Ink { a: n[2] as u8, b: n[3] as u8, mask: n[4] as u32 },
        };
        core.steps.clear();
        core.steps.extend(core.numbers.chunks_exact(5).map(step));
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn clear(width: usize, height: usize, pattern_x: i32, pattern_y: i32) {
    with(|core| {
        let c = &mut core.canvas;
        (c.width, c.height, c.pattern_x, c.pattern_y) = (width, height, pattern_x, pattern_y);
        c.out.resize(width * height, 0);
        c.out.fill(3);
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn draw_tile(
    id: usize, left: f64, top: f64, size: f64, x0: i32, y0: i32, x1: i32, y1: i32, use_table: bool,
) {
    with(|core| {
        let Some(tile) = &core.tiles[id] else { return };
        core.canvas.clip = Clip { x0, y0, x1, y1 };
        for step in &core.steps {
            let r = step.radius;
            for f in &tile.by_class[step.class] {
                let at = Place { left, top, scale: size / f.extent };
                let (min, max) = (at.on_screen(f.min), at.on_screen(f.max));
                if max.0 + r < f64::from(x0) || min.0 - r > f64::from(x1)
                    || max.1 + r < f64::from(y0) || min.1 - r > f64::from(y1)
                {
                    continue;
                }
                if r > 0.0 {
                    stroke(tile, f, at, &mut core.canvas, step.ink, r);
                } else {
                    fill(tile, f, at, &mut core.filler, &mut core.canvas, step.ink, use_table);
                }
            }
        }
    });
}

/// The font is in the inbox.
#[unsafe(no_mangle)]
pub extern "C" fn set_font() {
    with(|core| core.font = Font::read(&core.inbox));
}

/// The label list is in `numbers`, 3 a label.
#[unsafe(no_mangle)]
pub extern "C" fn set_labels() {
    with(|core| {
        let label = |n: &[f64]| Label { class: n[0] as usize, mark: n[1] as i32, apart: n[2] };
        core.labels.clear();
        core.labels.extend(core.numbers.chunks_exact(3).map(label));
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn name_tile(id: usize, left: f64, top: f64, size: f64) {
    with(|core| core.named.push((id, left, top, size)));
}

#[unsafe(no_mangle)]
pub extern "C" fn draw_names() {
    const MARGIN: f64 = 100.0;
    with(|core| {
        let (font, writer, canvas) = (&core.font, &mut core.writer, &mut core.canvas);
        let (w, h) = (canvas.width as f64 + MARGIN, canvas.height as f64 + MARGIN);
        writer.areas.clear();
        writer.written.clear();
        for label in &core.labels {
            for &(id, left, top, size) in &core.named {
                let Some(tile) = &core.tiles[id] else { continue };
                for f in &tile.by_class[label.class] {
                    let Some(name) = &f.name else { continue };
                    let at = Place { left, top, scale: size / f.extent };
                    let (min, max) = (at.on_screen(f.min), at.on_screen(f.max));
                    if max.0 < -MARGIN || min.0 > w || max.1 < -MARGIN || min.1 > h {
                        continue;
                    }
                    if label.class >= MAJOR_NAME {
                        writer.name_street(tile, f, name, at, label.apart, font, canvas);
                    } else {
                        writer.name_on_point(name, at.on_screen(tile.points[f.first_point]), label, font, canvas);
                    }
                }
            }
        }
        core.named.clear();
    });
}

/// The address of the finished picture, width * height bytes.
#[unsafe(no_mangle)]
pub extern "C" fn pixels() -> *const u8 {
    with(|core| core.canvas.out.as_ptr())
}
