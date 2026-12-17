// Prospection : numéros, adresses à écarter, messages.
const test = require('node:test');
const assert = require('node:assert');
const phones = require('../app/prospection/phones');
const core = require('../app/prospection/core');
const K = require('../app/knowledge');

test('numéros : format international, mobile préféré, numéros douteux refusés', () => {
  const cases = [
    ['97 12 34 56', 'Bénin', '+2290197123456', 'mobile'], ['+229 01 68 88 45 34', 'Bénin', '+2290168884534', 'mobile'],
    ['01 42 68 53 00 / 06 12 34 56 78', 'France', '+33612345678', 'mobile'], ['01 42 68 53 00', 'France', '+33142685300', 'fixe'],
    ['0475 12 34 56', 'Belgique', '+32475123456', 'mobile'], ['+41 (0)22 345 67 89', 'Suisse', '+41223456789', 'fixe'],
    ['07 08 09 10 11', "Côte d'Ivoire", '+2250708091011', 'mobile'], ['77 123 45 67', 'Sénégal', '+221771234567', 'mobile'],
    ['0612345678', 'Maroc', '+212612345678', 'mobile'], ['514 555 0199', 'Canada', '+15145550199', ''],
    ['08 92 12 34 56', 'France', '', ''], ['123', 'Bénin', '', ''], ['06 12 34 56 78', '', '', ''], ['', 'France', '', ''],
  ];
  for (const [raw, country, tel, type] of cases) assert.deepStrictEqual(phones.parse(raw, country), { tel, type }, raw);
});
test('numéros d’un site : WhatsApp d’abord, sinon le pays cherché, en temps borné', () => {
  assert.deepStrictEqual(phones.fromHtml('<a href="tel:0142685300">x</a><a href="https://wa.me/33612345678">w</a>', 'France'), { tel: '+33612345678', type: 'mobile', whatsapp: true });
  assert.strictEqual(phones.fromHtml('<a href="https://api.whatsapp.com/send?text=a&amp;phone=2290197123456">w</a>', 'Bénin').tel, '+2290197123456');
  assert.strictEqual(phones.fromHtml('<p>+33 6 12 34 56 78</p><a href="tel:+22920123456">', 'France').tel, '+33612345678');
  assert.strictEqual(phones.fromHtml('<p>Rien</p>', 'France').tel, '');
  const t0 = Date.now();
  for (const s of ['+1', 'href=', '<script', 'whatsapp.com/send?', '+33 ', '"telephone":', '<']) phones.fromHtml(s.repeat(1500000 / s.length), 'France');
  assert.ok(Date.now() - t0 < 4000, 'trop lent : ' + (Date.now() - t0) + ' ms');
});
test('adresses : administrations, écoles et services internes écartés', () => {
  for (const e of ['ce.0690074f@ac-lyon.fr', 'rh@salon.fr', 'dpo@salon.fr', 'contact@interieur.gouv.fr', 'info@school.edu', 'facturation@salon.fr']) assert.ok(!core.isContactEmail(e), e);
  for (const e of ['contact@salon.fr', 'salon.lea@gmail.com', 'marie@education-conseil.com', 'info@chalet.ch']) assert.ok(core.isContactEmail(e), e);
  assert.deepStrictEqual(core.extractEmails('<a href="mailto:rh@salon.fr">a</a><a href="mailto:contact@salon.fr">b</a>', 'https://salon.fr'), ['contact@salon.fr']);
});
test('premier message WhatsApp : honnête, au nom de l’agence, lien sûr', () => {
  const p = { name: 'Chez Ama', city: 'Cotonou', category: 'amenity=restaurant', placeId: 'osm:1', tel: '+2290197123456', audit: { done: true } };
  const t = core.whatsappText(p);
  assert.match(t, /nous n’avons pas trouvé de site web/i); assert.ok(!/\b(je|mon|undefined|null)\b/i.test(t), t);
  assert.ok(core.whatsappUrl(p).startsWith('https://wa.me/2290197123456?text=')); assert.strictEqual(core.whatsappUrl({ ...p, tel: '' }), '');
});
test('connaissances : seuls les prix publiés sont reconnus', () => {
  for (const [n, u, c] of [['1 200', '€', 'un site vitrine'], ['200 000', 'FCFA', 'Site vitrine'], ['2 500', '€', 'pour un e-commerce'], ['290', '€', 'une fiche Google Business']]) assert.ok(K.isPublicPrice(n, u, c), c);
  for (const [n, u, c] of [['1 200', 'FCFA', 'un site vitrine'], ['777', '€', 'un site vitrine'], ['35 000', 'FCFA', 'un e-commerce'], ['1 200', '€', 'votre projet']]) assert.ok(!K.isPublicPrice(n, u, c), c);
  assert.ok(!/undefined|\$\{/.test(K.FACTS + K.METHOD + K.MAIL_PLAYBOOK + K.PROSPECTION_BRIEF));
});
test('site deviné depuis l’adresse : jamais un fournisseur d’accès ni un autre site', () => {
  for (const e of ['a@bluewin.ch', 'a@skynet.be', 'a@hotmail.be', 'a@yahoo.ca', 'a@gmail.com']) assert.strictEqual(core.ownDomainOf(e), '', e);
  assert.strictEqual(core.ownDomainOf('contact@salon-lea.fr'), 'salon-lea.fr');
  assert.ok(core.sameSite('https://www.salon-lea.fr/accueil', 'salon-lea.fr')); assert.ok(!core.sameSite('https://parking.test/', 'salon-lea.fr'));
});
test('WhatsApp : aucun constat sur un site pas encore analysé', () => {
  const t = core.whatsappText({ name: 'Salon Léa', city: 'Lyon', placeId: 'osm:1', website: 'https://salon-lea.fr', audit: { done: false } });
  assert.ok(!/pas trouvé|pas réussi/.test(t), t);
});
test('page hostile : lecture en temps borné', () => {
  const t0 = Date.now();
  for (const x of ['<', '<meta ', '<style', '<script', '<title>', 'a@', 'a.', 'mailto:', '<a href="b"']) { const h = x.repeat(1500000 / x.length); core.extractEmails(h, 'https://x.fr'); core.auditPage({ hasWebsite: true, reachable: true, html: h, finalUrl: 'https://x.fr' }); }
  assert.ok(Date.now() - t0 < 12000, 'trop lent : ' + (Date.now() - t0) + ' ms');
});
test('réponse rattachée : seulement avec l’identifiant complet de notre message', () => {
  const id = 'a'.repeat(24), mid = '<pl.' + id + '.0.0123456789ab@go.pirabellabs.com>';
  assert.ok(core.isReplyToOurMessage(mid, id, [{ messageId: mid }])); assert.ok(!core.isReplyToOurMessage('<pl.' + id + '.0.ffffffffffff@x.fr>', id, [{ messageId: mid }]));
});
