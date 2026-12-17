// Tests du moteur de messagerie : base, IMAP, IA et envoi remplacés par des doublures en mémoire.
// Lancer : npm test
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
process.env.JWT_SECRET = 'secret-de-test';
const root = path.join(__dirname, '..', 'app');
const stub = (file, exports) => { const id = require.resolve(path.join(root, file)); require.cache[id] = { id, filename: id, loaded: true, exports }; };

// --- mini base en mémoire : juste ce que le moteur utilise
const get = (o, k) => o[k];
function match(d, q) {
  return Object.entries(q).every(([k, v]) => {
    if (k === '$or') return v.some((x) => match(d, x));
    const a = get(d, k);
    if (v && typeof v === 'object' && !(v instanceof Date) && Object.keys(v)[0] && Object.keys(v)[0][0] === '$') return Object.entries(v).every(([op, x]) =>
      op === '$nin' ? !x.includes(a) : op === '$in' ? x.includes(a) : op === '$ne' ? a !== x : op === '$lt' ? a != null && a < x : op === '$gt' ? a != null && a > x : op === '$gte' ? a != null && a >= x : false);
    return String(a) === String(v);
  });
}
function model() {
  const rows = []; let n = 0;
  class M {
    constructor(d) { Object.assign(this, { status: 'nouveau', attachments: [], draftBody: '', draftSubject: '', references: '', subject: '', text: '', error: '', updatedAt: new Date(), createdAt: new Date() }, d); this._id = this._id || 'id' + (++n); }
    async save() { if (!rows.includes(this)) { if (this.mailbox && rows.some((r) => r.mailbox === this.mailbox && r.uid === this.uid)) { const e = new Error('dup'); e.code = 11000; throw e; } rows.push(this); } return this; }
    static async create(d) { return new M(d).save(); }
    static chain(list) { const c = { sort: () => c, limit: (k) => { if (Array.isArray(list)) list = list.slice(0, k); return c; }, select: () => c, lean: async () => list, then: (f, r) => Promise.resolve(list).then(f, r) }; return c; }
    static find(q) { return M.chain(rows.filter((d) => match(d, q))); }
    static findOne(q) { return M.chain(rows.find((d) => match(d, q)) || null); }
    static findById(id) { return M.findOne({ _id: id }); }
    static async exists(q) { return rows.some((d) => match(d, q)); }
    static async countDocuments(q) { return rows.filter((d) => match(d, q)).length; }
    static async updateMany(q, u) { rows.filter((d) => match(d, q)).forEach((d) => Object.assign(d, u.$set)); }
    static async updateOne(q, u) { const d = rows.find((x) => match(x, q)); if (d) Object.assign(d, u.$set); return { matchedCount: d ? 1 : 0 }; }
    static findOneAndUpdate(q, u) { const d = rows.find((x) => match(x, q)); if (d) Object.assign(d, u.$set); return M.chain(d || null); }
  }
  M.rows = rows; return M;
}
const Inbound = model(), Mailbox = model(), Sent = model(), Lead = model(), Setting = model();
stub('models/InboundEmail', Inbound); stub('models/Mailbox', Mailbox); stub('models/SentEmail', Sent); stub('models/Lead', Lead); stub('models/Setting', Setting);

