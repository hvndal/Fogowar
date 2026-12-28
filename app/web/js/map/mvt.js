/* A small decoder for Mapbox Vector Tiles (protobuf), enough for the OpenMapTiles layers the map draws.
   Geometry comes back in tile units as flat arrays [x0, y0, x1, y1, ...], one per ring or line part. */

const utf8 = new TextDecoder('utf-8');

class Pbf {
  constructor(buf, pos = 0, end = buf.length) { this.buf = buf; this.pos = pos; this.end = end; }
  varint() {
    const b = this.buf;
    let x = 0, shift = 0, byte;
    do {
      byte = b[this.pos++];
      x += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80 && this.pos < this.end);
    return x;
  }
  /** fast path for geometry: values that fit 32 bits */
  uint32() {
    const b = this.buf;
    let byte = b[this.pos++], x = byte & 0x7f, shift = 7;
    while (byte & 0x80) { byte = b[this.pos++]; x |= (byte & 0x7f) << shift; shift += 7; }
    return x >>> 0;
  }
  sub() { const len = this.uint32(), p = new Pbf(this.buf, this.pos, this.pos + len); this.pos += len; return p; }
  skip(wire) {
    if (wire === 0) this.varint();
    else if (wire === 2) { const len = this.uint32(); this.pos += len; }
    else if (wire === 5) this.pos += 4;
    else if (wire === 1) this.pos += 8;
    else throw new Error('bad tile: wire type ' + wire);
  }
  string() { const len = this.uint32(), s = utf8.decode(this.buf.subarray(this.pos, this.pos + len)); this.pos += len; return s; }
}

function readValue(p) {
  let v = null;
  while (p.pos < p.end) {
    const key = p.uint32(), tag = key >>> 3;
    if (tag === 1) v = p.string();
    else if (tag === 2) { v = new DataView(p.buf.buffer, p.buf.byteOffset + p.pos, 4).getFloat32(0, true); p.pos += 4; }
    else if (tag === 3) { v = new DataView(p.buf.buffer, p.buf.byteOffset + p.pos, 8).getFloat64(0, true); p.pos += 8; }
    else if (tag === 4 || tag === 5) v = p.varint();
    else if (tag === 6) { const n = p.varint(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
    else if (tag === 7) v = p.varint() !== 0;
    else p.skip(key & 7);
  }
  return v;
}

function readGeometry(p) {
  const parts = [];
  let x = 0, y = 0, cur = null;
  while (p.pos < p.end) {
    const cmdLen = p.uint32(), cmd = cmdLen & 7;
    let count = cmdLen >>> 3;
    if (cmd === 7) { if (cur && cur.length >= 2) cur.push(cur[0], cur[1]); continue; }
    while (count--) {
      const a = p.uint32(), b = p.uint32();
      x += (a >>> 1) ^ -(a & 1);
      y += (b >>> 1) ^ -(b & 1);
      if (cmd === 1) { cur = [x, y]; parts.push(cur); }
      else if (cur) cur.push(x, y);
    }
  }
  return parts.map(r => Int32Array.from(r));          // much smaller to keep than plain arrays
}

function readFeature(p, keys, values) {
  let tags = null, type = 0, geom = null, id = 0;
  while (p.pos < p.end) {
    const key = p.uint32(), tag = key >>> 3;
    if (tag === 1) id = p.varint();
    else if (tag === 2) tags = p.sub();
    else if (tag === 3) type = p.uint32();
    else if (tag === 4) geom = p.sub();
    else p.skip(key & 7);
  }
  const props = {};
  if (tags) while (tags.pos < tags.end) { const k = tags.uint32(), v = tags.uint32(); if (keys[k] !== null) props[keys[k]] = values[v]; }
  return { id, type, props, geom: geom ? readGeometry(geom) : [] };
}

function readLayer(p, wanted, keepKey) {
  let name = '', extent = 4096;
  const feats = [], keys = [], values = [];
  while (p.pos < p.end) {
    const key = p.uint32(), tag = key >>> 3;
    if (tag === 1) { name = p.string(); if (wanted && !wanted.has(name)) return null; }
    else if (tag === 2) feats.push(p.sub());
    else if (tag === 3) { const k = p.string(); keys.push(!keepKey || keepKey(k) ? k : null); }
    else if (tag === 4) values.push(readValue(p.sub()));
    else if (tag === 5) extent = p.uint32();
    else p.skip(key & 7);
  }
  return { name, extent, features: feats.map(f => readFeature(f, keys, values)) };
}

/** bytes -> { layerName: { extent, features: [{ type: 1 point | 2 line | 3 polygon, props, geom }] } }
    wanted: layer names to read; keepKey: which properties are worth keeping */
export function decodeTile(bytes, wanted, keepKey) {
  const p = new Pbf(bytes), layers = {};
  while (p.pos < p.end) {
    const key = p.uint32();
    if (key >>> 3 === 3) { const l = readLayer(p.sub(), wanted, keepKey); if (l) layers[l.name] = l; }
    else p.skip(key & 7);
  }
  return layers;
}
