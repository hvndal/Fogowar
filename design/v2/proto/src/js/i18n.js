let DATA = null;            // unpacked at boot
let LANG = 'en-US';
const LANGS = ['en-US', 'en-CA', 'ja', 'es-US', 'pt-BR', 'fr-CA'];

function pickLang() {
  const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en-US']);
  for (const l of list) {
    const x = String(l).toLowerCase();
    const exact = LANGS.find(k => k.toLowerCase() === x);
    if (exact) return exact;
    if (x.startsWith('ja')) return 'ja';
    if (x.startsWith('es')) return 'es-US';
    if (x.startsWith('pt')) return 'pt-BR';
    if (x.startsWith('fr')) return 'fr-CA';
    if (x.startsWith('en')) return 'en-US';
  }
  return 'en-US';
}

/** every screen text comes from strings.<lang>.json by key */
function t(key, vars) {
  const S = DATA.strings;
  let s = S[LANG][key];
  if (s === undefined) s = S['en-US'][key];
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (m, k) => {
    if (vars && vars[k] !== undefined) return vars[k];
    if (k === 'appName') return S[LANG]['app.name'];
    return m;
  });
}
function tn(key, count, vars) {
  const one = new Intl.PluralRules(LANG).select(count) === 'one';
  return t(key + (one ? '_one' : '_other'), Object.assign({ count: fmtNum(count) }, vars));
}

const fmtNum = (n, d = 0) => new Intl.NumberFormat(LANG, { maximumFractionDigits: d }).format(n);

let UNITS = 'auto';         // auto | km | mi
function imperial() {
  if (UNITS === 'km') return false;
  if (UNITS === 'mi') return true;
  return LANG === 'en-US' || LANG === 'es-US';
}
function fmtUnit(v, unit, digits) {
  try {
    return new Intl.NumberFormat(LANG, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: digits }).format(v);
  } catch (e) { return fmtNum(v, digits) + ' ' + unit; }
}
function fmtDist(m) {
  if (imperial()) {
    const ft = m * 3.28084;
    if (ft < 1000) return fmtUnit(Math.round(ft / 10) * 10, 'foot', 0);
    return fmtUnit(m / 1609.344, 'mile', 1);
  }
  if (m < 995) return fmtUnit(Math.round(m / 10) * 10, 'meter', 0);
  return fmtUnit(m / 1000, 'kilometer', 1);
}
function fmtPct(p) {
  return new Intl.NumberFormat(LANG, { style: 'percent', maximumFractionDigits: p > 0 && p < 0.095 ? 1 : 0 }).format(p);
}
const fmtMin = min => fmtUnit(Math.max(0, Math.round(min)), 'minute', 0);
const fmtDate = d => new Intl.DateTimeFormat(LANG, { month: 'short', day: 'numeric' }).format(d);

function langName(code) {
  try {
    const n = new Intl.DisplayNames([code], { type: 'language', languageDisplay: 'standard' }).of(code);
    return n.charAt(0).toLocaleUpperCase(code) + n.slice(1);
  } catch (e) { return code; }
}

/** prices are not decided: a placeholder where the store's price will go (prototype only, not app copy) */
const PRICE_LATER = {
  'en-US': 'Price set later', 'en-CA': 'Price set later', 'ja': '価格は後日決定', 'es-US': 'Precio por definir',
  'pt-BR': 'Preço a definir', 'fr-CA': 'Prix à venir'
};

/** labels on Apple's own permission sheet (system text, not app copy) */
const IOS_SHEET = {
  'en-US': ['Allow “{a}” to use your location?', 'Allow Once', 'Allow While Using App', 'Don’t Allow'],
  'en-CA': ['Allow “{a}” to use your location?', 'Allow Once', 'Allow While Using App', 'Don’t Allow'],
  'ja': ['“{a}”に位置情報の使用を許可しますか?', '1度だけ許可', 'アプリの使用中は許可', '許可しない'],
  'es-US': ['¿Permitir que “{a}” use tu ubicación?', 'Permitir una vez', 'Permitir al usar la app', 'No permitir'],
  'pt-BR': ['Permitir que o app “{a}” use sua localização?', 'Permitir Uma Vez', 'Permitir Durante o Uso do App', 'Não Permitir'],
  'fr-CA': ['Autoriser « {a} » à utiliser votre position?', 'Autoriser une fois', 'Autoriser lorsque l’app est active', 'Refuser']
};