let replyHook = async () => null; const replies = [];
let outreach = '';
stub('prospection/engine', { contextFor: async () => outreach, replyFromMailbox: async (m) => { replies.push(m); return replyHook(m); } });
const mailer = []; let mailerOk = true;
stub('config/email', { sendEmail: async (to, subject, html, o) => { mailer.push({ to, subject, html, o }); return { ok: mailerOk, errorName: 'x' }; } });
let answer = {};
process.env.ANTHROPIC_API_KEY = 'test';
const prompts = [];
const K = require(path.join(root, 'knowledge'));
stub('agents', { AGENCY_KNOWLEDGE: K.FACTS, MAIL_PLAYBOOK: K.MAIL_PLAYBOOK, isPublicPrice: K.isPublicPrice, isPublicDelay: K.isPublicDelay, ANTHROPIC_MODEL_PRO: 'pro', ANTHROPIC_MODEL_FAST: 'fast', callAnthropic: async ({ messages }) => { prompts.push(messages); return answer ? { ok: true, data: { choices: [{ message: { content: JSON.stringify(answer) } }] } } : { ok: false }; } });
const imap = require(path.join(root, 'inbox/imap'));
let fetched = null; const filed = [];
const realFetchNew = imap.fetchNew;
imap.withMailbox = async (box, fn) => fn({});
imap.fetchNew = async () => { if (fetched instanceof Error) throw fetched; return fetched; };
let webmail = false; imap.isAnswered = async () => webmail;
imap.fileReply = async (c, m) => { filed.push(m); };
const engine = require(path.join(root, 'inbox/engine'));
const vault = require(path.join(root, 'inbox/vault'));

const mail = (uid, o = {}) => ({ uid, internalDate: new Date(), mail: { messageId: `<${uid}@x>`, inReplyTo: '', references: '', fromEmail: 'client@exemple.test', fromName: 'Marie Exemple', subject: 'Un site', text: 'Bonjour, je voudrais un site.', snippet: '', attachments: [], automated: false, verified: true, receivedAt: new Date(), ...o } });
const good = { categorie: 'prospect', qualification: 'chaud', resume: 'Veut un site.', peut_envoyer_seul: true, objet: 'Re: Un site', reponse: 'Merci pour votre message. Quel est votre métier ?' };
async function box(mode, o = {}) {
  [Inbound, Mailbox, Sent].forEach((m) => { m.rows.length = 0; }); mailer.length = 0; filed.length = 0; mailerOk = true; answer = good;
  return Mailbox.create({ address: 'contact@pirabellabs.com', mode, hourlyCap: 15, uidValidity: '7', lastUid: 10, lockUntil: null, ...o });
}

test('mot de passe : chiffré, relisible, lié à son adresse', () => {
  const s = vault.seal('mot-de-passe', 'a@x.fr');
  assert.ok(!s.includes('mot-de-passe'));
  assert.strictEqual(vault.open(s, 'A@x.fr'), 'mot-de-passe');
  assert.throws(() => vault.open(s, 'b@x.fr'));
  assert.notStrictEqual(s, vault.seal('mot-de-passe', 'a@x.fr'));
});
test('serveur interne refusé', async () => { await assert.rejects(imap.resolveHost('localhost')); await assert.rejects(imap.resolveHost('127.0.0.1')); await assert.rejects(imap.resolveHost('169.254.169.254')); });

