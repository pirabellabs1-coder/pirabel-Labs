// ============================================================================
// MESSAGERIE — routes
//   Admin : /api/admin/mail/*       Cron : GET /api/cron/inbox (Bearer CRON_SECRET)
// ============================================================================
const crypto = require('crypto');
const InboundEmail = require('../models/InboundEmail');
const Mailbox = require('../models/Mailbox');
const engine = require('./engine');
const imap = require('./imap');
const vault = require('./vault');
const { access, remember } = require('./tools');

const RX_ID = /^[a-f0-9]{24}$/i;
const MODES = ['lecture', 'brouillon', 'auto'];
const TODO = ['nouveau', 'brouillon', 'erreur'];
const HTTP_BUDGET = 20000;      // API Gateway coupe à 30 s

function safeEqual(a, b) {
  const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = function registerInbox(app, { auth, adminOnly, rateLimit }) {
  const A = [auth, adminOnly];
  const limit = (key, max, min = 5) => rateLimit({ windowMs: min * 60 * 1000, max, keyPrefix: 'mail-' + key, message: 'Trop de demandes : patientez un instant.' });
  const live = limit('live', 60); const ai = limit('ai', 30); const connect = limit('connect', 10, 15); const cron = limit('cron', 12, 1);

  // Enveloppe commune : erreurs attendues en clair, le reste en 500 sans détail.
  const route = (label, fn) => async (req, res) => {
    try { await fn(req, res); } catch (e) {
      if (e.status) return res.status(e.status).json({ error: e.message });
      console.error('[mail.' + label + ']', e.message); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  const stop = (status, message) => { const e = new Error(message); e.status = status; throw e; };

  async function boxOf(req, id, withPass) {
    if (!RX_ID.test(String(id || ''))) stop(400, 'Boîte invalide.');
    const q = Mailbox.findOne({ _id: id, ...access(req.user) });
    const box = await (withPass ? q.select('+passEnc') : q);
    return box || stop(404, 'Boîte introuvable.');
  }
  async function mailOf(req, withPass) {
    if (!RX_ID.test(String(req.params.id || ''))) stop(400, 'Identifiant invalide.');
    const doc = await InboundEmail.findById(req.params.id);
    if (!doc || !doc.boxId) stop(404, 'E-mail introuvable.');
    return { doc, box: await boxOf(req, String(doc.boxId), withPass) };
  }
  // Écrit seulement si aucune réponse n'est partie entre-temps ; une main humaine retire l'envoi automatique.
  async function keep(doc, set) {
    const r = await InboundEmail.updateOne({ _id: doc._id, status: { $nin: ['repondu', 'envoi'] } }, { $set: { ...set, autoEligible: false } });
    if (!r.matchedCount) stop(409, 'Une réponse est déjà partie.');
  }
  const brief = (d) => ({ id: d._id, boxId: d.boxId, from: d.fromEmail, fromName: d.fromName, subject: d.subject, snippet: d.snippet, summary: d.summary, date: d.receivedAt,
    status: d.status, category: d.category, heat: d.qualification, flagged: d.flagged, auto: d.replyMode === 'auto', read: d.readByAdmin, files: (d.attachments || []).length });
  const boxView = (b, n) => ({ id: b._id, address: b.address, host: b.host, mode: b.mode, shared: b.shared, hourlyCap: b.hourlyCap, lastSyncAt: b.lastSyncAt, lastError: b.lastError, todo: n || 0 });

  // ---------------------------------------------------------------- boîtes
  app.get('/api/admin/mail', ...A, route('boites', async (req, res) => {
    const boxes = await Mailbox.find(access(req.user)).sort({ shared: -1, address: 1 }).lean();
    const counts = await InboundEmail.aggregate([{ $match: { boxId: { $in: boxes.map((b) => b._id) }, status: { $in: TODO } } }, { $group: { _id: '$boxId', n: { $sum: 1 } } }]);
    const n = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
    res.set('Cache-Control', 'no-store').json({ boxes: boxes.map((b) => boxView(b, n[String(b._id)])) });
  }));

  // Brancher une boîte : la connexion est vérifiée avant tout enregistrement.
  app.post('/api/admin/mail/boxes', ...A, connect, route('brancher', async (req, res) => {
    const address = imap.parseAddress(req.body.address);
    const host = imap.clean(req.body.host).toLowerCase();
    const user = imap.clean(req.body.user) || address;
    const pass = String(req.body.password || '');
    if (!address) stop(400, 'Adresse e-mail invalide.');
    if (!pass || pass.length > 200) stop(400, 'Mot de passe requis.');
    const old = await Mailbox.findOne({ address });
    const mine = !old || String(old.ownerId) === String(req.user._id);
    if (!mine && (!old.shared || old.host !== host || old.user !== user)) stop(409, 'Cette boîte a été branchée par une autre personne.');
    try { await imap.test({ host, user, pass }); } catch (e) { stop(422, imap.explain(e)); }
    const box = old || new Mailbox({ address, ownerId: req.user._id });
    if (old && (old.host !== host || old.user !== user)) { box.uidValidity = ''; box.lastUid = 0; }
    Object.assign(box, { host, user, passEnc: vault.seal(pass, address), lastError: '', lockUntil: null });
    if (MODES.includes(req.body.mode)) box.mode = req.body.mode;
    if (mine && typeof req.body.shared === 'boolean') box.shared = req.body.shared;
    await box.save();
    const r = await engine.syncBox(box._id, { budgetMs: 18000 });
    res.json({ success: true, box: boxView(box), received: r.received });
  }));

  app.patch('/api/admin/mail/boxes/:id', ...A, route('reglages', async (req, res) => {
    const box = await boxOf(req, req.params.id);
    if (MODES.includes(req.body.mode)) box.mode = req.body.mode;
    if (typeof req.body.shared === 'boolean') {
      if (String(box.ownerId) !== String(req.user._id)) stop(403, 'Seule la personne qui a branché cette boîte peut changer sa visibilité.');
      box.shared = req.body.shared;
    }
    const cap = parseInt(req.body.hourlyCap, 10);
    if (cap >= 1 && cap <= 100) box.hourlyCap = cap;
    await box.save();
    res.json({ success: true, box: boxView(box) });
  }));

  // Débrancher : la boîte reste intacte chez l'hébergeur, seules nos copies sont effacées.
  app.delete('/api/admin/mail/boxes/:id', ...A, route('debrancher', async (req, res) => {
    const box = await boxOf(req, req.params.id);
    await InboundEmail.deleteMany({ boxId: box._id });
    await box.deleteOne();
    res.json({ success: true });
  }));

  // ---------------------------------------------------------------- messages
  app.get('/api/admin/mail/messages', ...A, route('liste', async (req, res) => {
    const boxes = req.query.box ? [await boxOf(req, req.query.box)] : await Mailbox.find(access(req.user)).select('_id').lean();
    const f = { boxId: { $in: boxes.map((b) => b._id) } };
    if (req.query.filter === 'todo') f.status = { $in: TODO };
    else if (req.query.filter === 'done') f.status = 'repondu';
    else if (req.query.filter === 'auto') f.replyMode = 'auto';
    else f.status = { $ne: 'ignore' };
    if (req.query.filter === 'ignored') f.status = 'ignore';
    const before = req.query.before && new Date(String(req.query.before));
    if (before && !isNaN(before)) f.receivedAt = { $lt: before };
    const list = await InboundEmail.find(f).sort({ receivedAt: -1 }).limit(51).lean();
    res.set('Cache-Control', 'no-store').json({ messages: list.slice(0, 50).map(brief), more: list.length > 50 });
  }));

  // Recherche en direct dans toute la boîte, y compris les anciens messages et « Envoyés ».
  app.get('/api/admin/mail/search', ...A, live, route('recherche', async (req, res) => {
    const q = imap.clean(req.query.q).slice(0, 120);
    if (q.length < 2) stop(400, 'Deux caractères minimum.');
    const folder = ['reception', 'envoyes', 'archives', 'indesirables'].includes(req.query.folder) ? req.query.folder : 'reception';
    const boxes = req.query.box ? [await boxOf(req, req.query.box, true)] : await Mailbox.find(access(req.user)).select('+passEnc').limit(5);
    const errors = []; const results = [];
    await Promise.all(boxes.map(async (b) => {
      try {
        const r = await imap.withMailbox(b, (c) => imap.search(c, { text: q, folder, limit: 30 }));
        r.results.forEach((m) => results.push({ ...m, boxId: b._id, folder }));
      } catch (e) { errors.push(b.address + ' : ' + imap.explain(e)); }
    }));
    results.sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json({ results: results.slice(0, 50), errors });
  }));
  // Ouvrir un résultat de recherche. Un message reçu est enregistré pour pouvoir y répondre.
  app.get('/api/admin/mail/live', ...A, live, route('ouvrir', async (req, res) => {
    const box = await boxOf(req, req.query.box, true);
    const uid = parseInt(req.query.uid, 10);
    if (!(uid > 0)) stop(400, 'Message invalide.');
    try {
      if (req.query.folder === 'reception') {
        const doc = await remember(box, uid);
        return doc ? res.json({ id: doc._id }) : stop(404, 'Message illisible ou supprimé.');
      }
      const m = await imap.withMailbox(box, (c) => imap.read(c, { folder: String(req.query.folder), uid }));
      if (!m || !m.mail) stop(404, 'Message illisible ou supprimé.');
      res.json({ message: { from: m.mail.fromEmail, fromName: m.mail.fromName, to: m.mail.toEmail, subject: m.mail.subject, text: m.mail.text, date: m.mail.receivedAt, attachments: m.mail.attachments } });
    } catch (e) { if (e.status) throw e; stop(502, imap.explain(e)); }
  }));

  app.get('/api/admin/mail/messages/:id', ...A, route('lire', async (req, res) => {
    const { doc, box } = await mailOf(req);
    if (!doc.readByAdmin) await InboundEmail.updateOne({ _id: doc._id }, { $set: { readByAdmin: true } });
    const others = await InboundEmail.find({ boxId: box._id, fromEmail: doc.fromEmail, _id: { $ne: doc._id } }).sort({ receivedAt: -1 }).limit(5).select('subject receivedAt status').lean();
    res.set('Cache-Control', 'no-store').json({ message: { ...brief(doc), to: box.address, text: doc.text, attachments: doc.attachments, draftSubject: doc.draftSubject, draftBody: doc.draftBody,
      repliedAt: doc.repliedAt, repliedBy: doc.repliedBy, leadId: doc.leadId, error: doc.error, automated: doc.automated,
      history: others.map((o) => ({ id: o._id, subject: o.subject, date: o.receivedAt, status: o.status })) } });
  }));

  // Rédiger ou reformuler avec l'IA, avec une consigne facultative.
  app.post('/api/admin/mail/messages/:id/draft', ...A, ai, route('rediger', async (req, res) => {
    const { doc, box } = await mailOf(req);
    if (['repondu', 'envoi'].includes(doc.status)) stop(409, 'Une réponse est déjà partie.');
    doc.draftBody = '';
    const ok = await engine.triage(doc, box, { timeoutMs: HTTP_BUDGET, consigne: String(req.body.consigne || '') });
    if (!ok) stop(503, 'L’IA ne répond pas. Réessayez dans un instant.');
    if (!doc.draftBody) stop(422, 'L’IA juge qu’aucune réponse n’est utile. Précisez une consigne ou écrivez-la.');
    await keep(doc, { status: 'brouillon', draftSubject: doc.draftSubject, draftBody: doc.draftBody, replySource: 'ia', summary: doc.summary, category: doc.category, qualification: doc.qualification, flagged: doc.flagged, error: '' });
    res.json({ subject: doc.draftSubject, body: doc.draftBody, summary: doc.summary });
  }));
  app.put('/api/admin/mail/messages/:id/draft', ...A, route('brouillon', async (req, res) => {
    const { doc } = await mailOf(req);
    if (['repondu', 'envoi'].includes(doc.status)) stop(409, 'Une réponse est déjà partie.');
    const draftBody = String(req.body.body || '').slice(0, 8000);
    await keep(doc, { draftSubject: String(req.body.subject || '').slice(0, 400), draftBody, replySource: 'manuel', ...(draftBody ? { status: 'brouillon' } : {}) });
    res.json({ success: true });
  }));
  app.post('/api/admin/mail/messages/:id/send', ...A, live, route('envoyer', async (req, res) => {
    const { doc, box } = await mailOf(req, true);
    const r = await engine.sendReply(doc._id, box, { mode: 'manuel', subject: req.body.subject, body: String(req.body.body || ''), by: req.user.name || req.user.email });
    if (!r.ok) stop(502, r.error);
    res.json({ success: true, to: r.to });
  }));
  // Classer sans répondre (ou remettre à traiter).
  app.post('/api/admin/mail/messages/:id/file', ...A, route('classer', async (req, res) => {
    const { doc } = await mailOf(req);
    if (['repondu', 'envoi'].includes(doc.status)) stop(409, 'Une réponse est déjà partie.');
    await keep(doc, { status: req.body.undo ? (doc.draftBody ? 'brouillon' : 'nouveau') : 'archive' });
    res.json({ success: true });
  }));

  // ---------------------------------------------------------------- relève
  app.post('/api/admin/mail/sync', ...A, live, route('relever', async (req, res) => {
    const box = await boxOf(req, req.body.box);
    const r = await engine.syncBox(box._id, { budgetMs: HTTP_BUDGET, limit: 4 });
    if (!r.ok) stop(502, r.error);
    res.json(r);
  }));
  app.get('/api/cron/inbox', cron, route('cron', async (req, res) => {
    const secret = String(process.env.CRON_SECRET || '').trim();
    const given = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (!secret || !safeEqual(given, secret)) stop(401, 'Non autorisé.');
    res.json(await engine.syncAll({ budgetMs: 100000, limit: 12 }));
  }));
};
