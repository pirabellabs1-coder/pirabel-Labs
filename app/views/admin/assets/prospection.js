// ============================================================
// PROSPECTION IA — agent autonome (Google Maps → audit → e-mails)
// ============================================================
var PR = { data: null, page: 1, filters: { campaignId: '', status: '', q: '', test: false }, lastTest: null, searchT: null };
var PR_STATUS = {
  nouveau: ['Nouveau', 'badge--info'], qualifie: ['Qualifié', 'badge--accent'], sans_email: ['Sans e-mail', 'badge--neutral'],
  contacte: ['Contacté', 'badge--warning'], relance_1: ['Relance 1', 'badge--warning'], relance_2: ['Relance 2', 'badge--warning'],
  repondu: ['A répondu', 'badge--violet'], interesse: ['Intéressé', 'badge--success'], pas_interesse: ['Pas intéressé', 'badge--neutral'],
  desinscrit: ['Désinscrit', 'badge--danger'], erreur: ['Erreur', 'badge--danger'], converti: ['Converti', 'badge--success']
};
var PR_CAMP_STATUS = { brouillon: ['Brouillon', 'badge--neutral'], active: ['Active', 'badge--success'], en_pause: ['En pause', 'badge--warning'], terminee: ['Terminée', 'badge--info'] };
var PR_STEP = ['Premier e-mail', 'Relance 1', 'Relance 2'];
function prBadge(map, k) { var v = map[k] || [k || '—', 'badge--neutral']; return '<span class="badge ' + v[1] + '">' + escape(v[0]) + '</span>'; }
function prNum(n) { return Number(n || 0).toLocaleString('fr-FR'); }
function prEl(id) { return document.getElementById(id); }

// Fenêtre modale accessible : focus initial, Échap, retour du focus.
function prModal(id, title, bodyHtml, footHtml, wide) {
  var old = prEl(id); if (old) old.remove();
  var opener = document.activeElement;
  var m = document.createElement('div'); m.id = id; m.className = 'modal';
  m.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="' + id + 'T" style="background:var(--bg-2);border:1px solid var(--border);border-radius:16px;max-width:' + (wide ? '52rem' : '36rem') + ';width:100%;">' +
    '<div class="modal__head"><div class="modal__title" id="' + id + 'T">' + title + '</div><button type="button" class="modal__close" data-close aria-label="Fermer"><span class="material-symbols-outlined" aria-hidden="true">close</span></button></div>' +
    '<div class="modal__body">' + bodyHtml + (footHtml ? '<div class="modal__foot">' + footHtml + '</div>' : '') + '</div></div>';
  function close() { m.remove(); if (opener && opener.focus) try { opener.focus(); } catch (e) {} }
  m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-close]')) close(); });
  m.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  document.body.appendChild(m);
  var f = m.querySelector('[autofocus]') || m.querySelector('[data-close]');
  if (f) f.focus({ preventScroll: true });
  m.close = close;
  return m;
}

async function loadProspection() {
  var root = prEl('prRoot'); if (!root) return;
  try {
    var d = await api('/api/admin/prospection/overview');
    PR.data = d;
    prRender();
    prLoadProspects(1);
  } catch (e) {
    root.innerHTML = '<div class="empty empty--error" role="alert"><span class="material-symbols-outlined" aria-hidden="true">error</span>Impossible de charger la prospection : ' + escape(e.message) + '</div>';
  }
}

function prRunsTable(runs) {
  if (!runs || !runs.length) return '<div class="empty">Aucun cycle pour l’instant.</div>';
  return '<div class="table-wrap table-wrap--flat"><table class="table"><thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Trouvés</th><th scope="col">Analysés</th><th scope="col">Envoyés</th><th scope="col">Notes</th></tr></thead><tbody>' +
    runs.map(function (r) {
      return '<tr><td style="white-space:nowrap;">' + fmtDateTime(r.startedAt) + '</td><td>' + (r.trigger === 'cron' ? 'Automatique' : 'Manuel') + (r.testMode ? ' <span class="badge badge--warning badge--xs">test</span>' : '') + '</td>' +
        '<td>' + prNum(r.discovered) + '</td><td>' + prNum(r.enriched) + '</td><td>' + prNum(r.sent) + (r.failed ? ' <span class="t-danger" style="color:var(--danger);">(' + r.failed + ' échec' + (r.failed > 1 ? 's' : '') + ')</span>' : '') + '</td>' +
        '<td style="font-size:.78rem;color:var(--text-muted);min-width:12rem;">' + escape((r.notes || []).join(' · ') || '—') + ' <span class="sr-only">Durée</span>(' + Math.round((r.durationMs || 0) / 1000) + ' s)</td></tr>';
    }).join('') + '</tbody></table></div>';
}

// ---------------------------------------------------------------- réglages
async function prPutSettings(body, okMsg) {
  try { await api('/api/admin/prospection/settings', { method: 'PUT', body: body }); toast(okMsg, 'success'); await loadProspection(); }
  catch (e) { toast(e.message, 'error'); await loadProspection(); }
}
function prToggleEnabled(el) { prPutSettings({ enabled: el.checked }, el.checked ? 'Agent activé' : 'Agent désactivé'); }
function prSaveCap() { var v = parseInt(prEl('prCap').value, 10); if (!(v >= 1 && v <= 200)) return toast('Plafond entre 1 et 200.', 'error'); prPutSettings({ globalCap: v }, 'Plafond enregistré'); }
function prSaveTestEmail() { var v = prEl('prTestEmail').value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return toast('Adresse de test invalide.', 'error'); prPutSettings({ testEmail: v }, 'Adresse de test enregistrée'); }
function prBackToTest() { prPutSettings({ testMode: true }, 'Mode test réactivé : plus aucun e-mail ne part vers les prospects.'); }
function prGoLive() {
  var d = PR.data;
  var missing = d.checklist.filter(function (x) { return !x.ok && !x.optional; });
  var m = prModal('prLiveModal', 'Passer en envoi réel ?',
    '<p style="margin:0 0 .8rem;line-height:1.6;">En envoi réel, l’agent écrit <strong>directement aux entreprises trouvées</strong>, sans validation e-mail par e-mail, dans la limite du plafond quotidien (montée en charge à partir de 10 e-mails par jour).</p>' +
    '<ul style="margin:0 0 .8rem 1.1rem;line-height:1.6;font-size:.88rem;"><li>Expéditeur : ' + escape(d.from || 'non configuré') + '</li><li>Réponses reçues sur contact@pirabellabs.com</li><li>Lien de désinscription dans chaque message ; exclusion automatique des rebonds et plaintes</li></ul>' +
    (missing.length ? '<p role="alert" style="color:var(--danger);margin:0 0 .6rem;font-weight:600;">À configurer d’abord : ' + escape(missing.map(function (x) { return x.label; }).join(', ')) + '.</p>' : '') +
    '<label class="pr-switch" style="font-weight:500;"><input type="checkbox" id="prLiveOk"> <span>J’ai testé les messages et je confirme l’envoi réel aux prospects.</span></label>',
    '<button type="button" class="btn btn--ghost btn--sm" data-close>Rester en mode test</button><button type="button" class="btn btn--sm" id="prLiveGo" disabled><span class="material-symbols-outlined" aria-hidden="true">rocket_launch</span> Activer l’envoi réel</button>');
  prEl('prLiveOk').addEventListener('change', function () { prEl('prLiveGo').disabled = !this.checked || missing.length > 0; });
  prEl('prLiveGo').onclick = function () { m.close(); prPutSettings({ testMode: false, confirmLive: true }, 'Envoi réel activé.'); };
}

