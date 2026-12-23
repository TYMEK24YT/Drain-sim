// Texts. English strings are the keys; locales/<code>.json hold the translations (npm run locales packs them into locales.js).
import { LOCALES } from './locales.js';
let dict = {};
export const lang = { code: 'en', rtl: false };
export const tr = (s, v) => {
  let t = dict[s] || s;
  if (v) for (const k in v) t = t.split('{' + k + '}').join(v[k]);
  return t;
};
const RTL = ['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ug', 'dv', 'ckb'],
  KEY = 'drainsim-lang-';
// every ISO 639-1 language plus a few big ones without a two letter code
const ALL =
  'aa ab af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi hr ht hu hy ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tn to tr ts tt ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zh-Hant zu fil ceb haw hmn szl csb ckb'.split(
    ' '
  );
const saved = c => {
  try {
    return JSON.parse(localStorage.getItem(KEY + c) || 'null');
  } catch {
    return null;
  }
};
export const keys = () => Object.keys(LOCALES.pl || {});
export const template = c => {
  const d = LOCALES[c] || saved(c) || {},
    o = { _code: c };
  for (const k of keys()) o[k] = d[k] || '';
  return o;
};
export function importLang(j) {
  const c = String(j._code || ''),
    d = {};
  if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(c)) throw new Error('code');
  for (const k of keys()) if (typeof j[k] === 'string' && j[k]) d[k] = j[k].slice(0, 400);
  if (!Object.keys(d).length) throw new Error('empty');
  localStorage.setItem(KEY + c, JSON.stringify(d));
  return c;
}
let list = null;
export function allLanguages() {
  if (list) return list;
  const en = new Intl.DisplayNames(['en'], { type: 'language' }),
    o = [];
  for (const c of ALL) {
    let n = c,
      e = c;
    try {
      e = en.of(c) || c;
      n = new Intl.DisplayNames([c], { type: 'language' }).of(c) || e;
    } catch {}
    if (e === c) continue;
    o.push({ code: c, native: n[0].toLocaleUpperCase() + n.slice(1), english: e, ready: c === 'en' || !!LOCALES[c] });
  }
  return (list = o.sort((a, b) => b.ready - a.ready || a.native.localeCompare(b.native)));
}
// click: the player chose the language, so the browser may translate what a pack does not have yet
export async function useLang(c, say = () => {}, click = false) {
  if (c === 'auto') {
    c = 'en';
    for (const l of navigator.languages || [navigator.language || 'en']) {
      const q = l.toLowerCase(),
        z = /^zh-(tw|hk|mo|hant)/.test(q) ? 'zh-Hant' : q === 'no' ? 'nb' : q.split('-')[0];
      if (z === 'en' || LOCALES[z] || saved(z)) {
        c = z;
        break;
      }
    }
  }
  let d = { ...(LOCALES[c] || {}), ...(saved(c) || {}) };
  const none = !Object.keys(d).length;
  if (c !== 'en' && none) {
    d = await auto(c, say);
    if (!d) return false;
  } else if (c !== 'en' && c !== 'pl' && click) {
    const more = await auto(
      c,
      say,
      keys().filter(k => !d[k])
    );
    if (more) d = { ...more, ...d };
  }
  lang.code = c;
  lang.rtl = RTL.includes(c);
  dict = c === 'en' ? {} : d;
  return true;
}
// translation done by the browser itself, on this computer
async function auto(c, say, only) {
  try {
    if (!('Translator' in self)) return null;
    const o = { sourceLanguage: 'en', targetLanguage: c };
    if ((await Translator.availability(o)) === 'unavailable') return null;
    say(tr('Downloading the language…'));
    const t = await Translator.create({
        ...o,
        monitor: m => m.addEventListener('downloadprogress', e => say(tr('Downloading the language…') + ' ' + Math.round(e.loaded * 100) + '%')),
      }),
      d = { ...(saved(c) || {}) },
      k = only || keys();
    for (let i = 0; i < k.length; i++) {
      const x = await t.translate(k[i]);
      if ((k[i].match(/\{\w+\}/g) || []).every(p => x.includes(p))) d[k[i]] = x;
      if (i % 12 === 0) say(tr('Translating…') + ' ' + Math.round((i / k.length) * 100) + '%');
    }
    localStorage.setItem(KEY + c, JSON.stringify(d));
    say('');
    return d;
  } catch (e) {
    console.warn(e);
    return null;
  }
}
