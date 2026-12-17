'use strict';
// Entités HTML les plus courantes -> texte.
function decodeEntities(s) {
  return String(s || '')
    .replace(/&#(\d{1,6});/g, (m, n) => { const c = Number(n); return c > 0 && c < 0x10ffff ? String.fromCodePoint(c) : ''; })
    .replace(/&#x([0-9a-f]{1,6});/gi, (m, n) => { const c = parseInt(n, 16); return c > 0 && c < 0x10ffff ? String.fromCodePoint(c) : ''; })
    .replace(/&commat;/gi, '@').replace(/&period;/gi, '.').replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'");
}

// Texte visible d'une page, sans styles ni scripts (sauf données structurées). Découpage simple plutôt que
// motifs imbriqués : une page hostile ne doit pas bloquer l'analyse.
function visibleText(html) {
  const drop = (src, tag, keep) => src.split(new RegExp('<' + tag + '\\b', 'i')).map((part, i) => {
    if (!i || (keep && keep.test(part.slice(0, 300)))) return part;
    const end = part.search(new RegExp('</' + tag, 'i'));
    return end < 0 ? '' : part.slice(end);
  }).join(' ');
  return drop(drop(String(html || '').slice(0, 1000000), 'style'), 'script', /^[^>]*ld\+json/i).replace(/<[^<>]{0,2000}>/g, ' ');
}

module.exports = { decodeEntities, visibleText };
