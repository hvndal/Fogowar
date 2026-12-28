/* Web Mercator. "World" coordinates run 0..1 west to east and north to south. */
export const TILE = 256;                 // art pixels on a side of one drawn tile
export const CELL_Z = 21;                // explored cells are tiles at this zoom
export const EARTH = 40075016.686;       // metres round the equator
export const MAX_LAT = 85.05112878;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod = (v, m) => ((v % m) + m) % m;

export const lonToX = lon => (lon + 180) / 360;
export const latToY = lat => {
  const s = Math.sin(clamp(lat, -MAX_LAT, MAX_LAT) * Math.PI / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
export const xToLon = x => mod(x, 1) * 360 - 180;
export const yToLat = y => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** metres covered by one unit of world height or width at world y */
export const metresPerWorld = y => EARTH * Math.cos((yToLat(y) * Math.PI) / 180);

/** stable 32-bit hash of two integers and a salt */
export function h32(x, y, salt = 0) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const rnd = (x, y, salt) => h32(x, y, salt) / 4294967296;