test('premier branchement : historique repris, aucune réponse envoyée', async () => {
  const b = await box('auto', { uidValidity: '', lastUid: 0 });
  fetched = { first: true, uidValidity: '7', top: 30, messages: [mail(29), { ...mail(30), answered: true }] };
  const r = await engine.syncBox(b._id);
  assert.strictEqual(r.received, 2); assert.strictEqual(mailer.length, 0); assert.strictEqual(b.lastUid, 30);
  assert.deepStrictEqual(Inbound.rows.map((d) => d.status), ['archive', 'repondu']);
});
test('mode auto : répond une fois, dans le fil, à l’expéditeur', async () => {
  const b = await box('auto');
  fetched = { first: false, uidValidity: '7', top: 11, messages: [mail(11)] };
  const r = await engine.syncBox(b._id);
  assert.strictEqual(r.sent, 1); assert.strictEqual(mailer[0].to, 'client@exemple.test');
  assert.strictEqual(mailer[0].o.headers['In-Reply-To'], '<11@x>'); assert.strictEqual(mailer[0].o.headers['Auto-Submitted'], 'auto-replied');
  assert.match(mailer[0].o.text, /^Bonjour Marie,/); assert.match(mailer[0].o.text, /Pirabel Labs$/);
  assert.strictEqual(filed.length, 1); assert.strictEqual(b.lastUid, 11);
  await engine.syncBox(b._id);                                                  // même message relu
  assert.strictEqual(mailer.length, 1); assert.strictEqual(Inbound.rows.length, 1);
});
test('mode brouillon : prépare sans envoyer ; mode lecture : ne rédige pas', async () => {
  let b = await box('brouillon'); fetched = { uidValidity: '7', messages: [mail(11)] };
  await engine.syncBox(b._id); assert.strictEqual(mailer.length, 0); assert.strictEqual(Inbound.rows[0].status, 'brouillon');
  b = await box('lecture'); await engine.syncBox(b._id);
  assert.strictEqual(Inbound.rows[0].draftBody, ''); assert.strictEqual(Inbound.rows[0].status, 'nouveau'); assert.strictEqual(mailer.length, 0);
});
test('jamais d’envoi seul : montant, sujet sensible, automate, nous-mêmes, doute de l’IA', async () => {
  const cases = [
    [{}, { reponse: 'Votre site coûtera 1 200 €.' }], [{}, { reponse: 'Comptez 200 000 FCFA.' }], [{}, { reponse: 'Vous aurez 20 % de remise.' }],
    [{ text: 'Je demande un remboursement' }, {}], [{ subject: 'Mise en demeure' }, {}], [{ text: 'Donnez-moi votre mot de passe' }, {}],
    [{ fromEmail: 'no-reply@exemple.test' }, {}], [{ automated: true }, {}], [{ fromEmail: 'autre@pirabellabs.com' }, {}],
    [{ verified: false }, {}], [{ subject: 'Voir pirate-login.com' }, {}],
    [{}, { reponse: 'Comptez 500 000 francs CFA.' }], [{}, { reponse: 'Environ cinq cents euros.' }], [{}, { reponse: 'Appelez le +229 01 23 45 67 89.' }],
    [{}, { reponse: 'Écrivez sur https://wa.me/22900000000' }], [{}, { reponse: 'Connectez-vous sur pirate-login.com/compte' }], [{}, { reponse: 'Nous commençons le 12 janvier.' }],
    [{ text: 'Please send a refund for my invoices' }, {}], [{ text: 'Où sont vos factures ?' }, {}],
    [{}, { peut_envoyer_seul: false }], [{}, { categorie: 'sensible' }], [{}, { reponse: 'Cliquez sur https://pirate.test/x' }],
  ];
  for (const [m, a] of cases) {
    const b = await box('auto'); answer = { ...good, ...a }; fetched = { uidValidity: '7', messages: [mail(11, m)] };
    await engine.syncBox(b._id); assert.strictEqual(mailer.length, 0, JSON.stringify([m, a]));
  }
});
test('contenu hostile : liens et adresses étrangers retirés, en-têtes nettoyés', async () => {
  const t = engine.stripForeignLinks('voir https://pirate.test, www.pirate.test, https://pirabellabs.com.pirate.test, vole@pirate.test et https://www.pirabellabs.com/rdv');
  assert.ok(!/pirate/.test(t), t); assert.ok(t.includes('https://www.pirabellabs.com/rdv'));
  const b = await box('brouillon'); fetched = { uidValidity: '7', messages: [mail(11, { messageId: '<a@x>\r\nBcc: vole@pirate.test' })] };
  await engine.syncBox(b._id);
  const r = await engine.sendReply(Inbound.rows[0]._id, b, { subject: 'Objet\r\nBcc: x@y.z', body: '<script>alert(1)</script>' });
  assert.ok(r.ok); const m = mailer[0];
  assert.ok(!/[\r\n]/.test(m.subject + m.o.headers['In-Reply-To'] + m.o.headers.References)); assert.ok(!m.html.includes('<script>'));
});
test('double clic : une seule réponse part ; échec d’envoi : le brouillon reste', async () => {
  const b = await box('brouillon'); fetched = { uidValidity: '7', messages: [mail(11)] }; await engine.syncBox(b._id);
  const id = Inbound.rows[0]._id;
  const two = await Promise.all([engine.sendReply(id, b, { body: 'Un' }), engine.sendReply(id, b, { body: 'Deux' })]);
  assert.strictEqual(two.filter((x) => x.ok).length, 1); assert.strictEqual(mailer.length, 1);
  await box('brouillon'); const b2 = Mailbox.rows[0]; await engine.syncBox(b2._id); mailerOk = false;
  const ko = await engine.sendReply(Inbound.rows[0]._id, b2, { body: 'Texte gardé' });
  assert.ok(!ko.ok); assert.strictEqual(Inbound.rows[0].status, 'brouillon'); assert.strictEqual(Inbound.rows[0].draftBody, 'Texte gardé');
});
test('IA en panne : le message est gardé, à traiter', async () => {
  const b = await box('auto'); answer = null; fetched = { uidValidity: '7', messages: [mail(11)] };
  await engine.syncBox(b._id); assert.strictEqual(Inbound.rows[0].status, 'nouveau'); assert.strictEqual(mailer.length, 0); assert.strictEqual(b.lastUid, 11);
});
test('plafond : deux réponses automatiques par personne et par jour', async () => {
  const b = await box('auto');
  for (const uid of [11, 12, 13]) { fetched = { uidValidity: '7', messages: [mail(uid)] }; await engine.syncBox(b._id); }
  assert.strictEqual(mailer.length, 2); assert.strictEqual(Inbound.rows[2].status, 'brouillon');
});
test('panne IMAP : erreur claire, curseur intact, verrou libéré', async () => {
  const b = await box('auto'); const e = new Error('Command failed'); e.authenticationFailed = true; fetched = e;
  const r = await engine.syncBox(b._id);
  assert.strictEqual(r.ok, false); assert.match(b.lastError, /mot de passe refusé/); assert.strictEqual(b.lastUid, 10); assert.strictEqual(b.lockUntil, null);
});

