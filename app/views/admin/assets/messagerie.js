// ============ CONVERSATIONS DU CHATBOT ============
var CS_FILTER = '';
var CS_QUAL = {
  chaud:      ['Chaud',   'rgba(74,222,128,.14)', 'var(--success)'],
  tiede:      ['Tiède',      'rgba(251,191,36,.14)', 'var(--warning)'],
  froid:      ['Froid',      'rgba(229,226,225,.1)', 'var(--text-muted)'],
  non_evalue: ['Non évaluée','rgba(96,165,250,.14)', 'var(--info)']
};

async function loadChatSessions() {
  var box = document.getElementById('csList');
  box.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    var d = await api('/api/admin/chat-sessions' + (CS_FILTER ? '?qualification=' + CS_FILTER : ''));
    var s = d.parQualification || {};
    document.getElementById('csKpis').innerHTML =
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">chat</span></div></div><div class="kpi__value">' + (d.total || 0) + '</div><div class="kpi__label">Conversations</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--success"><span class="material-symbols-outlined">local_fire_department</span></div></div><div class="kpi__value">' + (s.chaud || 0) + '</div><div class="kpi__label">Prospects chauds</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--warning"><span class="material-symbols-outlined">trending_up</span></div></div><div class="kpi__value">' + (s.tiede || 0) + '</div><div class="kpi__label">Tièdes</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--info"><span class="material-symbols-outlined">mark_email_unread</span></div></div><div class="kpi__value">' + (d.nonLues || 0) + '</div><div class="kpi__label">Non lues</div></div>';
    updateCsBadge(d.nonLues || 0);

    if (!d.sessions.length) {
      box.innerHTML = '<div class="card"><div class="empty"><span class="material-symbols-outlined" style="font-size:2.2rem;display:block;margin-bottom:.6rem;opacity:.5;">forum</span>Aucune conversation' + (CS_FILTER ? ' dans ce filtre' : ' pour le moment') + '.</div></div>';
      return;
    }
    box.innerHTML = d.sessions.map(function(c){
      var q = CS_QUAL[c.qualification] || CS_QUAL.non_evalue;
      var ident = c.nom ? escape(c.nom) + (c.email ? ' · ' + escape(c.email) : '') : 'Visiteur anonyme';
      var meta = [];
      if (c.service) meta.push('Service : <strong>' + escape(c.service) + '</strong>');
      if (c.budget) meta.push('Budget : <strong>' + escape(c.budget) + '</strong>');
      if (c.echeance) meta.push('Échéance : <strong>' + escape(c.echeance) + '</strong>');
      return '<div class="card" style="' + (c.lu ? '' : 'border-color:rgba(255,85,0,.35);') + '">' +
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:.7rem;">' +
          '<div><div style="font-family:var(--font-display);font-weight:700;font-size:1rem;">' + ident +
            (c.lu ? '' : ' <span style="background:var(--accent);color:var(--on-accent);font-size:.6rem;font-weight:700;padding:.1rem .4rem;border-radius:999px;vertical-align:middle;">NOUVEAU</span>') + '</div>' +
            '<div style="font-size:.76rem;color:var(--text-faint);margin-top:.15rem;">' + new Date(c.le).toLocaleString('fr-FR') + ' · ' + c.nbMessages + ' messages' + (c.page ? ' · depuis ' + escape(c.page) : '') + '</div></div>' +
          '<div style="text-align:right;"><span class="badge" style="background:' + q[1] + ';color:' + q[2] + ';">' + q[0] + '</span>' +
            (c.score ? '<div style="font-size:.72rem;color:var(--text-muted);margin-top:.3rem;">score ' + c.score + '/100</div>' : '') + '</div>' +
        '</div>' +
        (c.resume ? '<div style="font-size:.88rem;line-height:1.6;color:var(--text-muted);margin-bottom:.7rem;">' + escape(c.resume) + '</div>' : '<div style="font-size:.85rem;color:var(--text-faint);margin-bottom:.7rem;font-style:italic;">Pas encore analysée.</div>') +
        (meta.length ? '<div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:.8rem;color:var(--text-muted);margin-bottom:.7rem;">' + meta.join('') + '</div>' : '') +
        (c.prochaineAction ? '<div style="background:var(--surface);border-left:3px solid var(--accent);padding:.6rem .85rem;border-radius:0 8px 8px 0;font-size:.83rem;line-height:1.5;margin-bottom:.8rem;"><strong style="color:var(--accent);font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;display:block;margin-bottom:.2rem;">Prochaine action</strong>' + escape(c.prochaineAction) + '</div>' : '') +
        '<div class="row">' +
          '<button class="btn btn--ghost btn--sm" onclick="voirConversation(\'' + c.id + '\')"><span class="material-symbols-outlined">visibility</span> Lire l\'échange</button>' +
          '<button class="btn btn--ghost btn--sm" onclick="analyserConversation(\'' + c.id + '\')"><span class="material-symbols-outlined">auto_awesome</span> Réanalyser</button>' +
          (c.email ? '<button class="btn btn--sm" data-mail="' + escape(c.email) + '" onclick="repondreProspect(this.dataset.mail)"><span class="material-symbols-outlined">mail</span> Répondre</button>' : '') +
        '</div></div>';
    }).join('');
  } catch(e) {
    box.innerHTML = '<div class="card"><div class="empty empty--error">Erreur : ' + escape((e && e.message) || '') + '</div></div>';
  }
}