async function prRun() {
  var btn = prEl('prRunBtn'); if (btn) { btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">hourglass_top</span> Cycle en cours…'; }
  try {
    var r = await api('/api/admin/prospection/run', { method: 'POST' });
    var x = r.run || {};
    toast('Cycle terminé : ' + (x.discovered || 0) + ' trouvé(s), ' + (x.enriched || 0) + ' analysé(s), ' + (x.sent || 0) + ' envoyé(s).', 'success');
  } catch (e) {
    // Un cycle dure jusqu'à 4 minutes, la passerelle coupe la réponse avant : il continue sur le serveur.
    if (e.status === 503 || e.status === 504) { toast('Le cycle continue. Résultats dans 4 minutes.', 'success'); setTimeout(function () { if (CURRENT_VIEW === 'prospection') loadProspection(); }, 245000); }
    else toast(e.message, 'error');
  }
  await loadProspection();
}

// ---------------------------------------------------------------- campagnes
function prOpenCampaign(id) {
  var c = id ? (PR.data.campaigns || []).find(function (x) { return x._id === id; }) : null;
  var v = function (k, d) { return escape(c ? (Array.isArray(c[k]) ? c[k].join(', ') : (c[k] == null ? '' : c[k])) : d); };
  var fu = c && c.followUps ? c.followUps : [3, 7];
  var m = prModal('prCampModal', c ? 'Modifier la campagne' : 'Nouvelle campagne',
    '<form id="prCampForm" novalidate><div class="pr-grid-form">' +
    '<div><label for="pcSector">Secteur recherché *</label><input class="input" id="pcSector" autofocus required maxlength="120" value="' + v('sector', '') + '" placeholder="restaurant, clinique, hôtel…"></div>' +
    '<div><label for="pcCountry">Pays</label><input class="input" id="pcCountry" maxlength="60" value="' + v('country', 'Bénin') + '"></div></div>' +
    '<label class="field-label" for="pcCities" style="margin-top:.7rem;">Villes * <span class="muted">(séparées par des virgules, 10 au maximum)</span></label><input class="input" id="pcCities" required value="' + v('cities', '') + '" placeholder="Cotonou, Abomey-Calavi, Porto-Novo">' +
    '<label class="field-label" for="pcName" style="margin-top:.7rem;">Nom de la campagne</label><input class="input" id="pcName" maxlength="120" value="' + v('name', '') + '" placeholder="Rempli automatiquement si vide">' +
    '<label class="field-label" for="pcOffer" style="margin-top:.7rem;">Angle / offre mis en avant</label><textarea class="input" id="pcOffer" rows="3" maxlength="1000" placeholder="Ex. Nous vous proposons un audit gratuit de votre présence en ligne, avec deux ou trois actions prioritaires.">' + v('offer', '') + '</textarea>' +
    '<div class="pr-grid-form"><div><label for="pcLimit">Limite d’e-mails par jour</label><input class="input" id="pcLimit" type="number" min="1" max="100" value="' + v('dailyLimit', '20') + '"></div>' +
    '<div><label for="pcMax">Nombre maximal de prospects</label><input class="input" id="pcMax" type="number" min="1" max="5000" value="' + v('maxProspects', '200') + '"></div>' +
    '<div><label for="pcF1">Relance 1 (jours après)</label><input class="input" id="pcF1" type="number" min="1" max="60" value="' + fu[0] + '"></div>' +
    '<div><label for="pcF2">Relance 2 (jours après)</label><input class="input" id="pcF2" type="number" min="1" max="60" value="' + fu[1] + '"></div></div>' +
    '<p id="pcErr" role="alert" style="color:var(--danger);font-size:.85rem;margin:.7rem 0 0;"></p></form>',
    '<button type="button" class="btn btn--ghost btn--sm" data-close>Annuler</button>' + (c ? '' : '<button type="button" class="btn btn--ghost btn--sm" id="pcSaveDraft">Enregistrer en brouillon</button>') +
    '<button type="button" class="btn btn--sm" id="pcSave">' + (c ? 'Enregistrer' : 'Créer et démarrer') + '</button>', true);
  async function save(start) {
    var body = {
      sector: prEl('pcSector').value.trim(), country: prEl('pcCountry').value.trim(), cities: prEl('pcCities').value,
      name: prEl('pcName').value.trim(), offer: prEl('pcOffer').value.trim(), dailyLimit: prEl('pcLimit').value, maxProspects: prEl('pcMax').value,
      followUps: [prEl('pcF1').value, prEl('pcF2').value]
    };
    if (body.sector.length < 2) { prEl('pcErr').textContent = 'Indiquez le secteur recherché.'; prEl('pcSector').focus(); return; }
    if (!body.cities.trim()) { prEl('pcErr').textContent = 'Indiquez au moins une ville.'; prEl('pcCities').focus(); return; }
    if (!(Number(body.followUps[0]) < Number(body.followUps[1]))) { prEl('pcErr').textContent = 'La relance 2 doit avoir lieu après la relance 1.'; return; }
    try {
      if (c) await api('/api/admin/prospection/campaigns/' + c._id, { method: 'PUT', body: body });
      else { body.start = !!start; await api('/api/admin/prospection/campaigns', { method: 'POST', body: body }); }
      m.close(); toast(c ? 'Campagne enregistrée' : (start ? 'Campagne créée et démarrée' : 'Campagne enregistrée en brouillon'), 'success'); loadProspection();
    } catch (e) { prEl('pcErr').textContent = e.message; }
  }
  prEl('pcSave').onclick = function () { save(true); };
  if (prEl('pcSaveDraft')) prEl('pcSaveDraft').onclick = function () { save(false); };
}
async function prCampStatus(id, status) {
  if (status === 'terminee' && !confirm('Terminer cette campagne ? Plus aucun e-mail ne partira pour elle.')) return;
  try { await api('/api/admin/prospection/campaigns/' + id + '/status', { method: 'POST', body: { status: status } }); toast('Campagne : ' + PR_CAMP_STATUS[status][0].toLowerCase(), 'success'); loadProspection(); }
  catch (e) { toast(e.message, 'error'); }
}
async function prDeleteCampaign(id) {
  if (!confirm('Supprimer cette campagne et ses prospects ? (Impossible si des e-mails ont déjà été envoyés.)')) return;
  try { await api('/api/admin/prospection/campaigns/' + id, { method: 'DELETE' }); toast('Campagne supprimée', 'success'); loadProspection(); }
  catch (e) { toast(e.message, 'error'); }
}
function prFilterCampaign(id) {
  PR.filters.campaignId = id; PR.filters.test = false;
  var s = prEl('prFCamp'); if (s) s.value = id; var t = prEl('prFTest'); if (t) t.checked = false;
  prLoadProspects(1);
  var h = prEl('prProspectsTitle'); if (h) h.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ---------------------------------------------------------------- prospects
async function prLoadProspects(page) {
  PR.page = page || 1;
  var reqId = PR.reqId = (PR.reqId || 0) + 1; // seule la dernière requête lancée met à jour le tableau
  var f = PR.filters, body = prEl('prBody'); if (!body) return;
  var qs = '?page=' + PR.page + (f.campaignId ? '&campaignId=' + encodeURIComponent(f.campaignId) : '') + (f.status ? '&status=' + encodeURIComponent(f.status) : '') +
    (f.q ? '&q=' + encodeURIComponent(f.q) : '') + (f.test ? '&test=1' : '');
  try {
    var d = await api('/api/admin/prospection/prospects' + qs);
    if (reqId !== PR.reqId) return;
    prEl('prCount').textContent = prNum(d.total) + ' prospect' + (d.total > 1 ? 's' : '') + (f.test ? ' de test' : '');
    if (!d.prospects.length) { body.innerHTML = '<tr><td colspan="6" class="empty">' + (f.test ? 'Aucun prospect de test.' : 'Aucun prospect pour ces critères. Démarrez une campagne puis lancez un cycle.') + '</td></tr>'; prEl('prPager').innerHTML = ''; return; }
    body.innerHTML = d.prospects.map(function (p) {
      var last = p.lastEmailAt ? 'E-mail ' + (p.emailsSent || 0) + '/3 · ' + fmtDate(p.lastEmailAt) + (p.opened ? ' · ouvert' : '') : (p.lastActionAt ? 'Analysé · ' + fmtDate(p.lastActionAt) : '—');
      return '<tr><td><button type="button" class="btn btn--ghost btn--sm" style="border:0;padding-left:0;text-align:left;justify-content:flex-start;min-height:0;" onclick="prOpenProspect(\'' + p._id + '\')"><strong>' + escape(p.name) + '</strong></button>' +
        '<div style="font-size:.76rem;color:var(--text-muted);overflow-wrap:anywhere;">' + escape(p.email || (p.phone ? p.phone : 'aucun contact')) + '</div></td>' +
        '<td>' + escape(p.city || '—') + '</td><td><strong>' + (p.score || 0) + '</strong><span class="muted">/100</span></td><td>' + prBadge(PR_STATUS, p.status) + (p.isTest ? ' <span class="badge badge--warning badge--xs">test</span>' : '') + (p.needsReview ? ' <span class="badge badge--danger badge--xs" title="Adresse d’un autre domaine que le site : aucun envoi avant validation">à valider</span>' : '') + '</td>' +
        '<td style="font-size:.8rem;">' + escape(last) + '</td>' +
        '<td><button type="button" class="btn btn--ghost btn--sm" onclick="prOpenProspect(\'' + p._id + '\')" aria-label="Ouvrir la fiche de ' + escape(p.name) + '"><span class="material-symbols-outlined" aria-hidden="true">visibility</span> Prévisualiser</button></td></tr>';
    }).join('');
    prEl('prPager').innerHTML = d.pages > 1 ? '<button type="button" class="btn btn--ghost btn--sm"' + (d.page <= 1 ? ' disabled' : '') + ' onclick="prLoadProspects(' + (d.page - 1) + ')">Précédent</button><span>Page ' + d.page + ' sur ' + d.pages + '</span><button type="button" class="btn btn--ghost btn--sm"' + (d.page >= d.pages ? ' disabled' : '') + ' onclick="prLoadProspects(' + (d.page + 1) + ')">Suivant</button>' : '';
  } catch (e) { if (reqId === PR.reqId) body.innerHTML = '<tr><td colspan="6" class="empty empty--error" role="alert">Erreur : ' + escape(e.message) + '</td></tr>'; }
}
function prShowTests() { PR.filters.test = true; PR.filters.campaignId = ''; var t = prEl('prFTest'); if (t) t.checked = true; var s = prEl('prFCamp'); if (s) s.value = ''; prLoadProspects(1); var h = prEl('prProspectsTitle'); if (h) h.scrollIntoView(); }

function prMailBlock(subject, text, meta) {
  return '<div class="pr-mail"><div class="pr-mail__subj">Objet : ' + escape(subject) + '</div><pre class="pr-mail__body">' + escape(text) + '</pre>' + (meta ? '<div class="pr-mail__meta">' + meta + '</div>' : '') + '</div>';
}
function prAuditBlock(a, p) {
  a = a || {};
  var issues = (a.issues || []).map(function (i) { return '<span class="badge badge--warning">' + escape(i) + '</span>'; }).join('') || '<span class="badge badge--success">Aucun problème évident</span>';
  return '<dl class="pr-dl">' +
    '<dt>Site web</dt><dd>' + (p.website ? '<a href="' + escape(p.website) + '" target="_blank" rel="noopener noreferrer">' + escape(p.website) + '</a>' : 'Aucun') + '</dd>' +
    (a.hasWebsite && a.reachable ? '<dt>HTTPS</dt><dd>' + (a.https ? 'Oui' : 'Non') + '</dd><dt>Adapté au mobile</dt><dd>' + (a.mobileViewport ? 'Oui' : 'Non') + '</dd>' +
      '<dt>Chargement</dt><dd>' + (a.loadMs ? (a.loadMs / 1000).toFixed(1).replace('.', ',') + ' s' : '—') + '</dd><dt>Titre</dt><dd>' + escape(a.title || '—') + '</dd>' +
      '<dt>Méta-description</dt><dd>' + escape(a.metaDescription || '—') + '</dd><dt>Lien WhatsApp</dt><dd>' + (a.hasWhatsApp ? 'Oui' : 'Non') + '</dd>' : '') +
    '<dt>E-mail</dt><dd>' + escape(p.email || 'Aucun trouvé') + (p.emailSource ? ' <span class="muted">(' + escape(p.emailSource === 'manuel' ? 'saisi manuellement' : 'trouvé sur ' + p.emailSource) + ')</span>' : '') + '</dd>' +
    (typeof p.rating === 'number' ? '<dt>Fiche Google</dt><dd>' + String(p.rating).replace('.', ',') + '/5 · ' + prNum(p.reviewsCount) + ' avis</dd>' : '') +
    '</dl><div class="pr-issues" style="margin-top:.6rem;">' + issues + '</div>';
}

// Prospect de test
async function prCreateTest() {
  var name = prEl('prtName').value.trim();
  if (name.length < 2) { toast('Indiquez le nom de l’entreprise.', 'error'); prEl('prtName').focus(); return; }
  var btn = prEl('prtGo'); btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">hourglass_top</span> Analyse en cours (jusqu’à 30 s)…';
  try {
    var r = await api('/api/admin/prospection/test-prospect', { method: 'POST', body: {
      name: name, city: prEl('prtCity').value.trim(), website: prEl('prtSite').value.trim(), email: prEl('prtEmail').value.trim(),
      phone: prEl('prtPhone').value.trim(), campaignId: prEl('prtCamp').value } });
    PR.lastTest = { id: r.prospectId, name: name, website: prEl('prtSite').value.trim(), audit: r.audit, score: r.score, email: r.email, emailSource: r.emailSource, preview: r.preview };
    prRenderTestResult(PR.lastTest);
    toast('Analyse terminée', 'success');
  } catch (e) { toast(e.message, 'error'); }
  finally { btn.disabled = false; btn.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">science</span> Analyser et rédiger'; }
}
function prRenderTestResult(t) {
  var box = prEl('prTestResult'); if (!box) return;
  var pv = t.preview || {};
  box.innerHTML = '<div style="border-top:1px solid var(--border);margin-top:1.1rem;padding-top:1rem;">' +
    '<div class="row" style="justify-content:space-between;margin-bottom:.5rem;"><strong>' + escape(t.name) + ' · score ' + (t.score || 0) + '/100</strong>' +
    '<span class="badge ' + (pv.source === 'ia' ? 'badge--violet' : 'badge--neutral') + '">' + (pv.source === 'ia' ? 'Rédigé par l’IA' : 'Modèle (IA indisponible ou refusée)') + '</span></div>' +
    prAuditBlock(t.audit, { website: t.website, email: t.email, emailSource: t.emailSource }) +
    '<div id="prTestMail">' + prMailBlock(pv.subject || '', pv.text || '', PR_STEP[pv.step || 0]) + '</div>' +
    '<div class="row"><button type="button" class="btn btn--sm" id="prtSend" onclick="prSendTest(\'' + t.id + '\', prTestStep(), this)"><span class="material-symbols-outlined" aria-hidden="true">forward_to_inbox</span> M’envoyer cet e-mail</button>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="prTestPreview(\'' + t.id + '\',0,true,this)"><span class="material-symbols-outlined" aria-hidden="true">auto_awesome</span> Rédiger à nouveau avec l’IA</button>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="prTestPreview(\'' + t.id + '\',0,false,this)">Premier e-mail</button>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="prTestPreview(\'' + t.id + '\',1,false,this)">Simuler la relance 1</button>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="prTestPreview(\'' + t.id + '\',2,false,this)">Simuler la relance 2</button></div>' +
    '<p class="muted" style="font-size:.78rem;margin:.6rem 0 0;">L’e-mail part uniquement vers ' + escape((PR.data && PR.data.config.testEmail) || 'l’adresse de test') + ', même agent désactivé.</p></div>';
  box.dataset.step = String(pv.step || 0);
}
function prTestStep() { var b = prEl('prTestResult'); return b ? Number(b.dataset.step || 0) : 0; }
async function prTestPreview(id, step, ai, btn) {
  if (btn) btn.disabled = true;
  try {
    var r = await api('/api/admin/prospection/prospects/' + id + '/preview', { method: 'POST', body: { step: step, ai: !!ai } });
    if (r.done) { toast(r.message, 'error'); return; }
    if (PR.lastTest && PR.lastTest.id === id) PR.lastTest.preview = r;
    prEl('prTestMail').innerHTML = prMailBlock(r.subject, r.text, PR_STEP[r.step] + ' · ' + (r.source === 'ia' ? 'rédigé par l’IA' : 'modèle'));
    prEl('prTestResult').dataset.step = String(r.step);
    if (ai && r.source !== 'ia') toast('IA indisponible ou texte refusé : modèle utilisé.', 'error');
  } catch (e) { toast(e.message, 'error'); } finally { if (btn) btn.disabled = false; }
}
async function prSendTest(id, step, btn) {
  if (btn) btn.disabled = true;
  try { var r = await api('/api/admin/prospection/prospects/' + id + '/send-test', { method: 'POST', body: { step: step } }); toast(r.message, 'success'); }
  catch (e) { toast(e.message, 'error'); } finally { if (btn) btn.disabled = false; }
}

// Fiche prospect (prévisualisation exacte du prochain e-mail, sans envoi)
async function prOpenProspect(id) {
  try {
    var d = await api('/api/admin/prospection/prospects/' + id);
    var p = d.prospect, testMode = PR.data && PR.data.config.testMode;
    var sent = (p.emails || []).filter(function (e) { return e.sentAt; }).slice().reverse();
    var inSeq = ['qualifie', 'contacte', 'relance_1'].indexOf(p.status) >= 0;
    var body = '<div class="row" style="margin-bottom:.8rem;">' + prBadge(PR_STATUS, p.status) + (p.isTest ? '<span class="badge badge--warning">Prospect de test</span>' : '') +
      '<span class="badge badge--accent">Score ' + (p.score || 0) + '/100</span>' + (d.campaign ? '<span class="muted" style="font-size:.82rem;">' + escape(d.campaign.name) + '</span>' : '') + '</div>' +
      '<dl class="pr-dl" style="margin-bottom:.8rem;"><dt>Adresse</dt><dd>' + escape(p.address || p.city || '—') + '</dd>' +
      '<dt>Téléphone</dt><dd>' + (p.phone ? '<a href="tel:' + escape(p.phone.replace(/[^0-9+]/g, '')) + '">' + escape(p.phone) + '</a>' : '—') + '</dd>' +
      (p.mapsUrl ? '<dt>Google Maps</dt><dd><a href="' + escape(p.mapsUrl) + '" target="_blank" rel="noopener noreferrer">Voir la fiche</a></dd>' : '') + '</dl>' +
      '<h3 class="pr-sec-title" style="font-size:.92rem;">Audit</h3>' + prAuditBlock(p.audit, p) +
      (p.email && p.needsReview ? '<div class="pr-banner" style="margin:.8rem 0 0;"><div class="pr-banner__txt"><strong>Adresse à valider</strong><p>' + escape(p.email) + ' ne correspond pas au domaine du site : elle appartient peut-être à un tiers (agence, plateforme). Aucun envoi automatique tant qu’elle n’est pas validée.</p></div>' +
        '<button type="button" class="btn btn--sm" onclick="prApproveEmail(\'' + p._id + '\')"><span class="material-symbols-outlined" aria-hidden="true">verified</span> Valider cette adresse</button></div>' : '') +
      (!p.email ? '<form class="row" style="margin-top:.8rem;" onsubmit="event.preventDefault();prAddEmail(\'' + p._id + '\');"><label class="sr-only" for="prAddEmailIn">Ajouter une adresse e-mail</label><input class="input" id="prAddEmailIn" type="email" placeholder="Ajouter une adresse e-mail trouvée" style="flex:1;min-width:12rem;"><button type="submit" class="btn btn--ghost btn--sm">Ajouter</button></form>' : '') +
      (d.whatsappUrl ? '<p style="margin:.8rem 0 0;"><a class="btn btn--whatsapp btn--sm" href="' + escape(d.whatsappUrl) + '" target="_blank" rel="noopener noreferrer"><span class="material-symbols-outlined" aria-hidden="true">chat</span> Contacter sur WhatsApp (message prérempli)</a></p>' : '') +
      '<h3 class="pr-sec-title" style="font-size:.92rem;margin-top:1.2rem;">Prochain e-mail</h3><div id="prNextMail">' +
      (d.preview && !d.preview.done ? prMailBlock(d.preview.subject, d.preview.text, PR_STEP[d.preview.step] + ' · ' + (d.preview.source === 'ia' ? 'brouillon rédigé par l’IA' : 'modèle (l’IA peut le reformuler au prochain cycle)') + (p.nextActionAt && inSeq ? ' · prévu le ' + fmtDateTime(p.nextActionAt) : '')) : '<div class="empty" style="padding:1rem;">Aucun autre e-mail prévu.</div>') + '</div>' +
      (d.preview && !d.preview.done ? '<div class="row"><button type="button" class="btn btn--ghost btn--sm" onclick="prRegenerate(\'' + p._id + '\',this)"><span class="material-symbols-outlined" aria-hidden="true">auto_awesome</span> Rédiger avec l’IA</button>' +
        '<button type="button" class="btn btn--ghost btn--sm" onclick="prSendTest(\'' + p._id + '\',' + d.preview.step + ',this)"><span class="material-symbols-outlined" aria-hidden="true">forward_to_inbox</span> M’envoyer cet e-mail</button>' +
        (!p.isTest && inSeq && p.email && !p.needsReview ? '<button type="button" class="btn btn--sm" onclick="prSendNow(\'' + p._id + '\',this)"><span class="material-symbols-outlined" aria-hidden="true">send</span> ' + (testMode ? 'Envoyer maintenant (mode test)' : 'Envoyer maintenant') + '</button>' : '') + '</div>' : '') +
      '<h3 class="pr-sec-title" style="font-size:.92rem;margin-top:1.2rem;">E-mails envoyés (' + sent.length + ')</h3>' +
      (sent.length ? sent.map(function (e) {
        return prMailBlock((e.test ? '[TEST] ' : '') + e.subject, e.text, PR_STEP[e.step] + ' · ' + fmtDateTime(e.sentAt) + (e.test ? ' · envoyé à ' + escape(e.to) + ' (test)' : '') +
          (e.error ? ' · <span style="color:var(--danger);">' + escape(e.error) + '</span>' : (e.clicked ? ' · <span style="color:var(--success);font-weight:700;">cliqué</span>' : (e.opened ? ' · ouvert' : (e.delivered ? ' · délivré' : '')))) + (e.source === 'ia' ? ' · IA' : ' · modèle'));
      }).join('') : '<p class="muted" style="font-size:.85rem;">Aucun e-mail envoyé.</p>') +
      (p.replyText ? '<h3 class="pr-sec-title" style="font-size:.92rem;margin-top:1.2rem;">Réponse reçue</h3><pre class="pr-mail pr-mail__body">' + escape(p.replyText) + '</pre>' : '') +
      (p.notes ? '<h3 class="pr-sec-title" style="font-size:.92rem;margin-top:1.2rem;">Notes</h3><pre class="pr-mail__body muted">' + escape(p.notes) + '</pre>' : '');
    var foot = '<button type="button" class="btn btn--ghost btn--sm" onclick="prSetStatus(\'' + p._id + '\',\'repondu\')">Marquer répondu</button>' +
      (p.isTest ? '' : '<button type="button" class="btn btn--sm btn--success" style="color:var(--on-accent);" onclick="prSetStatus(\'' + p._id + '\',\'interesse\')"><span class="material-symbols-outlined" aria-hidden="true">how_to_reg</span> Intéressé → prospect CRM</button>') +
      (p.isTest ? '' : '<button type="button" class="btn btn--sm" style="background:var(--success);color:var(--on-accent);" onclick="prSetStatus(\'' + p._id + '\',\'converti\')"><span class="material-symbols-outlined" aria-hidden="true">paid</span> Converti (client)</button>') +
      '<button type="button" class="btn btn--ghost btn--sm" onclick="prSetStatus(\'' + p._id + '\',\'pas_interesse\')">Pas intéressé</button>' +
      (p.isTest ? '' : '<button type="button" class="btn btn--ghost btn--sm btn--danger" onclick="prSetStatus(\'' + p._id + '\',\'desinscrit\')">Désinscrire</button>') +
      (p.isTest ? '<button type="button" class="btn btn--ghost btn--sm btn--danger" onclick="prDeleteProspect(\'' + p._id + '\')">Supprimer le test</button>' : '');
    prModal('prProspectModal', escape(p.name), body, foot, true);
  } catch (e) { toast(e.message, 'error'); }
}
async function prRegenerate(id, btn) {
  btn.disabled = true;
  try {
    var r = await api('/api/admin/prospection/prospects/' + id + '/preview', { method: 'POST', body: { ai: true } });
    if (r.done) return toast(r.message, 'error');
    prEl('prNextMail').innerHTML = prMailBlock(r.subject, r.text, PR_STEP[r.step] + ' · ' + (r.source === 'ia' ? 'brouillon rédigé par l’IA (enregistré)' : 'modèle : IA indisponible ou texte refusé'));
  } catch (e) { toast(e.message, 'error'); } finally { btn.disabled = false; }
}
async function prSendNow(id, btn) {
  var testMode = PR.data && PR.data.config.testMode;
  if (!testMode && !confirm('Envoyer maintenant ce message au prospect ?')) return;
  btn.disabled = true;
  try { var r = await api('/api/admin/prospection/prospects/' + id + '/send', { method: 'POST' }); toast(r.message, 'success'); var m = prEl('prProspectModal'); if (m) m.close(); prLoadProspects(PR.page); }
  catch (e) { toast(e.message, 'error'); btn.disabled = false; }
}
async function prApproveEmail(id) {
  if (!confirm('Confirmer que cette adresse appartient bien à l’entreprise ? Elle pourra alors recevoir les e-mails automatiques.')) return;
  try { await api('/api/admin/prospection/prospects/' + id + '/approve-email', { method: 'POST' }); toast('Adresse validée', 'success'); prOpenProspect(id); prLoadProspects(PR.page); }
  catch (e) { toast(e.message, 'error'); }
}
async function prAddEmail(id) {
  var v = prEl('prAddEmailIn').value.trim();
  try { await api('/api/admin/prospection/prospects/' + id + '/email', { method: 'POST', body: { email: v } }); toast('Adresse ajoutée : le prospect entre dans la séquence.', 'success'); prOpenProspect(id); prLoadProspects(PR.page); }
  catch (e) { toast(e.message, 'error'); }
}
async function prSetStatus(id, status) {
  var labels = { repondu: 'marquer ce prospect comme ayant répondu (la séquence s’arrête)', interesse: 'marquer ce prospect intéressé et l’ajouter au CRM', pas_interesse: 'marquer ce prospect « pas intéressé » (la séquence s’arrête)', desinscrit: 'désinscrire ce prospect (il ne sera plus jamais contacté)', converti: 'marquer ce prospect CONVERTI (devenu client)' };
  var body = { status: status };
  if (status === 'converti') {
    var v = prompt('Montant du contrat généré par ce client (en €, 0 si inconnu) :', '0');
    if (v === null) return;            // annulé
    var val = Math.max(0, parseFloat(String(v).replace(',', '.').replace(/[^0-9.]/g, '')) || 0);
    body.value = val;
  } else {
    if (!confirm('Confirmer : ' + labels[status] + ' ?')) return;
  }
  try {
    var r = await api('/api/admin/prospection/prospects/' + id + '/status', { method: 'POST', body: body });
    var m = prEl('prProspectModal'); if (m) m.close();
    toast('Statut mis à jour', 'success');
    if (status === 'interesse' && r.leadId) {
      setView('leads');
      await loadLeads();
      if (typeof openDetail === 'function') openDetail(r.leadId);
      return;
    }
    prLoadProspects(PR.page);
    prLoadDashboard();
  } catch (e) { toast(e.message, 'error'); }
}
async function prDeleteProspect(id) {
  if (!confirm('Supprimer ce prospect de test ?')) return;
  try { await api('/api/admin/prospection/prospects/' + id, { method: 'DELETE' }); var m = prEl('prProspectModal'); if (m) m.close(); if (PR.lastTest && PR.lastTest.id === id) { PR.lastTest = null; var b = prEl('prTestResult'); if (b) b.innerHTML = ''; } toast('Prospect de test supprimé', 'success'); prLoadProspects(PR.page); }
  catch (e) { toast(e.message, 'error'); }
}

// ---------------------------------------------------------------- liste d'exclusion
var PR_SUP_REASON = { desinscription: 'Désinscription', bounce: 'Rebond', plainte: 'Plainte', manuel: 'Manuel' };
async function prLoadSuppressions() {
  var box = prEl('prSupList'); if (!box) return;
  try {
    var d = await api('/api/admin/prospection/suppressions');
    if (!d.suppressions.length) { box.innerHTML = '<div class="empty" style="padding:1rem;">Aucune adresse exclue.</div>'; return; }
    box.innerHTML = '<div class="count-line">' + prNum(d.total) + ' adresse' + (d.total > 1 ? 's' : '') + '</div><div class="table-wrap table-wrap--flat" style="max-height:18rem;"><table class="table"><thead><tr><th scope="col">Adresse</th><th scope="col">Motif</th><th scope="col">Date</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>' +
      d.suppressions.map(function (s) {
        return '<tr><td style="overflow-wrap:anywhere;">' + escape(s.email) + '</td><td>' + escape(PR_SUP_REASON[s.reason] || s.reason) + '</td><td style="white-space:nowrap;">' + fmtDate(s.createdAt) + '</td>' +
          '<td><button type="button" class="btn btn--ghost btn--sm btn--icon" onclick="prDelSuppression(\'' + s._id + '\')" aria-label="Retirer ' + escape(s.email) + ' de la liste d’exclusion"><span class="material-symbols-outlined" aria-hidden="true">delete</span></button></td></tr>';
      }).join('') + '</tbody></table></div>';
  } catch (e) { box.innerHTML = '<div class="empty empty--error" role="alert">' + escape(e.message) + '</div>'; }
}
async function prAddSuppression() {
  var v = prEl('prSupEmail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return toast('Adresse invalide.', 'error');
  try { await api('/api/admin/prospection/suppressions', { method: 'POST', body: { email: v } }); prEl('prSupEmail').value = ''; toast('Adresse exclue', 'success'); prLoadSuppressions(); }
  catch (e) { toast(e.message, 'error'); }
}
async function prDelSuppression(id) {
  if (!confirm('Retirer cette adresse de la liste d’exclusion ? Elle pourra de nouveau être contactée.')) return;
  try { await api('/api/admin/prospection/suppressions/' + id, { method: 'DELETE' }); toast('Adresse retirée', 'success'); prLoadSuppressions(); }
  catch (e) { toast(e.message, 'error'); }
}

// ---------------------------------------------------------------- écran
function prRender() {
  var d = PR.data, c = d.config, b = d.budget;
  var missing = d.checklist.filter(function (x) { return !x.ok && !x.optional; });
  var camps = d.campaigns || [], real = camps.filter(function (x) { return !x.isTest; });
  var opt = function (v, t, on) { return '<option value="' + escape(v) + '"' + (on ? ' selected' : '') + '>' + escape(t) + '</option>'; };
  var state = !c.enabled ? 'En pause' : c.testMode ? 'Mode test : rien ne part vers les prospects' : 'Active · ' + prNum(b.sentToday) + ' / ' + prNum(b.dailyCap) + ' e-mails aujourd’hui';
  prEl('prRoot').innerHTML =
    '<div class="filters"><label class="pr-switch"><input type="checkbox" role="switch" id="prEnabled"' + (c.enabled ? ' checked' : '') + ' onchange="prToggleEnabled(this)"><span>' + state + '</span></label>' +
      '<span class="spacer"></span><button type="button" class="btn btn--ghost" id="prRunBtn" onclick="prRun()">Lancer maintenant</button><button type="button" class="btn" onclick="prOpenCampaign()">Nouvelle campagne</button></div>' +
    (missing.length ? '<div class="notice"><span>À configurer : ' + missing.map(function (x) { return escape(x.label); }).join(', ') + '</span></div>' : '') +
    '<div class="kpi-grid" id="prDashboard"></div>' +
    (real.length ? '<div class="pr-camps">' + real.map(prCampaignCard).join('') + '</div>' : '<div class="empty">Aucune campagne</div>') +
    '<div class="filters" id="prProspectsTitle"><div class="search-wrap"><span class="material-symbols-outlined" aria-hidden="true">search</span><label class="sr-only" for="prQ">Rechercher</label><input class="search-input" id="prQ" type="search" placeholder="Nom, ville, e-mail" value="' + escape(PR.filters.q) + '"></div>' +
      '<select class="filter" id="prFCamp" aria-label="Campagne">' + opt('', 'Toutes les campagnes') + camps.map(function (x) { return opt(x._id, x.name, PR.filters.campaignId === x._id); }).join('') + '</select>' +
      '<select class="filter" id="prFStatus" aria-label="Statut">' + opt('', 'Tous les statuts') + Object.keys(PR_STATUS).filter(function (k) { return k !== 'sans_email'; }).map(function (k) { return opt(k, PR_STATUS[k][0], PR.filters.status === k); }).join('') + '</select>' +
      '<label class="check"><input type="checkbox" id="prFTest"' + (PR.filters.test ? ' checked' : '') + '> Essais</label><span id="prCount" class="count-line" role="status"></span></div>' +
    '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Entreprise</th><th scope="col">Ville</th><th scope="col">Score</th><th scope="col">Statut</th><th scope="col">Dernière action</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody id="prBody"></tbody></table></div><div class="pr-pager" id="prPager"></div>' +
    '<details class="fold"><summary>Réglages</summary><div class="card">' +
      '<div class="setting-row"><label class="setting-row__label" for="prCap">E-mails par jour au maximum</label><div class="row"><input class="input input--auto" id="prCap" type="number" min="1" max="200" value="' + c.globalCap + '" style="width:6rem;"><button type="button" class="btn btn--ghost btn--sm" onclick="prSaveCap()">Enregistrer</button></div></div>' +
      '<div class="setting-row"><label class="setting-row__label" for="prTestEmail">Adresse pour les essais</label><div class="row"><input class="input input--auto" id="prTestEmail" type="email" value="' + escape(c.testEmail) + '" autocomplete="email"><button type="button" class="btn btn--ghost btn--sm" onclick="prSaveTestEmail()">Enregistrer</button></div></div>' +
      '<div class="setting-row"><span class="setting-row__label">' + (c.testMode ? 'Mode test' : 'Envoi réel depuis ' + escape(d.from || '')) + '</span>' + (c.testMode ? '<button type="button" class="btn btn--sm" onclick="prGoLive()">Passer en envoi réel</button>' : '<button type="button" class="btn btn--ghost btn--sm" onclick="prBackToTest()">Revenir en mode test</button>') + '</div>' +
      '<ul class="pr-check">' + d.checklist.map(function (x) {
        return '<li><span class="material-symbols-outlined ' + (x.ok ? 'pr-check__ok' : x.optional ? 'pr-check__opt' : 'pr-check__ko') + '" aria-hidden="true">' + (x.ok ? 'check_circle' : x.optional ? 'info' : 'cancel') + '</span><div><span class="sr-only">' + (x.ok ? 'Configuré : ' : 'Manquant : ') + '</span>' + escape(x.label) + (x.ok ? '' : '<small>' + escape(x.help) + '</small>') + '</div></li>';
      }).join('') + '</ul></div></details>' +
    '<details class="fold"' + (PR.lastTest ? ' open' : '') + '><summary>Essayer sur une entreprise</summary><div class="card"><form id="prTestForm" onsubmit="event.preventDefault();prCreateTest();" novalidate><div class="pr-grid-form">' +
      '<div><label for="prtName">Entreprise</label><input class="input" id="prtName" required maxlength="120"></div><div><label for="prtCity">Ville</label><input class="input" id="prtCity" maxlength="60"></div>' +
      '<div><label for="prtSite">Site web</label><input class="input" id="prtSite" type="url" maxlength="300" placeholder="https://"></div><div><label for="prtEmail">E-mail</label><input class="input" id="prtEmail" type="email" maxlength="254"></div>' +
      '<div><label for="prtPhone">Téléphone</label><input class="input" id="prtPhone" type="tel" maxlength="30"></div><div><label for="prtCamp">Campagne</label><select class="input" id="prtCamp">' + opt('', 'Tests') + real.map(function (x) { return opt(x._id, x.name); }).join('') + '</select></div></div>' +
      '<div class="row"><button type="submit" class="btn btn--sm" id="prtGo">Analyser et rédiger</button><button type="button" class="btn btn--ghost btn--sm" onclick="prShowTests()">Mes essais</button></div></form><div id="prTestResult" aria-live="polite"></div></div></details>' +
    '<details class="fold"><summary>Journal des passages</summary>' + prRunsTable(d.runs) + '</details>' +
    '<details class="fold"><summary>Adresses exclues</summary><div class="card"><form class="row" onsubmit="event.preventDefault();prAddSuppression();"><label class="sr-only" for="prSupEmail">Adresse à exclure</label><input class="input" id="prSupEmail" type="email" placeholder="adresse@exemple.com" style="flex:1;min-width:12rem;"><button type="submit" class="btn btn--ghost btn--sm">Exclure</button></form><div id="prSupList"></div></div></details>';
  prEl('prQ').addEventListener('input', function () { clearTimeout(PR.searchT); var v = this.value; PR.searchT = setTimeout(function () { PR.filters.q = v; prLoadProspects(1); }, 350); });
  prEl('prFCamp').addEventListener('change', function () { PR.filters.campaignId = this.value; prLoadProspects(1); });
  prEl('prFStatus').addEventListener('change', function () { PR.filters.status = this.value; prLoadProspects(1); });
  prEl('prFTest').addEventListener('change', function () { PR.filters.test = this.checked; prLoadProspects(1); });
  if (PR.lastTest) prRenderTestResult(PR.lastTest);
  prLoadSuppressions(); prLoadDashboard();
}
async function prLoadDashboard() {
  var box = prEl('prDashboard'); if (!box) return;
  try {
    var d = await api('/api/admin/prospection/dashboard'), f = d.funnel;
    var pct = function (n) { return f.contacted ? ' <small>' + Math.round(100 * n / f.contacted) + '\u00a0%</small>' : ''; };
    box.innerHTML = stat(prNum(f.withEmail), 'Avec e-mail') + stat(prNum(f.withPhone), 'Avec numéro', null, 'numeros') + stat(prNum(f.contacted), 'Contactés') + stat(prNum(f.opened) + pct(f.opened), 'Ouverts') +
      stat(prNum(f.clicked) + pct(f.clicked), 'Cliqués') + stat(prNum(f.replied) + pct(f.replied), 'Réponses') + stat(prNum(f.converted) + pct(f.converted), 'Convertis') + (d.revenue ? stat(moneyFmt(d.revenue, 'EUR'), 'CA généré') : '');
  } catch (e) { box.innerHTML = '<div class="empty empty--error">' + escape(e.message) + '</div>'; }
}
function prCampaignCard(c) {
  var s = c.stats || {}, id = c._id;
  var act = function (icon, label, call, cls) { return '<button type="button" class="btn btn--ghost btn--sm ' + (cls || '') + '" title="' + label + '" aria-label="' + label + ' : ' + escape(c.name) + '" onclick="' + call + '"><span class="material-symbols-outlined" aria-hidden="true">' + icon + '</span></button>'; };
  return '<div class="card pr-camp"><div class="pr-camp__head"><div><div class="card__title">' + escape(c.name) + '</div><div class="muted">' + escape((c.cities || []).join(', ')) + '</div></div>' + prBadge(PR_CAMP_STATUS, c.status) + '</div>' +
    '<div class="pr-camp__nums"><span><strong>' + prNum(s.withEmail) + '</strong> avec e-mail</span><span><strong>' + prNum(s.contacted) + '</strong> contactés</span><span><strong>' + prNum(s.replied) + '</strong> réponses</span></div>' +
    '<div class="row">' + (c.status === 'active' ? act('pause', 'Mettre en pause', "prCampStatus('" + id + "','en_pause')") : act('play_arrow', 'Démarrer', "prCampStatus('" + id + "','active')")) +
    act('edit', 'Modifier', "prOpenCampaign('" + id + "')") + act('list', 'Voir les prospects', "prFilterCampaign('" + id + "')") + (c.status !== 'terminee' ? act('stop', 'Terminer', "prCampStatus('" + id + "','terminee')") : '') + act('delete', 'Supprimer', "prDeleteCampaign('" + id + "')", 'btn--danger') + '</div></div>';
}
