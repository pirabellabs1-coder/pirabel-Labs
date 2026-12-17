// ============ BOÎTE MAIL : liste à gauche, message et réponse à droite ============
var ML = { boxes: null, box: '', filter: 'todo', q: '', list: [], more: false, open: null, dirty: false, seq: 0, searchT: null };
var ML_MODES = { lecture: 'Lecture seule', brouillon: 'Ayaba prépare, vous envoyez', auto: 'Ayaba répond seule' };
var ML_CATS = { prospect: 'Prospect', client: 'Client', facture: 'Facture', rendez_vous: 'Rendez-vous', support: 'Support', collaboration: 'Collaboration', candidature: 'Candidature', partenariat: 'Partenariat', demarchage: 'Démarchage', sensible: 'Sensible', spam: 'Indésirable' };
function mlEl(id) { return document.getElementById(id); }
function ic(name) { return '<span class="material-symbols-outlined" aria-hidden="true">' + name + '</span>'; }
function mlDate(d) {
  var x = new Date(d), n = new Date(); if (isNaN(x)) return '';
  if (x.toDateString() === n.toDateString()) return x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return x.toLocaleDateString('fr-FR', x.getFullYear() === n.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' });
}

async function loadMail() {
  var root = mlEl('mailRoot');
  try { ML.boxes = (await api('/api/admin/mail')).boxes; }
  catch (e) { root.innerHTML = '<div class="empty empty--error" role="alert">' + escape(e.message) + '</div>'; return; }
  if (!ML.boxes.length) {
    root.innerHTML = '<div class="empty empty--big">' + ic('mail') + '<h2>Branchez votre boîte mail</h2><p>Ayaba lira les messages reçus et préparera les réponses.</p><button type="button" class="btn" onclick="mlConnect()">Brancher une boîte</button></div>';
    return;
  }
  if (ML.box && !ML.boxes.some(function (b) { return b.id === ML.box; })) ML.box = '';
  if (!mlEl('mlList')) mlFrame();
  mlHead(); mlFetch(); mlSync(false);
}
function mlFrame() {
  var tab = function (k, l) { return '<button type="button" data-f="' + k + '" aria-pressed="' + (ML.filter === k) + '">' + l + '</button>'; };
  mlEl('mailRoot').innerHTML = '<div id="mlHead"></div><div class="mail" id="mlWrap"><section class="mail__side" aria-label="Messages">' +
    '<div class="mail__tools"><div class="search-wrap">' + ic('search') + '<label class="sr-only" for="mlQ">Chercher dans toute la boîte</label><input class="search-input" id="mlQ" type="search" placeholder="Chercher dans toute la boîte"></div>' +
    '<div class="segmented" id="mlFilters" role="group" aria-label="Filtrer">' + tab('todo', 'À traiter') + tab('all', 'Tous') + tab('done', 'Répondus') + '</div></div>' +
    '<div id="mlList" class="mail__list"></div></section><section class="mail__read" id="mlRead" aria-label="Message"><div class="empty">' + ic('drafts') + 'Choisissez un message</div></section></div>';
  mlEl('mlFilters').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    ML.filter = b.dataset.f; ML.q = ''; mlEl('mlQ').value = '';
    this.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    mlFetch();
  });
  mlEl('mlQ').addEventListener('input', function () { clearTimeout(ML.searchT); var v = this.value.trim(); ML.searchT = setTimeout(function () { ML.q = v; mlFetch(); }, 600); });
}
// Choix de la boîte et problème de connexion éventuel.
function mlHead() {
  var err = ML.boxes.filter(function (b) { return b.lastError; });
  mlEl('mlHead').innerHTML = err.map(function (b) {
    return '<div class="notice notice--danger" role="alert"><span><strong>' + escape(b.address) + '</strong> : ' + escape(b.lastError) + '</span><button type="button" class="btn btn--ghost btn--sm" onclick="mlConnect(\'' + b.id + '\')">Rebrancher</button></div>';
  }).join('') + (ML.boxes.length < 2 ? '' : '<div class="chips" role="group" aria-label="Boîtes">' + [{ id: '', address: 'Toutes' }].concat(ML.boxes).map(function (b) {
    return '<button type="button" class="chip" aria-pressed="' + (ML.box === b.id) + '" onclick="mlPick(\'' + b.id + '\')">' + escape(b.address) + countTag(b.todo) + '</button>';
  }).join('') + '</div>');
}
function mlPick(id) { ML.box = id; mlHead(); mlFetch(); mlSync(false); }