async function voirConversation(id) {
  try {
    var d = await api('/api/admin/chat-sessions/' + id);
    var s = d.session;
    var html = (s.messages || []).map(function(m){
      var me = m.role === 'user';
      return '<div style="display:flex;justify-content:' + (me ? 'flex-end' : 'flex-start') + ';margin-bottom:.6rem;">' +
        '<div style="max-width:80%;padding:.65rem .9rem;border-radius:12px;font-size:.88rem;line-height:1.55;white-space:pre-wrap;background:' +
        (me ? 'var(--accent);color:var(--on-accent);border-bottom-right-radius:4px' : 'var(--surface);color:var(--text);border-bottom-left-radius:4px') + ';">' +
        escape(m.content) + '</div></div>';
    }).join('') || '<div class="empty">Aucun message.</div>';
    showInfoModal('Conversation' + (s.visitorName ? ' — ' + escape(s.visitorName) : ''),
      '<div style="max-height:60vh;overflow-y:auto;padding:.3rem;">' + html + '</div>');
    loadChatSessions();
  } catch(e) { toast('Erreur : ' + ((e && e.message) || ''), 'error'); }
}

async function analyserConversation(id) {
  toast('Analyse en cours…', 'info');
  try {
    var d = await api('/api/admin/chat-sessions/' + id + '/analyser', { method: 'POST', body: '{}' });
    toast('Analyse mise à jour : ' + (d.qualification || '') + ' (' + (d.score || 0) + '/100)', 'success');
    loadChatSessions();
  } catch(e) { toast('Erreur analyse : ' + ((e && e.message) || ''), 'error'); }
}

function repondreProspect(email) { openCompose({ email: email, subject: 'Votre échange avec Pirabel Labs' });
}

// Petite fenêtre de lecture réutilisable.
function showInfoModal(titre, contenuHtml) {
  var old = document.getElementById('infoModal'); if (old) old.remove();
  var m = document.createElement('div');
  m.id = 'infoModal';
  m.className = 'modal';
  m.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:16px;max-width:44rem;width:100%;max-height:88vh;overflow:hidden;display:flex;flex-direction:column;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;padding:1.2rem 1.6rem;border-bottom:1px solid var(--border);">' +
      '<div style="font-family:var(--font-display);font-weight:800;font-size:1.05rem;">' + titre + '</div>' +
      '<button type="button" onclick="document.getElementById(\'infoModal\').remove()" style="background:none;border:0;color:var(--text-muted);cursor:pointer;padding:.3rem;"><span class="material-symbols-outlined">close</span></button>' +
    '</div><div style="padding:1.2rem 1.6rem;overflow-y:auto;">' + contenuHtml + '</div></div>';
  m.addEventListener('click', function(e){ if (e.target === m) m.remove(); });
  document.body.appendChild(m);
}


// ============ Bulk email ============
async function initBulkEmail() {
  // Populate livre blanc options
  try {
    const data = await api('/api/admin/leads?type=livre-blanc');
    const byLivreBlanc = data.byLivreBlanc || [];
    const sel = document.getElementById('bulkLivreBlanc');
    if (sel) {
      sel.innerHTML = '<option value="">Tous</option>' +
        byLivreBlanc.map(b => '<option value="' + escape(b._id) + '">' + escape(b.title || b._id) + ' (' + b.count + ')</option>').join('');
    }
  } catch(e) { console.error(e); }
}

async function bulkPreview() {
  const params = new URLSearchParams();
  const type = document.getElementById('bulkType').value;
  const lb = document.getElementById('bulkLivreBlanc').value;
  const status = document.getElementById('bulkStatus').value;
  if (type) params.set('type', type);
  if (lb) params.set('livreBlanc', lb);
  if (status) params.set('status', status);
  try {
    const data = await api('/api/admin/leads?' + params);
    const leads = (data.leads || []).filter(l => l.newsletterOptIn);
    document.getElementById('bulkPreviewResult').innerHTML = '<strong>' + leads.length + '</strong> abonné(s) à la newsletter';
    window._bulkLeadIds = leads.map(l => l._id);
  } catch(e) { console.error(e); }
}

