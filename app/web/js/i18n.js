// Six languages, plus distances, times and dates in the right units.
import { LANGS } from './store.js';

export let lang = 'en-US';
let strings = {}, fallback = {};
let units = 'auto';
export const setUnits = u => { units = u; };

export function pickLang() {
  const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en-US'];
  for (const l of list) {
    const x = String(l).toLowerCase();
    const exact = LANGS.find(k => k.toLowerCase() === x);
    if (exact) return exact;
    for (const [p, k] of [['ja', 'ja'], ['es', 'es-US'], ['pt', 'pt-BR'], ['fr', 'fr-CA'], ['en', 'en-US']]) if (x.startsWith(p)) return k;
  }
  return 'en-US';
}

export async function loadStrings(choice) {
  lang = LANGS.includes(choice) ? choice : pickLang();
  fallback = (await import('./strings/en-US.js')).default;
  strings = lang === 'en-US' ? fallback : (await import(`./strings/${lang}.js`)).default;
  document.documentElement.lang = lang;
}

export function t(key, vars) {
  const s = strings[key] !== undefined ? strings[key] : fallback[key];
  if (s === undefined) return key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m)) : s;
}

export function miles() {
  if (units !== 'auto') return units === 'mi';
  const region = (String(navigator.language || '').split('-')[1] || '').toUpperCase();
  if (region) return region === 'US' || region === 'GB';
  return lang === 'en-US';
}

export const fmtNum = (n, d = 0) => new Intl.NumberFormat(lang, { maximumFractionDigits: d }).format(n);
function unit(v, u, d) {
  try { return new Intl.NumberFormat(lang, { style: 'unit', unit: u, unitDisplay: 'short', maximumFractionDigits: d }).format(v); }
  catch (e) { return fmtNum(v, d) + ' ' + u; }
}
export function fmtDist(m) {
  if (miles()) {
    const ft = m * 3.28084;
    return ft < 1000 ? unit(Math.round(ft / 10) * 10, 'foot', 0) : unit(m / 1609.344, 'mile', 1);
  }
  return m < 995 ? unit(Math.round(m / 10) * 10, 'meter', 0) : unit(m / 1000, 'kilometer', 1);
}
export const fmtTime = s => (s < 3600 ? unit(Math.max(1, Math.round(s / 60)), 'minute', 0) : unit(s / 3600, 'hour', s < 36000 ? 1 : 0));
export const fmtDate = t_ => new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'short', day: 'numeric' }).format(t_);