test('objet : construit par nous, jamais dicté par l’IA', async () => {
  const b = await box('brouillon'); answer = { ...good, objet: 'Payez sur pirate.test' }; fetched = { uidValidity: '7', messages: [mail(11, { subject: 'RE: re: Un site' })] };
  await engine.syncBox(b._id); assert.strictEqual(Inbound.rows[0].draftSubject, 'Re: Un site');
});
test('brouillon modifié entre le tri et l’envoi : l’envoi automatique s’arrête', async () => {
  const b = await box('brouillon'); fetched = { uidValidity: '7', messages: [mail(11)] }; await engine.syncBox(b._id);
  const d = Inbound.rows[0]; d.autoEligible = true; const before = d.draftBody; d.draftBody = 'Corrigé à la main';
  const r = await engine.sendReply(d._id, b, { mode: 'auto', expect: before });
  assert.ok(!r.ok); assert.strictEqual(mailer.length, 0); assert.strictEqual(d.status, 'brouillon');
});
test('message qui bloque l’analyse : passé, la relève continue', async () => {
  const b = await box('auto'); fetched = { uidValidity: '7', messages: [{ uid: 11, mail: null }, mail(12)] };
  const r = await engine.syncBox(b._id); assert.strictEqual(r.ok, true); assert.strictEqual(b.lastUid, 12); assert.strictEqual(mailer.length, 1);
});
test('adresses et HTML piégés : refusés, en temps borné', async () => {
  const t0 = Date.now();
  assert.strictEqual(imap.parseAddress('@'.repeat(50000) + 'a@b.com'), '');
  assert.strictEqual(imap.parseAddress("'-alert.constructor`x`-'@evil.com"), '');
  assert.strictEqual(imap.parseAddress(' Marie.D+1@Exemple.Test '), 'marie.d+1@exemple.test');
  imap.htmlToText('<style>'.repeat(40000)); imap.htmlToText('<'.repeat(300000));
  assert.strictEqual(imap.htmlToText('<style>a{}</style><p>Bonjour&nbsp;Marie</p><script>x()</script>'), 'Bonjour Marie');
  const m = await imap.normalize(Buffer.from('From: a@b.com\r\nTo: "' + '@'.repeat(20000) + '" <c@pirabellabs.com>\r\nSubject: x\r\n\r\nSalut'));
  assert.strictEqual(m.toEmail, 'c@pirabellabs.com');
  for (const s of ['@', 'a.', '1 ', 'a@', '-', '1/']) { const x = s.repeat(8000 / s.length); engine.stripForeignLinks(x); engine.COMMIT_RX.test(x); engine.SENSITIVE_RX.test(x); }
  assert.ok(Date.now() - t0 < 2000, 'trop lent : ' + (Date.now() - t0) + ' ms');
});
test('expéditeur authentifié : seul l’en-tête de notre serveur compte', () => {
  const h = (key, line) => ({ key, line });
  assert.ok(imap.isVerified([h('authentication-results', 'mx; dmarc=pass')], 'a@b.com'));
  assert.ok(imap.isVerified([h('authentication-results', 'mx; dkim=pass header.d=b.com')], 'a@b.com'));
  assert.ok(!imap.isVerified([h('authentication-results', 'mx; dkim=pass header.d=pirate.test')], 'a@b.com'));
  assert.ok(!imap.isVerified([h('received', 'x'), h('authentication-results', 'mx; dmarc=pass')], 'a@b.com'));
  assert.ok(!imap.isVerified([], 'a@b.com'));
  assert.ok(!imap.isVerified([h('authentication-results', 'mx; spf=pass smtp.mailfrom=dmarc=pass@evil.com; dmarc=fail')], 'a@b.com'));
});