document.addEventListener('click', function(ev){
  var b = ev.target.closest && ev.target.closest('#bulkEmailPreview');
  if (!b) return;
  var body = (document.getElementById('bulkBody').value || '').trim();
  if (!body) { toast('Écrivez d’abord le message', 'error'); return; }
  showEmailPreview({ mode: 'masse', bodyHtml: body }, 'Aperçu : ' + ((document.getElementById('bulkSubject').value || '').trim() || 'campagne'));
});
async function bulkSend() {
  const subject = document.getElementById('bulkSubject').value.trim();
  const bodyHtml = document.getElementById('bulkBody').value.trim();
  const ids = window._bulkLeadIds || [];
  const resultEl = document.getElementById('bulkResult');

  if (!ids.length) { resultEl.innerHTML = '<span style="color:var(--danger);">Comptez d’abord les destinataires.</span>'; return; }
  if (!subject || subject.length < 3) { resultEl.innerHTML = '<span style="color:var(--danger);">Sujet requis (3 caractères min).</span>'; return; }
  if (!bodyHtml || bodyHtml.length < 20) { resultEl.innerHTML = '<span style="color:var(--danger);">Corps email requis (20 caractères min).</span>'; return; }

  if (!confirm('Envoyer cet email à ' + ids.length + ' destinataire(s) ?')) return;

  resultEl.innerHTML = '<span style="color:var(--info);">Envoi en cours...</span>';
  try {
    const data = await api('/api/admin/leads/bulk-email', { method: 'POST', body: JSON.stringify({ ids, subject, bodyHtml, onlyOptIn: true }) });
    resultEl.innerHTML = '<span style="color:var(--success);">✓ ' + data.message + '</span>';
  } catch(e) {
    resultEl.innerHTML = '<span style="color:var(--danger);">Erreur : ' + (e.message || 'inconnue') + '</span>';
  }
}


