// Day, dusk and night from the sun at a place; the season from the month and hemisphere.
const RAD = Math.PI / 180;

/** height of the sun above the horizon, degrees */
export function sunAltitude(lat, lon, date = new Date()) {
  const d = date.getTime() / 86400000 - 10957.5;                       // days from J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const L = (280.459 + 0.98564736 * d) * RAD + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * RAD;
  const phi = lat * RAD;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(lst - ra)) / RAD;
}

export function lightAt(lat, lon, date) {
  const a = sunAltitude(lat, lon, date);
  return a >= 6 ? 'day' : a > -6 ? 'dusk' : 'night';
}

export function seasonAt(lat, date = new Date()) {
  if (Math.abs(lat) < 23.5) return 'summer';                           // no snow on the equator
  const names = ['winter', 'spring', 'summer', 'autumn'];
  let i = Math.floor(((date.getMonth() + 1) % 12) / 3);
  if (lat < 0) i = (i + 2) % 4;
  return names[i];
}
