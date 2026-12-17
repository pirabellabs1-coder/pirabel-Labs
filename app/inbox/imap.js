// ============================================================================
// Accès IMAP : connexion, dossiers, recherche, lecture, copie dans « Envoyés ».
// Aucune logique métier ni IA ici.
// ============================================================================
const dns = require('dns').promises;
const net = require('net');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const MailComposer = require('nodemailer/lib/mail-composer');
const vault = require('./vault');
const { isPrivateIp } = require('../prospection/core');

const clean = (v) => String(v == null ? '' : v).trim();
// Adresse seule, caractères courants uniquement : le reste (guillemets, apostrophes, accents graves…)
// est permis par la norme mais n'arrive que dans des attaques. Longueur bornée avant l'analyse.
const ADDR_RX = /^[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
function parseAddress(v) {
  const s = clean(v).toLowerCase();
  if (!s || s.length > 254) return '';
  return ADDR_RX.test(s) ? s : '';
}
// Texte d'un HTML sans expression régulière à retour arrière : parcours unique, taille bornée.
function htmlToText(html) {
  const h = String(html || '').slice(0, 200000); const low = h.toLowerCase();
  let out = ''; let i = 0;
  while (i < h.length) {
    const lt = h.indexOf('<', i);
    if (lt < 0) { out += h.slice(i); break; }
    out += h.slice(i, lt) + ' ';
    const block = low.startsWith('<style', lt) ? '</style' : low.startsWith('<script', lt) ? '</script' : '';
    const from = block ? low.indexOf(block, lt) : lt;
    const gt = from < 0 ? -1 : h.indexOf('>', from);
    if (gt < 0) break;
    i = gt + 1;
  }
  return out.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
// L'expéditeur est-il authentifié par NOTRE serveur (DMARC, ou DKIM du même domaine) ? On ne lit que
// l'en-tête posé au-dessus du premier « Received » : plus bas, il a pu être écrit par l'expéditeur.
function isVerified(lines, fromEmail) {
  for (const l of lines || []) {
    if (l.key === 'received') return false;
    if (l.key !== 'authentication-results') continue;
    const v = String(l.line).slice(0, 4000).toLowerCase(); const dom = fromEmail.split('@')[1] || '';
    // Résultats séparés par « ; » : une valeur choisie par l'expéditeur ne peut pas imiter un début de résultat.
    if (/(?:^|;)\s*dmarc=(?!pass\b)\w/.test(v)) return false;
    if (/(?:^|;)\s*dmarc=pass\b/.test(v)) return true;
    const d = /(?:^|;)\s*dkim=pass\b[^;]{0,400}?header\.[di]=@?([a-z0-9.-]{1,253})/.exec(v);
    return !!d && (dom === d[1] || dom.endsWith('.' + d[1]));
  }
  return false;
}
// Expéditeur automatique : on ne lui répond jamais (évite les boucles).
const NOREPLY_RX = /(^|[._-])(no.?reply|donotreply|do-not-reply|mailer-daemon|postmaster|bounces?|notifications?|newsletter|mailer|robot|automated?)([._@+-]|$)/i;

// Message clair pour l'utilisateur, sans détail technique inutile.
function explain(e) {
  const m = String((e && (e.responseText || e.message)) || '');
  if ((e && e.authenticationFailed) || /auth|login|credential|password/i.test(m)) return 'Adresse ou mot de passe refusé par le serveur.';
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return 'Serveur introuvable : vérifiez son nom.';
  if (/ETIMEDOUT|timeout|ECONNREFUSED|ECONNRESET|EHOSTUNREACH/i.test(m)) return 'Le serveur ne répond pas.';
  if (/certificate|self.signed|altname/i.test(m)) return 'Certificat du serveur invalide.';
  return (e && e.userMessage) || 'Connexion à la boîte impossible.';
}
function userError(msg) { const e = new Error(msg); e.userMessage = msg; return e; }

// Le nom du serveur est saisi dans l'admin : jamais d'adresse interne (SSRF), port IMAPS uniquement.
// On se connecte à l'adresse vérifiée, pas au nom (pas de seconde résolution DNS détournable).
async function resolveHost(host) {
  const h = clean(host).toLowerCase();
  if (!/^(?=.{4,200}$)([a-z0-9-]+\.)+[a-z]{2,}$/.test(h)) throw userError('Nom de serveur invalide.');
  const list = await dns.lookup(h, { all: true, family: 4 });
  const ok = list.find((a) => net.isIP(a.address) && !isPrivateIp(a.address));
  if (!ok || list.some((a) => isPrivateIp(a.address))) throw userError('Serveur non autorisé.');
  return { ip: ok.address, name: h };
}

async function connect({ host, user, pass }) {
  const { ip, name } = await resolveHost(host);
  const client = new ImapFlow({
    host: ip, port: 993, secure: true, servername: name, tls: { servername: name },
    auth: { user, pass }, logger: false, socketTimeout: 20000, greetingTimeout: 8000, connectionTimeout: 8000,
  });
  client.on('error', () => {});   // coupure réseau : l'opération en cours échoue déjà proprement
  await client.connect();
  return client;
}
async function bye(client) { try { await client.logout(); } catch (e) { try { client.close(); } catch (_) { /* déjà fermé */ } } }

// Exécute fn(client) sur une boîte enregistrée (mot de passe déchiffré le temps de la connexion).
async function withMailbox(box, fn) {
  const client = await connect({ host: box.host, user: box.user, pass: vault.open(box.passEnc, box.address) });
  try { return await fn(client); } finally { await bye(client); }
}
async function test(params) { const c = await connect(params); await bye(c); return true; }

// Dossiers utiles : { INBOX, sent, … } à partir des attributs standard, sinon du nom.
async function folders(client) {
  const list = await client.list();
  const by = (use, rx) => (list.find((f) => f.specialUse === use) || list.find((f) => rx.test(f.name)) || {}).path || '';
  return {
    reception: 'INBOX',
    envoyes: by('\\Sent', /^(sent|envoy|éléments envoyés)/i),
    archives: by('\\Archive', /^archiv/i),
    indesirables: by('\\Junk', /^(junk|spam|ind[ée]sirable)/i),
  };
}
async function inFolder(client, path, fn) {
  const lock = await client.getMailboxLock(path);
  try { return await fn(); } finally { lock.release(); }
}

async function normalize(source, internalDate) {
  const p = await simpleParser(source, { skipImageLinks: true, skipHtmlToText: true, skipTextToHtml: true, maxHtmlLengthToParse: 200000 });
  const from = (p.from && p.from.value && p.from.value[0]) || {};
  const fromEmail = parseAddress(from.address || '');
  const h = p.headers || new Map();
  const auto = String(h.get('auto-submitted') || '');
  let text = clean(p.text || '');
  if (!text && p.html) text = htmlToText(p.html);
  const to = [].concat(p.to || []).flatMap((t) => t.value || [])[0] || {};
  return {
    messageId: clean(p.messageId).slice(0, 998),
    inReplyTo: clean(p.inReplyTo).slice(0, 998),
    references: (Array.isArray(p.references) ? p.references.join(' ') : clean(p.references)).slice(0, 4000),
    fromEmail, fromName: clean(from.name).slice(0, 200), toEmail: parseAddress(to.address), verified: isVerified(p.headerLines, fromEmail),
    subject: clean(p.subject).slice(0, 400),
    text: text.slice(0, 12000), snippet: text.replace(/\s+/g, ' ').slice(0, 300),
    attachments: (p.attachments || []).filter((a) => !a.related).slice(0, 20).map((a) => ({ name: clean(a.filename).slice(0, 160) || 'pièce jointe', size: a.size || 0 })),
    receivedAt: p.date || internalDate || new Date(),
    automated: (!!auto && auto.toLowerCase() !== 'no') || /bulk|list|junk/i.test(String(h.get('precedence') || ''))
      || !!h.get('list-unsubscribe') || !!h.get('x-autoreply') || NOREPLY_RX.test(fromEmail),
  };
}

// Messages complets d'une liste d'UID du dossier ouvert. Un message illisible vaut null.
async function fetchFull(client, uids) {
  const out = [];
  for (const uid of uids) {
    let msg = null;
    try { msg = await client.fetchOne(String(uid), { uid: true, source: { maxLength: 1024 * 1024 }, internalDate: true, flags: true }, { uid: true }); } catch (e) { if (!client.usable) throw e; }
    // Connexion perdue : ce n'est pas le message qui est illisible, on reprendra tout à la prochaine relève.
    if (!msg && !client.usable) throw new Error('Connexion interrompue.');
    let mail = null;
    if (msg && msg.source) { try { mail = await normalize(msg.source, msg.internalDate); } catch (e) { mail = null; } }
    out.push({ uid, mail, internalDate: msg && msg.internalDate, seen: !!(msg && msg.flags && msg.flags.has('\\Seen')), answered: !!(msg && msg.flags && msg.flags.has('\\Answered')) });
  }
  return out;
}

// Nouveaux messages depuis le curseur ; au premier passage, les derniers messages servent d'historique.
async function fetchNew(client, { uidValidity, lastUid, crashUid }, { limit, history, onStart }) {
  return inFolder(client, 'INBOX', async () => {
    const mb = client.mailbox;
    const validity = String(mb.uidValidity);
    const first = !uidValidity || uidValidity !== validity;
    const from = first ? 1 : (lastUid || 0) + 1;
    let uids = (await client.search({ uid: from + ':*' }, { uid: true })) || [];
    uids = uids.filter((u) => u >= from).sort((a, b) => a - b);          // « N:* » renvoie toujours le dernier message
    uids = first ? uids.slice(-history) : uids.slice(0, limit);
    // Le message resté « en cours » a interrompu la relève précédente : on le saute, sans l'analyser.
    const messages = [];
    for (const uid of uids) {
      if (uid === crashUid) { messages.push({ uid, mail: null }); continue; }
      if (onStart) await onStart(uid);
      messages.push((await fetchFull(client, [uid]))[0]);
    }
    if (onStart) await onStart(0);          // lecture finie : le repère ne couvre que l'analyse, pas le tri par l'IA
    return { first, uidValidity: validity, top: Math.max(0, (mb.uidNext || 1) - 1), messages };
  });
}

// Recherche dans toute la boîte. Renvoie les en-têtes des messages les plus récents.
async function search(client, { text, from, since, unseen, folder, limit = 20 }) {
  const f = await folders(client);
  const path = f[folder] || 'INBOX';
  return inFolder(client, path, async () => {
    const q = {};
    if (from) q.from = clean(from).slice(0, 120);
    if (unseen) q.seen = false;
    if (since && !isNaN(new Date(since))) q.since = new Date(since);
    if (text) { const t = clean(text).slice(0, 120); q.or = [{ subject: t }, { from: t }, { body: t }]; }
    if (!Object.keys(q).length) q.all = true;
    const uids = ((await client.search(q, { uid: true })) || []).sort((a, b) => b - a).slice(0, Math.min(limit, 50));
    if (!uids.length) return { folder: folder || 'reception', results: [] };
    const results = [];
    for await (const m of client.fetch(uids, { uid: true, envelope: true, flags: true }, { uid: true })) {
      const e = m.envelope || {}; const s = (e.from && e.from[0]) || {}; const r = (e.to && e.to[0]) || {};
      results.push({ uid: m.uid, from: s.address || '', fromName: s.name || '', to: r.address || '', subject: e.subject || '(sans objet)', date: e.date || null, seen: !!(m.flags && m.flags.has('\\Seen')) });
    }
    return { folder: folder || 'reception', results: results.sort((a, b) => b.uid - a.uid) };
  });
}
async function read(client, { folder, uid }) {
  const f = await folders(client);
  return inFolder(client, f[folder] || 'INBOX', async () => (await fetchFull(client, [uid]))[0]);
}

// Le message a-t-il déjà reçu une réponse depuis le webmail ?
async function isAnswered(client, { uid, mailbox }) {
  return inFolder(client, 'INBOX', async () => {
    if (!String(mailbox || '').endsWith(String(client.mailbox.uidValidity))) return true;      // boîte recréée : on s'abstient
    const m = await client.fetchOne(String(uid), { flags: true }, { uid: true });
    return !m || !!(m.flags && m.flags.has('\\Answered'));
  });
}

// Copie d'une réponse dans « Envoyés » et marquage du message d'origine, pour que le webmail reste à jour.
async function fileReply(client, { from, to, subject, text, html, messageId, inReplyTo, references, uid, uidValidity }) {
  const f = await folders(client);
  if (f.envoyes) {
    const raw = await new MailComposer({ from, to, subject, text, html, messageId, inReplyTo, references }).compile().build();
    await client.append(f.envoyes, raw, ['\\Seen']);
  }
  if (uid) await inFolder(client, 'INBOX', async () => {
    if (uidValidity && String(client.mailbox.uidValidity) !== String(uidValidity)) return;
    await client.messageFlagsAdd(String(uid), ['\\Seen', '\\Answered'], { uid: true });
  });
}

module.exports = { withMailbox, test, explain, userError, fetchNew, search, read, isAnswered, fileReply, normalize, parseAddress, htmlToText, isVerified, resolveHost, NOREPLY_RX, clean };