// =================== E-MAILS ENVOYÉS ===================
var EM_TYPE = '';
var EM_SEARCH_T = null;
function emSearchDebounced() { clearTimeout(EM_SEARCH_T); EM_SEARCH_T = setTimeout(function(){ loadEmails(EM_TYPE); }, 350); }
async function loadEmails(type, btn) {
  if (typeof type === 'string') EM_TYPE = type;
  if (btn) { document.querySelectorAll('#emFilters button').forEach(function(b){ b.classList.remove('is-active'); }); btn.classList.add('is-active'); }
  var body = document.getElementById('emailsBody');
  if (!body) return;
  body.innerHTML = '<tr><td colspan="6" class="empty">Chargement…</td></tr>';
  var q = (document.getElementById('emSearch') || {}).value || '';
  try {
    var d = await api('/api/admin/emails?type=' + encodeURIComponent(EM_TYPE) + '&q=' + encodeURIComponent(q));
    document.getElementById('emKpiTotal').textContent = d.total || 0;
    document.getElementById('emKpiSent').textContent = d.totalSent || 0;
    var list = d.emails || [];
    if (!list.length) { body.innerHTML = '<tr><td colspan="6" class="empty"><span class="material-symbols-outlined" style="display:block;font-size:2rem;margin-bottom:0.5rem;opacity:0.5;">mail</span>Aucun e-mail enregistré. Les e-mails envoyés depuis le CRM ou en masse apparaîtront ici.</td></tr>'; return; }
    body.innerHTML = list.map(function(e){
      var st = e.status === 'envoye' ? '<span style="color:var(--success);">● Envoyé</span>' : (e.status === 'partiel' ? '<span style="color:var(--warning);">● Partiel</span>' : '<span style="color:var(--danger);">● Échec</span>');
      var dest = e.type === 'masse' ? ('<strong>Campagne</strong> · ' + (e.recipientsCount||0) + ' dest. (' + (e.sentCount||0) + ' ok)') : (escape(e.toName || '') + (e.toName ? ' &lt;' : '') + escape(e.to || '') + (e.toName ? '&gt;' : ''));
      var typeTag = e.type === 'masse' ? '<span class="member-tag member-tag--employee">Campagne</span>' : '<span class="member-tag member-tag--load">Individuel</span>';
      return '<tr style="border-top:1px solid var(--border);cursor:pointer;" onclick="openEmail(\'' + e._id + '\')">' +
        '<td style="padding:0.75rem 1rem;font-size:0.85rem;">' + dest + '</td>' +
        '<td style="padding:0.75rem 1rem;font-size:0.85rem;">' + escape(e.subject || '(sans sujet)') + '</td>' +
        '<td style="padding:0.75rem 1rem;">' + typeTag + '</td>' +
        '<td style="padding:0.75rem 1rem;font-size:0.8rem;">' + st + '</td>' +
        '<td style="padding:0.75rem 1rem;font-size:0.78rem;color:var(--text-muted);white-space:nowrap;">' + fmtDateTime(e.createdAt) + '</td>' +
        '<td style="padding:0.75rem 1rem;text-align:right;"><button class="ai-convo__del" style="opacity:1;" title="Supprimer" onclick="deleteEmail(event,\'' + e._id + '\')"><span class="material-symbols-outlined">delete</span></button></td>' +
      '</tr>';
    }).join('');
  } catch(e) { body.innerHTML = '<tr><td colspan="6" class="empty empty--error">Erreur : ' + escape(e.message) + '</td></tr>'; }
}
async function openEmail(id) {
  try {
    var d = await api('/api/admin/emails/' + id);
    var e = d.email;
    var old = document.getElementById('emailModal'); if (old) old.remove();
    var mod = document.createElement('div'); mod.id = 'emailModal';
    mod.className = 'modal';
    var meta = e.type === 'masse'
      ? ('Campagne · ' + (e.recipientsCount||0) + ' destinataires · ' + (e.sentCount||0) + ' envoyés, ' + (e.failedCount||0) + ' échecs')
      : ('À : ' + escape(e.toName ? (e.toName + ' <' + e.to + '>') : e.to));
    // Le corps individuel est du texte ; la campagne est déjà du HTML
    var bodyHtml = e.type === 'masse' ? (e.body || '') : ('<p style="white-space:pre-wrap;margin:0;line-height:1.6;">' + escape(e.body || '') + '</p>');
    mod.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:42rem;width:100%;margin:auto;">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;margin-bottom:0.8rem;">' +
        '<div><div style="font-family:var(--font-display);font-weight:800;font-size:1.15rem;">' + escape(e.subject || '(sans sujet)') + '</div>' +
        '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.3rem;">' + meta + '</div>' +
        '<div style="font-size:0.74rem;color:var(--text-faint);margin-top:0.2rem;">Envoyé le ' + fmtDateTime(e.createdAt) + (e.sentByName ? ' par ' + escape(e.sentByName) : '') + '</div></div>' +
        '<button onclick="document.getElementById(\'emailModal\').remove()" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button>' +
      '</div>' +
      (e.errorMessage ? '<div style="background:rgba(248,113,113,0.12);border:1px solid rgba(248,113,113,0.4);border-radius:8px;padding:0.6rem 0.8rem;font-size:0.8rem;color:var(--danger);margin-bottom:0.8rem;">' + escape(e.errorMessage) + '</div>' : '') +
      '<div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:1rem 1.2rem;font-size:0.9rem;color:var(--text);max-height:50vh;overflow:auto;">' + bodyHtml + '</div>' +
      ((e.type === 'masse' || !/ayaba|assistant|automatique|syst/i.test(e.sentByName || '')) ? '<div style="margin-top:.8rem;"><button class="btn btn--ghost btn--sm" id="emFull"><span class="material-symbols-outlined">visibility</span> Reconstituer la mise en forme (modèle actuel)</button></div>' : '') +
      (e.to ? '<div style="margin-top:1rem;text-align:right;"><button class="btn btn--sm" id="emReply"><span class="material-symbols-outlined">reply</span> Renvoyer / répondre</button></div>' : '') +
    '</div>';
    document.body.appendChild(mod);
    var rep = document.getElementById('emReply');
    if (rep) rep.addEventListener('click', function(){ mod.remove(); openCompose({ email: e.to, subject: 'Re: ' + (e.subject || '') }); });
    var full = document.getElementById('emFull');
    if (full) full.addEventListener('click', function(){
      showEmailPreview(e.type === 'masse' ? { mode: 'masse', bodyHtml: e.body || '' } : { message: e.body || '', name: e.toName || '', subject: e.subject || '' }, e.subject || 'Aperçu');
    });
  } catch(err) { toast(err.message || 'Erreur', 'error'); }
}
async function deleteEmail(ev, id) {
  ev.stopPropagation();
  if (!confirm('Supprimer cette entrée du journal ? (n\'annule pas l\'envoi)')) return;
  try { await api('/api/admin/emails/' + id, { method: 'DELETE' }); toast('Entrée supprimée', 'success'); loadEmails(EM_TYPE); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}