// Faux client IMAP, pour éprouver la vraie relève.
const raw = (uid) => Buffer.from('From: a@b.com\r\nMessage-ID: <' + uid + '@x>\r\nSubject: s\r\n\r\nSalut');
const client = (uids, onFetch = () => {}) => { const c = { usable: true, mailbox: { uidValidity: 7, uidNext: 99 }, getMailboxLock: async () => ({ release() {} }), search: async () => uids,
  fetchOne: async (u) => { onFetch(Number(u), c); return { uid: Number(u), source: raw(u), flags: new Set(), internalDate: new Date() }; } }; return c; };
const cur = { uidValidity: '7', lastUid: 10, crashUid: 0 };

test('relève : le repère est effacé dès la lecture finie, un message fautif est sauté', async () => {
  const marks = [];
  const r = await realFetchNew(client([11, 12, 13]), cur, { limit: 6, history: 30, onStart: async (u) => marks.push(u) });
  assert.deepStrictEqual(marks, [11, 12, 13, 0]); assert.strictEqual(r.messages.filter((m) => m.mail).length, 3);
  const s = await realFetchNew(client([11, 12]), { ...cur, crashUid: 11 }, { limit: 6, history: 30 });
  assert.strictEqual(s.messages[0].mail, null); assert.ok(s.messages[1].mail);
});
test('coupure réseau en cours de relève : rien n’est perdu', async () => {
  const cut = client([11, 12, 13], (u, c) => { if (u === 12) { c.usable = false; throw new Error('closed'); } });
  await assert.rejects(realFetchNew(cut, cur, { limit: 6, history: 30 }));
  const one = client([11, 12], (u) => { if (u === 11) throw new Error('NO'); });      // refus d'un seul message
  assert.ok((await realFetchNew(one, cur, { limit: 6, history: 30 })).messages[1].mail);
});
test('budget de temps épuisé : les messages restants attendent la relève suivante', async () => {
  const b = await box('brouillon'); fetched = { uidValidity: '7', messages: [mail(11), mail(12)] };
  await engine.syncBox(b._id, { budgetMs: 100 });
  assert.strictEqual(b.lastUid, 11); assert.strictEqual(b.crashUid, 0); assert.strictEqual(Inbound.rows.length, 1);
});
test('action confirmée puis en échec : Mongoose enregistre bien le retour à « en attente »', () => {
  const PA = require(path.join(root, 'models/PendingAction'));
  const pa = PA.hydrate({ _id: '64b000000000000000000001', status: 'en_attente', tool: 'x' });
  pa.status = 'en_cours'; pa.status = 'en_attente';
  assert.ok(pa.isModified('status'));
});