async function mlFetch(append) {
  var box = mlEl('mlList'), seq = ++ML.seq;
  if (!append) box.innerHTML = '<div class="empty">' + (ML.q ? 'Recherche…' : 'Chargement…') + '</div>';
  var p = new URLSearchParams(); if (ML.box) p.set('box', ML.box);
  try {
    var d;
    if (ML.q) {
      p.set('q', ML.q);
      d = await api('/api/admin/mail/search?' + p);
      if (seq !== ML.seq) return;
      ML.list = d.results.map(function (m) { return { live: m, from: m.from, fromName: m.fromName, subject: m.subject, date: m.date, read: m.seen, snippet: '' }; }); ML.more = false;
      if (d.errors.length) toast(d.errors[0], 'error');
    } else {
      p.set('filter', ML.filter);
      if (append && ML.list.length) p.set('before', ML.list[ML.list.length - 1].date);
      d = await api('/api/admin/mail/messages?' + p);
      if (seq !== ML.seq) return;
      ML.list = append ? ML.list.concat(d.messages) : d.messages; ML.more = d.more;
    }
    mlRenderList();
  } catch (e) { if (seq === ML.seq) box.innerHTML = '<div class="empty empty--error" role="alert">' + escape(e.message) + '</div>'; }
}
function mlRenderList() {
  var box = mlEl('mlList');
  if (!ML.list.length) { box.innerHTML = '<div class="empty">' + (ML.q ? 'Aucun résultat' : ML.filter === 'todo' ? ic('check_circle') + 'Rien à traiter' : 'Aucun message') + '</div>'; return; }
  box.innerHTML = ML.list.map(function (m, i) {
    var tag = m.status === 'brouillon' ? '<span class="tag tag--accent">Réponse prête</span>' : m.auto ? '<span class="tag tag--ok">Répondu par Ayaba</span>' : m.status === 'repondu' ? '<span class="tag tag--ok">Répondu</span>' : '';
    if (m.flagged && m.status !== 'repondu') tag += '<span class="tag tag--warn">' + (m.heat === 'chaud' ? 'Prospect chaud' : 'À lire') + '</span>';
    var on = ML.open && (ML.open.id === m.id && m.id);
    return '<button type="button" class="mrow' + (m.read ? '' : ' is-new') + '" data-i="' + i + '"' + (on ? ' aria-current="true"' : '') + '><span class="mrow__top"><span class="mrow__from">' + escape(m.fromName || m.from || 'Inconnu') + '</span><time>' + mlDate(m.date) + '</time></span>' +
      '<span class="mrow__subj">' + escape(m.subject || '(sans objet)') + '</span>' + (m.summary || m.snippet ? '<span class="mrow__text">' + escape(m.summary || m.snippet) + '</span>' : '') + (tag ? '<span class="mrow__tags">' + tag + '</span>' : '') + '</button>';
  }).join('') + (ML.more ? '<button type="button" class="btn btn--ghost btn--block" onclick="mlFetch(true)">Voir plus</button>' : '');
  box.onclick = function (e) { var b = e.target.closest('.mrow'); if (b) mlOpen(ML.list[b.dataset.i], b); };
}

