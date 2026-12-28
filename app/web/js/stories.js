// True local stories: Wikipedia places near the middle of the map, in the app's language.
// Coordinates are rounded to 3 decimals before they leave the phone. All text is untrusted.
import { distance } from './cells.js';

export const wikiLang = lang => ({ ja: 'ja', 'es-US': 'es', 'pt-BR': 'pt', 'fr-CA': 'fr' }[lang] || 'en');
export const articleUrl = (wl, title) => `https://${wl}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

// short descriptions or titles that rarely make a story, unless the article is substantial
const DULL = {
  en: /\b(street|road|avenue|boulevard|highway|route|interchange|intersection|school|neighbou?rhood|district|riding|electoral|constituency|census|municipality|suburb|company|corporation|office|apartment|condominium|residential|skyscraper|shopping (mall|centre|center)|railway station|metro station|subway station|skytrain|bus|radio station|television|magazine|consulate|embassy|list of|city (in|of)|town (in|of))\b/i,
  ja: /(通り|道路|国道|県道|小学校|中学校|高等学校|駅|企業|会社|町丁|地区|一覧|選挙区|放送局|大使館|領事館|の市$|の町$|の区$)/,
  es: /\b(calle|avenida|carretera|autopista|escuela|colegio|empresa|compañía|distrito|barrio|estación|lista|circunscripción|emisora|embajada|consulado|ciudad (de|en))\b/i,
  pt: /\b(rua|avenida|rodovia|estrada|escola|colégio|empresa|companhia|distrito|bairro|estação|lista|emissora|embaixada|consulado|município|cidade (de|em|do|da))\b/i,
  fr: /\b(rue|avenue|boulevard|autoroute|route|école|collège|lycée|entreprise|société|quartier|station|gare|liste|circonscription|radio|ambassade|consulat|ville (de|du|en))\b/i
};

// never a story, however long the article: everyday stations and schools
const NEVER = {
  en: /\b((railway|train|metro|subway|underground|tube|skytrain|bus|tram|light rail) (station|stop)|(primary|elementary|middle|secondary|high) school)\b/i,
  ja: /(駅( \(.*\))?|小学校|中学校|高等学校|丁目)$|(^| )(日本の鉄道駅|鉄道駅)/,
  es: /\b(estación (de|del) (metro|tren|ferrocarril|autobús)|escuela (primaria|secundaria))\b/i,
  pt: /\b(estação (de|do|da) (metrô|metro|trem|comboio|ônibus)|estação ferroviária|escola (primária|secundária))\b/i,
  fr: /\b(station (de|du) (métro|tramway)|gare (de|du) RER|école (primaire|secondaire))\b/i
};

/* a map first: only a few, the most substantial, and well apart */
export function pick(pages, wl, max = 5) {
  const scored = [];
  for (const p of pages) {
    const c = p.coordinates && p.coordinates[0];
    if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lon) || typeof p.title !== 'string' || !Number.isInteger(p.pageid)) continue;
    const length = p.length || 0;
    if (length < (wl === 'ja' ? 2000 : 3000)) continue;                // a stub is not a story
    const about = typeof p.description === 'string' ? p.description : '';
    const text = `${p.title} ${about}`;
    if (NEVER[wl].test(p.title) || NEVER[wl].test(about) || (DULL[wl].test(text) && length < 25000)) continue;
    scored.push({ id: `${wl}:${p.pageid}`, title: p.title, lang: wl, lat: c.lat, lon: c.lon, score: length });
  }
  scored.sort((a, b) => b.score - a.score);
  const out = [];
  for (const s of scored) {
    if (out.length >= max) break;
    if (!out.some(o => distance(o.lat, o.lon, s.lat, s.lon) < 200)) out.push(s);
  }
  return out;
}

export async function nearby(lat, lon, radius, wl, signal) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    generator: 'geosearch', ggscoord: `${lat.toFixed(3)}|${lon.toFixed(3)}`,
    ggsradius: String(Math.round(Math.max(200, Math.min(10000, radius)))), ggslimit: '50',
    prop: 'coordinates|description|info', colimit: 'max'
  });
  const res = await fetch(`https://${wl}.wikipedia.org/w/api.php?${q}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error('wikipedia ' + res.status);
  const data = await res.json();
  return pick((data.query && data.query.pages) || [], wl);
}

const summaries = new Map();
export async function summary(wl, title) {
  const key = wl + ':' + title;
  if (summaries.has(key)) return summaries.get(key);
  const ask = async () => {
    const res = await fetch(`https://${wl}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
      { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error('wikipedia ' + res.status);
    return res.json();
  };
  // a busy Wikipedia asks for a second's patience: give it that, once
  const data = await ask().catch(() => new Promise(r => setTimeout(r, 1500)).then(ask));
  const text = typeof data.extract === 'string' ? data.extract.slice(0, 1200) : '';
  if (!text) throw new Error('empty');
  summaries.set(key, text);
  return text;
}