test('réponse d’un prospect : rattachée à sa fiche ; « STOP » : aucune réponse ne part', async () => {
  let b = await box('auto', { uidValidity: '', lastUid: 0 }); replies.length = 0; replyHook = async () => ({ leadId: 'fiche1' });
  fetched = { first: true, uidValidity: '7', top: 5, messages: [mail(5)] };
  await engine.syncBox(b._id); assert.strictEqual(Inbound.rows[0].leadId, 'fiche1'); assert.strictEqual(replies.length, 1);
  b = await box('auto'); replyHook = async () => ({ optOut: true }); fetched = { uidValidity: '7', messages: [mail(11, { text: 'STOP' })] };
  await engine.syncBox(b._id); assert.strictEqual(Inbound.rows[0].status, 'ignore'); assert.strictEqual(mailer.length, 0);
  replyHook = async () => null;
});

test('mode auto : collaboration, candidature, partenariat répondus ; démarchage classé sans réponse', async () => {
  for (const categorie of ['collaboration', 'candidature', 'partenariat', 'support', 'rendez_vous']) {
    const b = await box('auto'); answer = { ...good, categorie }; fetched = { uidValidity: '7', messages: [mail(11)] };
    await engine.syncBox(b._id); assert.strictEqual(mailer.length, 1, categorie); assert.strictEqual(Inbound.rows[0].category, categorie);
  }
  const b = await box('auto'); answer = { ...good, categorie: 'demarchage' }; fetched = { uidValidity: '7', messages: [mail(11)] };
  await engine.syncBox(b._id); assert.strictEqual(mailer.length, 0); assert.strictEqual(Inbound.rows[0].status, 'ignore'); assert.strictEqual(Inbound.rows[0].draftBody, '');
});
test('engagements : le prix de départ publié passe, tout autre montant attend une personne', () => {
  for (const ok of ['Un site vitrine démarre à partir de 1 200 €.', 'Pour un site vitrine, c’est à partir de 200 000 FCFA.', 'Nous travaillons avec Next.js. Réservez ici : https://www.pirabellabs.com/rdv.', 'Quels sont votre métier et votre ville ?', 'Le devis est gratuit.', 'Un appel découverte gratuit de 30 minutes.', 'WhatsApp : +33 7 57 75 17 78.', 'Un site vitrine prend en général 3 à 5 semaines.', 'Le devis est établi sous 48 h après un échange.']) assert.ok(!engine.commits(ok), ok);
  for (const ko of ['à partir de 777 €', 'Comptez 1 200 €.', 'à partir de 1 200 € avec 20 % de remise', 'Votre site sera gratuit.', 'à partir de 1 200 € ou 900 €', 'Appelez le +229 01 23 45 67 89.', 'Le site et le devis : hébergement gratuit',
    'Votre site sera livré en 3 semaines.', 'C’est d’accord pour nous.', 'Rendez-vous mardi à 10 h.', 'Nous acceptons votre proposition.', 'Il faut 2 à 9 semaines.', 'We will deliver in two weeks.', 'Le site vous coûtera 150 000 F.', 'Environ 200k.', 'Soit 1200 EUR.', 'Un e-commerce complet à partir de 35 000 FCFA.',
    'Nous démarrons lundi.', 'La maintenance est offerte.', 'We accept your offer.', 'It is free of charge.', 'Écrivez sur t.me/pirate.', 'Voir bit.ly/x', 'Allez sur evil.ai', 'ftp://x', 'pirabellabs.com.evil.ai',
    'Comptez deux cent mille FCFA.', 'Un million FCFA.', 'Ce sera mille deux cents €.', 'Le site sera prêt en janvier.', 'Le premier mars.', 'À quinze heures.', 'Sous huit jours.', 'Vous êtes retenu pour cette mission.']) assert.ok(engine.commits(ko), ko);
  const t0 = Date.now(); for (const s of ['à partir de 1', 'devis découverte ', '1 ', '+33 7 ']) engine.commits(s.repeat(8000 / s.length)); assert.ok(Date.now() - t0 < 1000);
});
test('réponse non partie faute de temps : envoyée à la relève suivante, jamais après 24 h ni après passage en mode auto', async () => {
  const b = await box('auto', { hourlyCap: 0 }); fetched = { uidValidity: '7', messages: [mail(11)] };
  await engine.syncBox(b._id); assert.strictEqual(mailer.length, 0); assert.strictEqual(Inbound.rows[0].status, 'brouillon');
  b.hourlyCap = 15; fetched = { uidValidity: '7', messages: [] };
  Inbound.rows[0].receivedAt = new Date(Date.now() - 2 * 86400000); await engine.syncBox(b._id); assert.strictEqual(mailer.length, 0);
  Inbound.rows[0].receivedAt = new Date(); await engine.syncBox(b._id); assert.strictEqual(mailer.length, 1);
  const c = await box('brouillon'); fetched = { uidValidity: '7', messages: [mail(11)] }; await engine.syncBox(c._id);
  c.mode = 'auto'; fetched = { uidValidity: '7', messages: [] }; await engine.syncBox(c._id); assert.strictEqual(mailer.length, 0);
});
test('réponse à notre prospection : l’agent voit ce que nous avions écrit', async () => {
  outreach = 'Entreprise que NOUS avons contactée la première : Salon Léa\n'; prompts.length = 0;
  const b = await box('auto'); fetched = { uidValidity: '7', messages: [mail(11)] }; await engine.syncBox(b._id); outreach = '';
  assert.match(JSON.stringify(prompts[0]), /Salon Léa/); assert.match(JSON.stringify(prompts[0]), /COMMENT RÉPONDRE SELON LE TYPE/);
});
test('réponse en attente : annulée si la personne a réécrit ou si l’équipe a déjà répondu', async () => {
  const late = async (change) => {
    const b = await box('auto', { hourlyCap: 0 }); fetched = { uidValidity: '7', messages: [mail(11)] }; await engine.syncBox(b._id);
    b.hourlyCap = 15; Inbound.rows[0].createdAt = new Date(Date.now() - 600000); fetched = { uidValidity: '7', messages: [] }; await change(b); await engine.syncBox(b._id);
    webmail = false; return mailer.map((m) => m.o.headers['In-Reply-To']);
  };
  assert.deepStrictEqual(await late(async () => {}), ['<11@x>']);
  assert.deepStrictEqual(await late(async () => { webmail = true; }), []);
  assert.deepStrictEqual(await late(async () => { await Sent.create({ to: 'client@exemple.test' }); }), []);
  assert.deepStrictEqual(await late(async () => { answer = { ...good, categorie: 'sensible' }; fetched = { uidValidity: '7', messages: [mail(12, { text: 'Je suis très déçu.' })] }; }), []);
});
test('un expéditeur qui inonde la boîte ne bloque pas les autres', async () => {
  const b = await box('auto', { hourlyCap: 15 });
  for (let i = 0; i < 22; i++) await Inbound.create({ boxId: b._id, uid: 100 + i, mailbox: 'm' + i, fromEmail: 'spam@exemple.test', status: 'brouillon', autoEligible: true, draftBody: 'Merci.', receivedAt: new Date(Date.now() - 3600000), verified: true });
  await Inbound.create({ boxId: b._id, uid: 200, mailbox: 'z', fromEmail: 'client@exemple.test', status: 'brouillon', autoEligible: true, draftBody: 'Merci.', receivedAt: new Date(), verified: true });
  fetched = { uidValidity: '7', messages: [] }; await engine.syncBox(b._id); await engine.syncBox(b._id);
  assert.strictEqual(mailer.filter((m) => m.to === 'client@exemple.test').length, 1); assert.ok(mailer.length <= 3, String(mailer.length));
});