async function mlOpen(m, row) {
  if (ML.dirty && !confirm('Abandonner la réponse en cours ?')) return;
  ML.dirty = false;
  var read = mlEl('mlRead');
  document.querySelectorAll('.mrow[aria-current]').forEach(function (x) { x.removeAttribute('aria-current'); });
  if (row) { row.setAttribute('aria-current', 'true'); row.classList.remove('is-new'); }
  mlEl('mlWrap').classList.add('is-reading');
  read.innerHTML = '<div class="empty">Ouverture…</div>';
  try {
    var id = m.id;
    if (!id) {
      var l = m.live, r = await api('/api/admin/mail/live?' + new URLSearchParams({ box: l.boxId, folder: l.folder, uid: l.uid }));
      if (r.message) { ML.open = r.message; mlRenderRead(true); return; }
      id = r.id;
    }
    ML.open = (await api('/api/admin/mail/messages/' + id)).message; m.read = true;
    mlRenderRead(false);
  } catch (e) { read.innerHTML = mlBack() + '<div class="empty empty--error" role="alert">' + escape(e.message) + '</div>'; }
}
function mlBack() { return '<button type="button" class="btn btn--ghost btn--sm mail__back" onclick="mlClose()">' + ic('arrow_back') + ' Messages</button>'; }
function mlClose() {
  if (ML.dirty && !confirm('Abandonner la réponse en cours ?')) return;
  ML.dirty = false; ML.open = null; mlEl('mlWrap').classList.remove('is-reading');
  mlEl('mlRead').innerHTML = '<div class="empty">' + ic('drafts') + 'Choisissez un message</div>';
}
function mlRenderRead(readonly) {
  var m = ML.open, done = m.status === 'repondu' || m.status === 'envoi';
  var info = [];
  if (m.category && ML_CATS[m.category]) info.push('<span class="tag">' + ML_CATS[m.category] + '</span>');
  if (m.heat === 'chaud') info.push('<span class="tag tag--warn">Prospect chaud</span>');
  if (m.leadId) info.push('<button type="button" class="tag tag--link" onclick="openDetail(\'' + m.leadId + '\')">Voir la fiche</button>');
  var html = mlBack() + '<header class="msg__head"><h2>' + escape(m.subject || '(sans objet)') + '</h2><div class="msg__meta"><strong>' + escape(m.fromName || m.from) + '</strong> <span>' + escape(m.from) + '</span><time>' + fmtDateTime(m.date) + '</time></div>' + (info.length ? '<div class="row">' + info.join('') + '</div>' : '') + '</header>' +
    (m.summary ? '<p class="msg__sum">' + ic('auto_awesome') + '<span>' + escape(m.summary) + '</span></p>' : '') +
    '<div class="msg__body">' + escape(m.text || 'Message vide').replace(/https?:\/\/[^\s<]+/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer nofollow">' + (u.length > 60 ? u.slice(0, 57) + '…' : u) + '</a>'; }) + '</div>' +
    ((m.attachments || []).length ? '<div class="row msg__files">' + m.attachments.map(function (a) { return '<span class="tag">' + ic('attach_file') + escape(a.name) + '</span>'; }).join('') + '<small class="muted">À ouvrir dans votre webmail</small></div>' : '');
  if (readonly) { /* message envoyé : lecture seule */ }
  else if (done) html += '<section class="reply reply--done"><h3>' + (m.status === 'envoi' ? 'Envoi en cours' : 'Répondu le ' + fmtDateTime(m.repliedAt || m.date) + (m.auto ? ' par Ayaba' : m.repliedBy ? ' par ' + escape(m.repliedBy) : '')) + '</h3>' + (m.draftBody ? '<div class="msg__body">' + escape(m.draftBody) + '</div>' : '') + '</section>';
  else if (m.automated && !m.draftBody) html += '<p class="muted msg__auto">Message automatique : aucune réponse prévue.</p>';
  else html += '<section class="reply">' + (m.error ? '<p class="t-danger" role="alert">' + escape(m.error) + '</p>' : '') +
    '<label class="sr-only" for="mlBody">Votre réponse</label><textarea id="mlBody" class="input" rows="9" placeholder="Votre réponse. Bonjour et signature sont ajoutés.">' + escape(m.draftBody || '') + '</textarea>' +
    '<div class="reply__ai"><label class="sr-only" for="mlAsk">Consigne pour Ayaba</label><input id="mlAsk" class="input" maxlength="600" placeholder="Consigne pour Ayaba : plus court, propose jeudi…"><button type="button" class="btn btn--ghost" id="mlDraft" onclick="mlWrite()">' + ic('auto_awesome') + ' ' + (m.draftBody ? 'Réécrire' : 'Rédiger') + '</button></div>' +
    '<div class="reply__foot"><button type="button" class="btn btn--ghost" onclick="mlFile()">Classer sans répondre</button><button type="button" class="btn" id="mlSend" onclick="mlSend()">' + ic('send') + ' Envoyer</button></div></section>';
  if ((m.history || []).length) html += '<details class="fold"><summary>Autres messages de cette personne</summary>' + m.history.map(function (h) { return '<button type="button" class="line" onclick="mlOpen({id:\'' + h.id + '\'})"><span class="line__main"><strong>' + escape(h.subject || '(sans objet)') + '</strong></span><time>' + mlDate(h.date) + '</time></button>'; }).join('') + '</details>';
  var read = mlEl('mlRead'); read.innerHTML = html; read.scrollTop = 0;
  var t = mlEl('mlBody'); if (t) t.addEventListener('input', function () { ML.dirty = true; });
  var a = mlEl('mlAsk'); if (a) a.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); mlWrite(); } });
}
async function mlBusy(btn, text, fn) {
  var old = btn.innerHTML; btn.disabled = true; btn.textContent = text;
  try { await fn(); } catch (e) { toast(e.message, 'error'); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
}
function mlWrite() {
  if (ML.dirty && mlEl('mlBody').value.trim() && !confirm('Remplacer votre texte par celui d’Ayaba ?')) return;
  var m = ML.open;
  mlBusy(mlEl('mlDraft'), 'Rédaction…', async function () {
    var d = await api('/api/admin/mail/messages/' + m.id + '/draft', { method: 'POST', body: { consigne: mlEl('mlAsk').value } });
    if (ML.open !== m) return;
    m.draftBody = d.body; m.draftSubject = d.subject; m.summary = d.summary; m.status = 'brouillon'; m.error = ''; ML.dirty = false;
    mlRenderRead(false); mlEl('mlBody').focus();
  });
}
function mlSend() {
  var m = ML.open, body = mlEl('mlBody').value.trim();
  if (!body) { toast('La réponse est vide', 'error'); return; }
  mlBusy(mlEl('mlSend'), 'Envoi…', async function () {
    await api('/api/admin/mail/messages/' + m.id + '/send', { method: 'POST', body: { subject: m.draftSubject || undefined, body: body } });
    ML.dirty = false; toast('Réponse envoyée à ' + m.from, 'success'); mlNext(m.id);
  });
}
async function mlFile() {
  var m = ML.open;
  try { await api('/api/admin/mail/messages/' + m.id + '/file', { method: 'POST', body: {} }); ML.dirty = false; toast('Classé', 'success'); mlNext(m.id); }
  catch (e) { toast(e.message, 'error'); }
}
// Après traitement, on enchaîne sur le message suivant de la liste.
function mlNext(id) {
  var i = ML.list.findIndex(function (x) { return x.id === id; });
  if (ML.filter === 'todo' && !ML.q && i >= 0) ML.list.splice(i, 1);
  setCount('emails', Math.max(0, (COUNTS.emails || 1) - 1));
  mlRenderList();
  var next = ML.filter === 'todo' && !ML.q && window.innerWidth > 900 && ML.list[Math.min(i, ML.list.length - 1)];
  if (next) mlOpen(next, document.querySelector('.mrow[data-i="' + ML.list.indexOf(next) + '"]')); else mlClose();
}

// Relève discrète à l'ouverture (si la dernière date de plus de deux minutes).
async function mlSync() {
  var due = ML.boxes.filter(function (b) { return (!ML.box || b.id === ML.box) && (!b.lastSyncAt || Date.now() - new Date(b.lastSyncAt) > 120000); });
  for (var i = 0; i < due.length; i++) {
    due[i].lastSyncAt = new Date();
    try { var r = await api('/api/admin/mail/sync', { method: 'POST', body: { box: due[i].id } }); due[i].lastError = ''; if (r.received && CURRENT_VIEW === 'inbox' && !ML.q) { mlFetch(); refreshCounts(); } }
    catch (e) { due[i].lastError = e.message; }
    if (CURRENT_VIEW === 'inbox' && mlEl('mlHead')) mlHead();
  }
}

// ---------------------------------------------------------------- brancher une boîte
function mlGuessHost(address) {
  var d = (address.split('@')[1] || '').toLowerCase();
  return { 'gmail.com': 'imap.gmail.com', 'outlook.com': 'outlook.office365.com', 'hotmail.com': 'outlook.office365.com', 'yahoo.fr': 'imap.mail.yahoo.com', 'yahoo.com': 'imap.mail.yahoo.com' }[d] || (d ? 'mail.' + d : '');
}
function mlConnect(id) {
  var b = (ML.boxes || []).find(function (x) { return x.id === id; }) || null;
  var m = document.createElement('div'); m.className = 'modal'; m.id = 'boxModal';
  m.innerHTML = '<form class="dialog" role="dialog" aria-modal="true" aria-labelledby="bxT" autocomplete="off"><div class="modal__head"><h2 class="modal__title" id="bxT">' + (b ? 'Rebrancher la boîte' : 'Brancher une boîte') + '</h2><button type="button" class="modal__close" data-close aria-label="Fermer">' + ic('close') + '</button></div><div class="modal__body">' +
    '<label class="field-label" for="bxA">Adresse</label><input class="input" id="bxA" type="email" required value="' + escape(b ? b.address : '') + '" placeholder="contact@pirabellabs.com"' + (b ? ' readonly' : '') + '>' +
    '<label class="field-label" for="bxP">Mot de passe de la boîte</label><input class="input" id="bxP" type="password" required autocomplete="new-password"><p class="hint">Chiffré, jamais affiché.</p>' +
    '<label class="field-label" for="bxH">Serveur</label><input class="input" id="bxH" required value="' + escape(b ? b.host : '') + '" placeholder="mail.pirabellabs.com" spellcheck="false">' +
    (b ? '' : '<fieldset class="choices"><legend class="field-label">Réponses</legend>' + ['brouillon', 'auto', 'lecture'].map(function (k, i) { return '<label><input type="radio" name="bxM" value="' + k + '"' + (i ? '' : ' checked') + '> ' + ML_MODES[k] + '</label>'; }).join('') + '</fieldset>' +
      '<label class="check"><input type="checkbox" id="bxS" checked> Visible par tous les administrateurs</label>') +
    '<p class="t-danger" id="bxErr" role="alert"></p><div class="modal__foot"><button type="button" class="btn btn--ghost" data-close>Annuler</button><button type="submit" class="btn" id="bxGo">Brancher</button></div></div></form>';
  document.body.appendChild(m);
  var a = mlEl('bxA'), h = mlEl('bxH');
  a.addEventListener('input', function () { if (!h.dataset.own) h.value = mlGuessHost(a.value); });
  h.addEventListener('input', function () { h.dataset.own = '1'; });
  m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-close]')) m.remove(); });
  m.addEventListener('keydown', function (e) { if (e.key === 'Escape') m.remove(); });
  (b ? mlEl('bxP') : a).focus();
  m.querySelector('form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var go = mlEl('bxGo'), err = mlEl('bxErr'), mode = m.querySelector('[name=bxM]:checked'); err.textContent = '';
    go.disabled = true; go.textContent = 'Connexion…';
    try {
      var body = { address: a.value.trim(), host: h.value.trim(), password: mlEl('bxP').value };
      if (mode) { body.mode = mode.value; body.shared = mlEl('bxS').checked; }
      var r = await api('/api/admin/mail/boxes', { method: 'POST', body: body });
      m.remove(); toast(r.box.address + ' est branchée', 'success');
      ML.filter = b ? ML.filter : 'all'; ML.boxes = null; if (mlEl('mlList')) mlEl('mailRoot').innerHTML = '';
      reloadView(); refreshCounts();
    } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'Brancher'; }
  });
}
// Paramètres → boîtes mail
async function renderBoxSettings() {
  var box = mlEl('boxSettings'); if (!box) return;
  try {
    ML.boxes = (await api('/api/admin/mail')).boxes;
    box.innerHTML = (ML.boxes.map(function (b) {
      return '<div class="setting-row"><div><div class="setting-row__label">' + escape(b.address) + (b.shared ? '' : ' <span class="tag">Privée</span>') + '</div>' + (b.lastError ? '<div class="t-danger">' + escape(b.lastError) + '</div>' : '') + '</div>' +
        '<div class="row"><select class="input input--auto" aria-label="Réponses de ' + escape(b.address) + '" onchange="mlMode(\'' + b.id + '\', this)">' + Object.keys(ML_MODES).map(function (k) { return '<option value="' + k + '"' + (b.mode === k ? ' selected' : '') + '>' + ML_MODES[k] + '</option>'; }).join('') + '</select>' +
        '<button type="button" class="btn btn--ghost btn--sm btn--danger" title="Débrancher ' + escape(b.address) + '" onclick="mlUnplug(\'' + b.id + '\')">' + ic('link_off') + '</button></div></div>';
    }).join('') || '<p class="muted">Aucune boîte branchée.</p>') + '<button type="button" class="btn btn--ghost btn--sm" onclick="mlConnect()">' + ic('add') + ' Brancher une boîte</button>';
  } catch (e) { box.innerHTML = '<p class="t-danger">' + escape(e.message) + '</p>'; }
}
async function mlMode(id, sel) {
  if (sel.value === 'auto' && !confirm('Ayaba enverra seule les réponses simples. Prix, factures, contrats et réclamations resteront à valider. Activer ?')) { renderBoxSettings(); return; }
  try { await api('/api/admin/mail/boxes/' + id, { method: 'PATCH', body: { mode: sel.value } }); toast('Réglage enregistré', 'success'); } catch (e) { toast(e.message, 'error'); renderBoxSettings(); }
}
async function mlUnplug(id) {
  var b = ML.boxes.find(function (x) { return x.id === id; });
  if (!b || !confirm('Débrancher ' + b.address + ' ? Les messages restent chez votre hébergeur.')) return;
  try { await api('/api/admin/mail/boxes/' + id, { method: 'DELETE' }); toast('Boîte débranchée', 'success'); renderBoxSettings(); refreshCounts(); } catch (e) { toast(e.message, 'error'); }
}
