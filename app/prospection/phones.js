'use strict';
// Numéros de téléphone : lecture, mise au format international, mobile ou fixe.
// Aucun accès réseau ni base de données.

const { decodeEntities, visibleText } = require('./entities');

// Pays : indicatif, longueur du numéro national, mobile et fixe (premiers chiffres du numéro national).
// `zero` : le 0 initial se compose dans le pays mais pas après l'indicatif.
const PLANS = {
  229: { len: [10], mobile: /^01[4569]/, fixe: /^012/, names: ['bénin', 'benin'] },
  228: { len: [8], mobile: /^[79]/, fixe: /^2/, names: ['togo'] },
  221: { len: [9], mobile: /^7/, fixe: /^3/, names: ['sénégal', 'senegal'] },
  225: { len: [10], mobile: /^0[157]/, fixe: /^2/, names: ['côte d’ivoire', 'cote d’ivoire'] },
  226: { len: [8], mobile: /^[567]/, fixe: /^2/, names: ['burkina faso', 'burkina'] },
  223: { len: [8], mobile: /^[5-9]/, fixe: /^[24]/, names: ['mali'] },
  227: { len: [8], mobile: /^[789]/, fixe: /^2/, names: ['niger'] },
  224: { len: [9], mobile: /^6/, fixe: /^[37]/, names: ['guinée', 'guinee'] },
  237: { len: [9], mobile: /^6/, fixe: /^2/, names: ['cameroun'] },
  241: { len: [8], zero: true, mobile: /^[67]/, fixe: /^1/, names: ['gabon'] },
  242: { len: [9], mobile: /^0[456]/, fixe: /^2/, names: ['congo'] },
  33: { len: [9], zero: true, mobile: /^[67]/, fixe: /^[1-589]/, names: ['france'] },
  32: { len: [8, 9], zero: true, mobile: /^4\d{8}$/, fixe: /^[1-9]\d{7}$/, names: ['belgique'] },
  41: { len: [9], zero: true, mobile: /^7[4-9]/, fixe: /^[2-6]/, names: ['suisse'] },
  352: { len: [6, 8, 9], mobile: /^6\d{8}$/, fixe: /^[2-9]/, names: ['luxembourg'] },
  212: { len: [9], zero: true, mobile: /^[67]/, fixe: /^5/, names: ['maroc'] },
  216: { len: [8], mobile: /^[2459]/, fixe: /^[37]/, names: ['tunisie'] },
  1: { len: [10], mobile: null, fixe: null, names: ['canada'] },     // mobiles et fixes indiscernables
};
const BY_COUNTRY = {};
Object.keys(PLANS).forEach((cc) => PLANS[cc].names.forEach((n) => { BY_COUNTRY[n] = cc; }));
const callingCode = (country) => BY_COUNTRY[String(country || '').trim().toLowerCase().replace(/'/g, '’')] || '';

const NONE = { tel: '', type: '' };
function check(cc, national) {
  const plan = PLANS[cc];
  let n = national;
  if (plan.zero && n.startsWith('0')) n = n.slice(1);
  if (cc === '1' && n.length === 11 && n.startsWith('1')) n = n.slice(1);
  if (cc === '229' && n.length === 8) n = '01' + n;             // ancien format béninois, avant novembre 2024
  if (!plan.len.includes(n.length) || /^(\d)\1+$/.test(n) || /^1234567/.test(n)) return NONE;
  if (cc === '33' && /^8/.test(n)) return NONE;                  // numéros surtaxés
  const type = plan.mobile && plan.mobile.test(n) ? 'mobile' : plan.fixe && plan.fixe.test(n) ? 'fixe' : '';
  if (plan.mobile && !type) return NONE;                         // préfixe inexistant dans ce pays
  return { tel: '+' + cc + n, type };
}
// Un numéro brut -> { tel: '+229…', type: 'mobile' | 'fixe' | '' }. tel vide si le numéro n'est pas sûr.
function parseOne(raw, country) {
  let s = String(raw || '').replace(/\(0\)/g, '').replace(/(?:ext|poste|#).*$/i, '').trim();
  const intl = /^(\+|00)/.test(s);
  let d = s.replace(/\D/g, '');
  if (intl && s.startsWith('00')) d = d.slice(2);
  if (d.length < 6 || d.length > 15) return NONE;
  const home = callingCode(country);
  if (intl) {
    const cc = Object.keys(PLANS).sort((a, b) => b.length - a.length).find((c) => d.startsWith(c));
    return cc ? check(cc, d.slice(cc.length)) : NONE;
  }
  if (!home) return NONE;
  const local = check(home, d);
  if (local.tel) return local;
  return d.startsWith(home) ? check(home, d.slice(home.length)) : NONE;
}
// Champ pouvant contenir plusieurs numéros (« 01 … / 06 … ») : le mobile d'abord.
function parse(raw, country) {
  const list = String(raw || '').slice(0, 400).split(/[;/,|]|\bou\b/).map((x) => parseOne(x, country)).filter((x) => x.tel);
  return list.find((x) => x.type === 'mobile') || list[0] || NONE;
}

// Meilleur numéro publié sur une page : lien WhatsApp, puis lien d'appel, données structurées, numéro international écrit.
function fromHtml(html, country) {
  const src = decodeEntities(String(html || '').slice(0, 1600000));
  const decode = (v) => { try { return decodeURIComponent(v); } catch (e) { return v; } };
  const all = (rx) => [...src.matchAll(rx)].slice(0, 40).map((m) => decode(m[1]));
  for (const n of all(/(?:wa\.me\/|whatsapp\.com\/send\/?\?(?:[^"'\s<>]{0,200}&)?phone=|whatsapp:\/\/send\/?\?phone=)(\+?[\d%]{8,24})/gi)) {
    const r = parseOne('+' + n.replace(/\D/g, '').replace(/^00/, ''), country);
    if (r.tel) return { ...r, whatsapp: true };
  }
  const found = [
    ...all(/href\s*=\s*["']\s*tel:([^"'<>]{6,40})/gi),
    ...all(/"telephone"\s*:\s*"([^"]{6,40})"/gi),
    ...(visibleText(src).match(/(?<!\d)\+\d[\d\s.()-]{8,20}\d/g) || []).slice(0, 20),
  ].map((x) => parseOne(x, country)).filter((x) => x.tel);
  // Le numéro d'un autre pays sur la page (hébergeur, créateur du site) passe après ceux du pays cherché.
  const home = callingCode(country);
  const rank = (x) => (home && x.tel.startsWith('+' + home) ? 0 : 2) + (x.type === 'fixe' ? 1 : 0);
  found.sort((a, b) => rank(a) - rank(b));
  return { ...(found[0] || NONE), whatsapp: false };
}

// Affichage : « +229 01 68 88 45 34 ».
function pretty(tel) {
  const cc = Object.keys(PLANS).sort((a, b) => b.length - a.length).find((c) => String(tel).startsWith('+' + c));
  if (!cc) return String(tel || '');
  const n = String(tel).slice(cc.length + 1);
  const odd = n.length % 2 ? n.slice(0, cc === '33' ? 1 : 3) : '';
  return '+' + cc + ' ' + (odd ? odd + ' ' : '') + n.slice(odd.length).replace(/(\d\d)(?=\d)/g, '$1 ');
}

module.exports = { parse, parseOne, fromHtml, pretty, callingCode };
