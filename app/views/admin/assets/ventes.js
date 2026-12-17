// ============ CLIENTS ============
async function loadClients() {
  document.getElementById('clTbody').innerHTML = '<tr><td colspan="7" class="empty"><span class="material-symbols-outlined" style="vertical-align:middle;animation:spin 1s linear infinite;">progress_activity</span> Chargement…</td></tr>';
  try {
    const [data, qd] = await Promise.all([
      api('/api/admin/leads?status=converti'),
      api('/api/admin/quotes?status=accepte').catch(function () { return { quotes: [], stats: {} }; }),
    ]);
    let clients = (data.leads || []).filter(l => l.stage === 'client' || l.status === 'converti');
    // CA par client et par devise, à partir des devis acceptés (jamais d'addition entre devises).
    const parClient = {};
    (qd.quotes || []).forEach(q => {
      const k = String(q.leadId);
      parClient[k] = parClient[k] || {};
      parClient[k][q.currency] = arrondiDevise((parClient[k][q.currency] || 0) + (q.total || 0), q.currency);
    });
    const totalParDevise = (qd.stats && qd.stats.acceptedByCurrency) || {};
    const nbParDevise = {};
    Object.keys(parClient).forEach(k => Object.keys(parClient[k]).forEach(d => { nbParDevise[d] = (nbParDevise[d] || 0) + 1; }));
    const moyenne = {};
    Object.keys(totalParDevise).forEach(d => { if (nbParDevise[d]) moyenne[d] = arrondiDevise(totalParDevise[d] / nbParDevise[d], d); });
    const kpis = document.getElementById('clKpis');
    kpis.innerHTML = kpiCard('verified_user', 'kpi__icon--success', clients.length, 'Total clients') +
      kpiParDevise(totalParDevise, 'payments', '', 'CA cumulé (devis acceptés)') +
      kpiParDevise(moyenne, 'trending_up', 'kpi__icon--info', 'Panier moyen client');

    const tbody = document.getElementById('clTbody');
    if (!clients.length) { tbody.innerHTML = '<tr><td colspan="7" class="empty">Aucun client</td></tr>'; return; }
    tbody.innerHTML = clients.map(c => {
      const ca = parClient[String(c._id)] || {};
      const caHtml = Object.keys(ca).map(d => moneyFmt(ca[d], d)).join('<br>') || '—';
      return '<tr>' +
      '<td style="font-size:0.82rem;color:var(--text-muted);">' + (c.clientData?.becameClientAt ? new Date(c.clientData.becameClientAt).toLocaleDateString('fr-FR') : '-') + '</td>' +
      '<td style="font-size:0.88rem;font-weight:600;">' + escape(c.name) + '</td>' +
      '<td style="font-size:0.85rem;"><a href="mailto:' + escape(c.email) + '" style="color:var(--accent);">' + escape(c.email) + '</a></td>' +
      '<td style="font-size:0.85rem;color:var(--text-muted);">' + escape(c.company || '-') + '</td>' +
      '<td style="font-size:0.85rem;font-weight:600;color:var(--success);">' + caHtml + '</td>' +
      '<td style="font-size:0.82rem;">' + (c.clientData?.quotesCount || 0) + '</td>' +
      '<td class="cell-actions">' +
        '<button onclick="requestReview(\'' + c._id + '\')" class="btn btn--ghost btn--sm" title="Envoyer l’e-mail de demande d’avis"><span class="material-symbols-outlined">mail</span></button>' +
        '<button onclick="newQuoteFor(\'' + c._id + '\')" class="btn btn--ghost btn--sm" title="Créer un devis"><span class="material-symbols-outlined">request_quote</span></button>' +
        '<button onclick="newProjectFor(\'' + c._id + '\')" class="btn btn--ghost btn--sm" title="Créer un projet (espace client)"><span class="material-symbols-outlined">create_new_folder</span></button>' +
        '<button onclick="openClientThread(\'' + c._id + '\')" class="btn btn--ghost btn--sm" title="Messages de l’espace client"><span class="material-symbols-outlined">forum</span></button>' +
      '</td>' +
      '</tr>';
    }).join('');
  } catch(e) {
    console.error(e);
    errorState('clTbody', 7, 'Erreur de chargement des clients : ' + (e.message || 'vérifiez votre connexion'));
    toast('Erreur de chargement des clients', 'error');
  }
}

async function requestReview(leadId) {
  if (!confirm('Envoyer un e-mail de demande d’avis à ce client ?')) return;
  try {
    const data = await api('/api/admin/reviews/request', { method: 'POST', body: JSON.stringify({ leadId }) });
    // Affiche modal avec lien copiable
    showLinkModal('Demande d’avis envoyée', 'Le client reçoit l’e-mail avec le lien ci-dessous. Vous pouvez aussi le copier pour l’envoyer manuellement (WhatsApp, SMS, etc.).', data.publicUrl);
  } catch(e) { toast('Erreur d’envoi : ' + (e.message || ''), 'error'); }
}

function newQuoteFor(leadId) {
  setView('quotes');
  setTimeout(() => { openNewQuoteModal(leadId); }, 200);
}


async function loadLeads() {
  try {
    const data = await api('/api/admin/leads');
    STATE.leads = Array.isArray(data.leads) ? data.leads : (Array.isArray(data) ? data : []);
    renderLeadsTable();
    renderRecentLeads();
    populateServiceFilter();
  } catch(e) {
    console.error(e);
    var msg = escape((e && e.message) || 'erreur inconnue');
    var rb = document.getElementById('recentLeadsBody');
    if (rb) rb.innerHTML = '<tr><td colspan="5" class="empty empty--error" role="alert">Impossible de charger les prospects : ' + msg + '</td></tr>';
    var lb = document.getElementById('leadsTableBody');
    if (lb) lb.innerHTML = '<tr><td colspan="6" class="empty empty--error" role="alert">Impossible de charger les prospects : ' + msg + '</td></tr>';
    toast('Erreur de chargement des prospects', 'error');
  }
}

function renderLeadsTable() {
  const tbody = document.getElementById('leadsTableBody');
  let leads = STATE.leads;
  if (STATE.search) {
    const s = STATE.search.toLowerCase();
    leads = leads.filter(function(l){ var c=(l.clientData||{}); return (l.name||'').toLowerCase().includes(s) || (l.email||'').toLowerCase().includes(s) || (l.company||'').toLowerCase().includes(s) || (l.phone||'').toLowerCase().includes(s) || (c.city||'').toLowerCase().includes(s) || (l.service||'').toLowerCase().includes(s); });
  }
  if (STATE.filterStatus) leads = leads.filter(function(l){ return l.status === STATE.filterStatus; });
  if (STATE.filterService) leads = leads.filter(function(l){ return l.service === STATE.filterService; });
  if (STATE.filterSource === 'prospection') leads = leads.filter(function(l){ return l.source === 'prospection'; });
  else if (STATE.filterSource === 'site') leads = leads.filter(function(l){ return l.source !== 'prospection'; });
  var cnt = document.getElementById('leadsCount');
  if (cnt) cnt.textContent = leads.length + ' contact' + (leads.length>1?'s':'');
  if (!leads.length) { tbody.innerHTML = '<tr><td colspan="6" class="empty"><span class="material-symbols-outlined">filter_alt_off</span><p>Aucun contact avec ces filtres</p></td></tr>'; return; }
  tbody.innerHTML = leads.slice(0, 600).map(function(l){
    var c = l.clientData || {};
    var waDigits = (l.phone||'').replace(/[^0-9]/g,'');
    var tel = l.phone ? (waDigits ? '<a href="https://wa.me/'+waDigits+'" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="color:var(--accent);">' + escape(l.phone) + '</a>' : escape(l.phone)) : '<span style="color:var(--text-faint)">—</span>';
    var sub = (l.company && l.company !== l.name) ? l.company : (l.email || '');
    return '<tr data-id="' + l._id + '" style="cursor:pointer;">' +
      '<td><strong>' + escape(l.name) + '</strong>' + heatBadge(l) + (sub ? '<div style="font-size:.74rem;color:var(--text-muted);">' + escape(sub) + '</div>' : '') + '</td>' +
      '<td>' + (c.city ? escape(c.city) : '—') + '</td>' +
      '<td>' + (l.service ? '<span class="badge badge--nouveau">' + escape(l.service) + '</span>' : '—') + '</td>' +
      '<td>' + tel + '</td>' +
      '<td>' + statusBadge(l.status || 'nouveau') + '</td>' +
      '<td style="white-space:nowrap;">' + fmtDate(l.createdAt) + '</td>' +
      '</tr>';
  }).join('');
  tbody.querySelectorAll('tr').forEach(function(r){ r.addEventListener('click', function(){ openDetail(r.dataset.id); }); });
}

function populateServiceFilter() {
  const services = Array.from(new Set(STATE.leads.map(function(l){ return l.service; }).filter(Boolean)));
  const sel = document.getElementById('leadsServiceFilter');
  const current = sel.value;
  sel.innerHTML = '<option value="">Toutes les niches</option>' + services.sort().map(function(s){ return '<option value="' + escape(s) + '">' + escape(s) + '</option>'; }).join('');
  sel.value = current;
}

// ============ Detail panel ============
var PROSPECT_DRAFT = null;   // e-mail type du prospect affiché
function composeFromTemplate() { if (PROSPECT_DRAFT) openCompose(PROSPECT_DRAFT); }
// Modèles de prospection par niche : message WhatsApp court + e-mail. {E} = nom de l'entreprise.
var PROSPECT_TEMPLATES = {
  'Clinique': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Nous nous sommes intéressés à {E} : aujourd\'hui, beaucoup de patients vérifient une clinique en ligne avant d\'appeler, et un site clair associé à une fiche Google bien tenue rassure et génère des rendez-vous. Nous vous proposons un audit gratuit de votre présence en ligne, sans engagement. Seriez-vous intéressé ?',
    sujet: 'Une présence en ligne qui rassure vos patients — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nDe plus en plus de patients consultent Internet avant de choisir une clinique. Un site clair (services, horaires, prise de rendez-vous) et une fiche Google bien tenue font une vraie différence sur le nombre de nouveaux patients.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E} : ce qui fonctionne, ce qui freine, et deux ou trois actions prioritaires.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  },
  'Hotel-Restaurant': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Vos clients peuvent-ils consulter votre carte et réserver facilement en ligne chez {E} ? Un site soigné, un compte Instagram actif et une fiche Google à jour remplissent les tables. Nous vous proposons un audit gratuit de votre visibilité, sans engagement. Seriez-vous intéressé ?',
    sujet: 'Remplir vos tables grâce au digital — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nDans la restauration et l\'hôtellerie, les clients regardent les photos, la carte et les avis avant de réserver. Un site agréable, un compte Instagram actif et une fiche Google à jour transforment cette recherche en réservations.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E}, avec des recommandations concrètes.\n\nUn échange de 15 minutes cette semaine vous conviendrait-il ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  },
  'École': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Les parents choisissent souvent une école après l\'avoir découverte en ligne. {E} dispose-t-il d\'un site qui rassure et facilite les inscriptions ? Nous vous proposons un audit gratuit de votre présence digitale, sans engagement. Seriez-vous intéressé ?',
    sujet: 'Faciliter vos inscriptions grâce à votre site — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nDe plus en plus de parents se renseignent en ligne avant d\'inscrire leur enfant. Un site clair (programme, valeurs, photos, formulaire de préinscription) et une bonne visibilité sur Google rassurent et génèrent des demandes.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E}, avec deux ou trois priorités concrètes.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  },
  'Immobilier': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Dans l\'immobilier, un site aux annonces soignées et bien référencé sur Google attire des acquéreurs sérieux. Nous vous proposons un audit gratuit de la visibilité en ligne de {E}, sans engagement. Seriez-vous intéressé ?',
    sujet: 'Attirer des acquéreurs sérieux en ligne — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nDans l\'immobilier, la première visite se fait en ligne : un site aux annonces claires, de belles photos et un bon référencement Google font la différence entre un simple curieux et un acquéreur sérieux.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E}.\n\nUn échange de 15 minutes cette semaine vous conviendrait-il ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  },
  'Cabinet pro': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Pour un cabinet comme {E}, un site professionnel et de bons avis Google inspirent confiance avant même le premier rendez-vous. Nous vous proposons un audit gratuit de votre présence en ligne, sans engagement. Seriez-vous intéressé ?',
    sujet: 'Inspirer confiance avant le premier rendez-vous — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nPour un cabinet (conseil, droit, expertise, santé…), la confiance se gagne en ligne avant le premier contact : un site professionnel, des avis Google et un message clair sur votre expertise.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E}, avec des recommandations concrètes.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  },
  'Commerce': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Vos clients vous cherchent sur Google et Instagram avant de se déplacer : {E} y est-il bien visible ? Nous vous proposons un audit gratuit de votre présence en ligne (site, réseaux sociaux, fiche Google), sans engagement. Seriez-vous intéressé ?',
    sujet: 'Être trouvé par vos clients en ligne — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nVos futurs clients vous cherchent sur Google et sur les réseaux sociaux avant de pousser la porte. Une boutique en ligne, ou simplement une bonne visibilité (site, Instagram, fiche Google), attire davantage de clients.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E}.\n\nUn échange de 15 minutes cette semaine vous conviendrait-il ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  },
  'Autre': {
    wa: 'Bonjour, ici Pirabel Labs, agence web et marketing digital basée à Abomey-Calavi. Nous nous sommes intéressés à {E} et vous proposons un audit gratuit de votre présence en ligne (site, référencement, réseaux sociaux, fiche Google), sans engagement. Seriez-vous disponible pour en discuter ?',
    sujet: 'Audit gratuit de votre présence en ligne — {E}',
    email: 'Bonjour,\n\nPirabel Labs est une agence web et marketing digital basée à Abomey-Calavi.\n\nNous vous proposons un audit gratuit et sans engagement de la présence en ligne de {E} : site, référencement Google, réseaux sociaux et fiche d\'établissement. Vous repartez avec deux ou trois actions prioritaires, que vous travailliez avec nous ou non.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\nL\'équipe Pirabel Labs\nwww.pirabellabs.com'
  }
};
function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(function(){ var o=btn.innerHTML; btn.innerHTML='<span class="material-symbols-outlined">check</span> Copié'; setTimeout(function(){ btn.innerHTML=o; }, 1500); });
}
function prospectMessageBlock(lead) {
  if ((lead.source || '') !== 'prospection') return '';
  var ent = lead.company || lead.name || 'votre entreprise';
  var tpl = PROSPECT_TEMPLATES[lead.service] || PROSPECT_TEMPLATES['Autre'];
  var wa = tpl.wa.replace(/\{E\}/g, ent);
  var sujet = tpl.sujet.replace(/\{E\}/g, ent);
  var email = tpl.email.replace(/\{E\}/g, ent);
  var waDigits = (lead.phone || '').replace(/[^0-9]/g, '');
  var waBtn = waDigits ? '<a class="btn btn--sm" style="justify-content:center;" href="https://wa.me/' + waDigits + '?text=' + encodeURIComponent(wa) + '" target="_blank" rel="noopener"><span class="material-symbols-outlined">chat</span> Ouvrir WhatsApp</a>' : '';
  var emailBtn = lead.email ? '<button class="btn btn--ghost btn--sm" style="justify-content:center;" onclick="composeFromTemplate()"><span class="material-symbols-outlined">mail</span> Pré-remplir l\'e-mail</button>' : '';
  PROSPECT_DRAFT = { leadId: lead._id, email: lead.email, subject: sujet, message: email };
  return '<div class="detail__field" style="border-top:1px solid var(--border);padding-top:1rem;margin-top:.6rem;">' +
    '<div class="detail__label" style="color:var(--accent);font-weight:700;">Message de prospection &middot; ' + escape(lead.service || 'Général') + '</div>' +
    '<div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:.7rem .85rem;font-size:.82rem;line-height:1.55;white-space:pre-wrap;margin:.5rem 0;">' + escape(wa) + '</div>' +
    '<div class="row">' + waBtn +
      '<button class="btn btn--ghost btn--sm" style="justify-content:center;" onclick="copyToClipboard(' + JSON.stringify(wa).replace(/"/g,'&quot;') + ',this)"><span class="material-symbols-outlined">content_copy</span> Copier WhatsApp</button>' +
      emailBtn +
      '<button class="btn btn--ghost btn--sm" style="justify-content:center;" onclick="copyToClipboard(' + JSON.stringify(email).replace(/"/g,'&quot;') + ',this)"><span class="material-symbols-outlined">content_copy</span> Copier e-mail</button>' +
    '</div></div>';
}

async function openDetail(id) {
  let lead = STATE.leads.find(function(l){ return l._id === id; });
  if (!lead) { await loadLeads(); lead = STATE.leads.find(function(l){ return l._id === id; }); }
  if (!lead) { toast('Fiche introuvable', 'error'); return; }
  STATE.currentLead = lead;
  document.getElementById('detailTitle').textContent = lead.name;
  const body = document.getElementById('detailBody');
  var qRows = (lead.qualificationRows || []).filter(function(r){ return r[0] !== 'Score'; });
  var qDesc = lead.qualification && lead.qualification.description;
  body.innerHTML = prospectMessageBlock(lead) + qualificationBlock(lead) +
    '<div class="detail__field"><div class="detail__label">E-mail</div><div class="detail__value"><a href="mailto:' + escape(lead.email) + '">' + escape(lead.email) + '</a></div></div>' +
    (lead.phone ? '<div class="detail__field"><div class="detail__label">Téléphone</div><div class="detail__value"><a href="tel:' + escape(lead.phone) + '">' + escape(lead.phone) + '</a></div></div>' : '') +
    (lead.company ? '<div class="detail__field"><div class="detail__label">Entreprise</div><div class="detail__value">' + escape(lead.company) + '</div></div>' : '') +
    '<div class="detail__field"><div class="detail__label">Service demandé</div><div class="detail__value">' + escape(lead.service || '--') + '</div></div>' +
    '<div class="detail__field"><div class="detail__label">Source</div><div class="detail__value">' + escape(lead.source || 'direct') + '</div></div>' +
    '<div class="detail__field"><div class="detail__label">Date</div><div class="detail__value">' + fmtDateTime(lead.createdAt) + '</div></div>' +
    (qRows.length
      ? (qDesc ? '<div class="detail__field"><div class="detail__label">Description du projet</div><div class="detail__value">' + escape(qDesc).replace(/\n/g, '<br>') + '</div></div>' : '')
      : '<div class="detail__field"><div class="detail__label">Message</div><div class="detail__value">' + escape(lead.message || '').replace(/\n/g, '<br>') + '</div></div>') +
    '<div class="detail__field"><div class="detail__label">Statut</div>' +
      '<select class="detail__select" id="detailStatus">' +
        Object.keys(STATUS_LABELS).map(function(k){ return '<option value="' + k + '"' + (lead.status === k ? ' selected' : '') + '>' + STATUS_LABELS[k] + '</option>'; }).join('') +
      '</select></div>' +
    '<div class="detail__field"><div class="detail__label">Notes internes</div><textarea class="detail__textarea" id="detailNotes" placeholder="Notes...">' + escape(lead.internalNotes || '') + '</textarea></div>' +
    '<div style="display:flex;gap:.5rem;margin-top:1rem;flex-wrap:wrap;">' +
      '<button class="btn btn--sm" style="flex:1;min-width:9rem;justify-content:center;" onclick="openComposeForCurrentLead()"><span class="material-symbols-outlined">reply</span> Répondre par email</button>' +
      '<button class="btn btn--ghost btn--sm" style="flex:1;min-width:9rem;justify-content:center;" onclick="requestReviewForCurrentLead()"><span class="material-symbols-outlined">star</span> Demander un avis</button>' +
    '</div>';
  document.getElementById('detail').classList.add('is-open');
}

function closeDetail() { document.getElementById('detail').classList.remove('is-open'); STATE.currentLead = null; }

async function saveDetail() {
  if (!STATE.currentLead) return;
  const status = document.getElementById('detailStatus').value;
  const internalNotes = document.getElementById('detailNotes').value;
  try {
    await api('/api/admin/leads/' + STATE.currentLead._id, { method: 'PATCH', body: { status: status, internalNotes: internalNotes } });
    STATE.currentLead.status = status;
    STATE.currentLead.internalNotes = internalNotes;
    renderLeadsTable();
    renderRecentLeads();
    toast('Lead mis à jour', 'success');
    closeDetail();
    loadStats();
  } catch(e) { toast('Erreur sauvegarde', 'error'); }
}

async function deleteDetail() {
  if (!STATE.currentLead) return;
  if (!confirm('Supprimer ce lead definitivement ?')) return;
  try {
    await api('/api/admin/leads/' + STATE.currentLead._id, { method: 'DELETE' });
    STATE.leads = STATE.leads.filter(function(l){ return l._id !== STATE.currentLead._id; });
    renderLeadsTable();
    renderRecentLeads();
    toast('Lead supprimé', 'success');
    closeDetail();
    loadStats();
  } catch(e) { toast('Erreur suppression', 'error'); }
}


// =================== RENDEZ-VOUS ===================
var APPT_STATUS = '';
var APPT_LABELS = { demande: 'Nouveau', confirme: 'Confirmé', effectue: 'Effectué', annule: 'Annulé', no_show: 'Absent' };
var APPT_CHAN = { visio: 'Visio', telephone: 'Téléphone', whatsapp: 'WhatsApp', presentiel: 'Présentiel' };
var APPTS = [];
async function loadAppointments(status, btn) {
  if (typeof status === 'string') APPT_STATUS = status;
  if (btn) { document.querySelectorAll('#apptFilters button').forEach(function(b){ b.classList.remove('is-active'); }); btn.classList.add('is-active'); }
  var box = document.getElementById('apptList'); if (!box) return;
  box.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    var d = await api('/api/admin/appointments' + (APPT_STATUS ? '?status=' + APPT_STATUS : ''));
    APPTS = d.appointments || [];
    refreshApptBadge((d.counts || {}).demande || 0);
    if (APPT_VIEW === 'cal') renderApptCalendar();
    if (!APPTS.length) { box.innerHTML = '<div class="empty"><span class="material-symbols-outlined">event_busy</span><p>Aucune demande de rendez-vous.</p></div>'; return; }
    box.innerHTML = APPTS.map(function(a){
      var stColor = { demande: 'var(--warning)', confirme: 'var(--success)', effectue: 'var(--info)', annule: 'var(--danger)', no_show: 'var(--danger)' }[a.status] || 'var(--text-muted)';
      var opts = ['demande','confirme','effectue','annule','no_show'].map(function(s){ return '<option value="' + s + '"' + (a.status === s ? ' selected' : '') + '>' + APPT_LABELS[s] + '</option>'; }).join('');
      return '<div class="card" style="margin-bottom:.8rem;padding:1.1rem 1.3rem;">' +
        '<div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;align-items:flex-start;">' +
          '<div><div style="font-family:var(--font-display);font-weight:700;font-size:1rem;">' + escape(a.name) + (a.company ? ' <span style="color:var(--text-muted);font-weight:400;">· ' + escape(a.company) + '</span>' : '') + '</div>' +
          '<div style="font-size:.82rem;color:var(--text-muted);margin-top:.2rem;"><span class="material-symbols-outlined" style="font-size:.95rem;vertical-align:middle;">mail</span> ' + escape(a.email) + (a.phone ? ' &nbsp;·&nbsp; <span class="material-symbols-outlined" style="font-size:.95rem;vertical-align:middle;">call</span> ' + escape(a.phone) : '') + '</div></div>' +
          '<span style="color:' + stColor + ';font-weight:700;font-size:.78rem;white-space:nowrap;">● ' + (APPT_LABELS[a.status] || a.status) + '</span>' +
        '</div>' +
        '<div style="display:flex;gap:1.2rem;flex-wrap:wrap;margin:.7rem 0;font-size:.84rem;color:var(--text);">' +
          '<span><span class="material-symbols-outlined" style="font-size:1rem;vertical-align:middle;color:var(--accent);">event</span> <strong>' + escape(a.preferredDate || '?') + '</strong>' + (a.preferredTime ? ' à ' + escape(a.preferredTime) : '') + '</span>' +
          '<span><span class="material-symbols-outlined" style="font-size:1rem;vertical-align:middle;color:var(--accent);">videocam</span> ' + (APPT_CHAN[a.channel] || a.channel) + '</span>' +
          (a.subject ? '<span><span class="material-symbols-outlined" style="font-size:1rem;vertical-align:middle;color:var(--accent);">subject</span> ' + escape(a.subject) + '</span>' : '') +
        '</div>' +
        (a.message ? '<p style="margin:.2rem 0 .6rem;color:var(--text-muted);font-size:.85rem;line-height:1.55;white-space:pre-wrap;">' + escape(a.message) + '</p>' : '') +
        (a.clientReason ? '<div style="margin:.2rem 0 .6rem;padding:.5rem .75rem;border-left:3px solid var(--accent);background:var(--surface);border-radius:6px;font-size:.82rem;"><span style="color:var(--text-faint);font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;">Motif client' + (a.modifiedByClientAt ? ' · modifié le ' + fmtDate(a.modifiedByClientAt) : '') + '</span><div style="color:var(--text);margin-top:.15rem;white-space:pre-wrap;">' + escape(a.clientReason) + '</div></div>' : '') +
        '<div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:.6rem;padding-top:.7rem;border-top:1px solid var(--border);">' +
          '<select class="input" onchange="setApptStatus(\'' + a._id + '\',this.value)">' + opts + '</select>' +
          '<button class="btn btn--ghost btn--sm" onclick="openApptEditor(\'' + a._id + '\')"><span class="material-symbols-outlined">edit_calendar</span> Modifier</button>' +
          '<button class="btn btn--sm" onclick="openApptReminder(\'' + a._id + '\')"><span class="material-symbols-outlined">send</span> Rappel / message</button>' +
          (a.remindersSent ? '<span style="font-size:.72rem;color:var(--text-faint);">' + a.remindersSent + ' rappel(s) envoyé(s)</span>' : '') +
          '<button class="btn btn--ghost btn--sm" style="color:var(--danger);margin-left:auto;" onclick="deleteAppt(\'' + a._id + '\')" title="Supprimer"><span class="material-symbols-outlined">delete</span></button>' +
        '</div></div>';
    }).join('');
  } catch(e) { box.innerHTML = '<div class="empty" style="color:var(--danger);">Erreur : ' + escape(e.message) + '</div>'; }
}
async function setApptStatus(id, status) {
  try { await api('/api/admin/appointments/' + id, { method: 'PATCH', body: { status: status } }); toast('Statut mis à jour ✓', 'success'); loadAppointments(APPT_STATUS); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}
async function deleteAppt(id) {
  if (!confirm('Supprimer cette demande de rendez-vous ?')) return;
  try { await api('/api/admin/appointments/' + id, { method: 'DELETE' }); toast('Supprimé', 'success'); loadAppointments(APPT_STATUS); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}
function openApptReminder(id) {
  var a = APPTS.find(function(x){ return x._id === id; }); if (!a) return;
  var old = document.getElementById('apptRemindModal'); if (old) old.remove();
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:.6rem .8rem;border-radius:var(--r-sm);font-size:.9rem;';
  var when = (a.preferredDate || '') + (a.preferredTime ? ' à ' + a.preferredTime : '');
  var defaultMsg = 'Petit rappel de notre rendez-vous prévu le ' + when + ' (' + (APPT_CHAN[a.channel] || a.channel) + ').\n\nLien de connexion / détails : \n\nBien cordialement,\nL\'équipe Pirabel Labs';
  var mod = document.createElement('div'); mod.id = 'apptRemindModal';
  mod.className = 'modal';
  mod.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:34rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.6rem;"><div style="font-family:var(--font-display);font-weight:800;font-size:1.15rem;">Rappel / message</div>' +
    '<button onclick="document.getElementById(\'apptRemindModal\').remove()" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    '<div style="font-size:.8rem;color:var(--text-muted);margin-bottom:.9rem;">À : ' + escape(a.name) + ' &lt;' + escape(a.email) + '&gt;</div>' +
    '<label style="display:block;font-size:.76rem;font-weight:600;margin-bottom:.3rem;color:var(--text-muted);">Sujet</label><input id="arSubject" style="' + inp + 'margin-bottom:.8rem;" value="Rappel de votre rendez-vous — Pirabel Labs">' +
    '<label style="display:block;font-size:.76rem;font-weight:600;margin-bottom:.3rem;color:var(--text-muted);">Message (tu peux coller un lien)</label><textarea id="arMsg" rows="7" style="' + inp + 'resize:vertical;font-family:inherit;">' + escape(defaultMsg) + '</textarea>' +
    '<div class="modal__foot"><button class="btn btn--ghost btn--sm" onclick="document.getElementById(\'apptRemindModal\').remove()">Annuler</button>' +
    '<button class="btn btn--sm" id="arSend"><span class="material-symbols-outlined">send</span> Envoyer</button></div></div>';
  document.body.appendChild(mod);
  document.getElementById('arSend').onclick = async function(){
    var subject = document.getElementById('arSubject').value.trim();
    var message = document.getElementById('arMsg').value.trim();
    if (!message) { toast('Message vide', 'error'); return; }
    this.disabled = true; this.textContent = 'Envoi…';
    try { var r = await api('/api/admin/appointments/' + id + '/remind', { method: 'POST', body: { subject: subject, message: message } }); toast(r.message || 'Envoyé ✓', 'success'); document.getElementById('apptRemindModal').remove(); loadAppointments(APPT_STATUS); }
    catch(e) { toast(e.message || 'Erreur', 'error'); this.disabled = false; this.textContent = 'Envoyer'; }
  };
}

// --- Vue Liste / Calendrier ---
var APPT_VIEW = 'list', apptCal = null;
function setApptView(v) {
  APPT_VIEW = v;
  document.getElementById('apptList').style.display = v === 'cal' ? 'none' : '';
  document.getElementById('apptCalendar').style.display = v === 'cal' ? '' : 'none';
  document.getElementById('apptViewList').classList.toggle('is-active', v !== 'cal');
  document.getElementById('apptViewCal').classList.toggle('is-active', v === 'cal');
  if (v === 'cal') renderApptCalendar();
}
var APPT_COLORS = { demande: '#fbbf24', confirme: '#4ade80', effectue: '#60a5fa', annule: '#6b7280', no_show: '#f87171' };
function renderApptCalendar() {
  var el = document.getElementById('apptCalendar');
  if (typeof FullCalendar === 'undefined') { el.innerHTML = '<div class="empty">Calendrier indisponible (rechargez la page).</div>'; return; }
  var events = APPTS.filter(function(a){ return a.preferredDate; }).map(function(a){
    var hasTime = !!a.preferredTime;
    return { id: a._id, title: a.name + (a.preferredTime ? ' · ' + a.preferredTime : ''), start: a.preferredDate + (hasTime ? 'T' + a.preferredTime + ':00' : ''), allDay: !hasTime, backgroundColor: APPT_COLORS[a.status] || '#FF5500', borderColor: APPT_COLORS[a.status] || '#FF5500' };
  });
  if (apptCal) { apptCal.removeAllEvents(); events.forEach(function(e){ apptCal.addEvent(e); }); apptCal.render(); return; }
  apptCal = new FullCalendar.Calendar(el, {
    initialView: 'dayGridMonth', locale: 'fr', firstDay: 1, height: 'auto',
    headerToolbar: { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek' },
    buttonText: { today: "Aujourd'hui", month: 'Mois', week: 'Semaine' },
    eventDisplay: 'block', displayEventTime: true,
    eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
    editable: true, eventStartEditable: true, eventDurationEditable: false, events: events,
    eventDrop: async function(info) {
      var d = info.event.start; var ds = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
      var ts = info.event.allDay ? '' : (String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'));
      try { await api('/api/admin/appointments/' + info.event.id, { method: 'PATCH', body: { preferredDate: ds, preferredTime: ts } }); toast('Rendez-vous déplacé au ' + ds + (ts ? ' à ' + ts : '') + ' ✓', 'success'); var a = APPTS.find(function(x){return x._id===info.event.id;}); if (a){ a.preferredDate=ds; a.preferredTime=ts; } }
      catch(e) { toast(e.message || 'Erreur', 'error'); info.revert(); }
    },
    eventClick: function(info) { openApptEditor(info.event.id); }
  });
  apptCal.render();
}
// Éditeur de RDV (date, heure, canal, statut) — utilisé depuis le calendrier et la liste
function openApptEditor(id) {
  var a = APPTS.find(function(x){ return x._id === id; }); if (!a) return;
  var old = document.getElementById('apptEditModal'); if (old) old.remove();
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:.6rem .8rem;border-radius:var(--r-sm);font-size:.9rem;';
  var lbl = 'display:block;font-size:.78rem;font-weight:600;margin:.9rem 0 .35rem;color:var(--text-muted);font-family:var(--font-ui);';
  function opt(v,l,cur){ return '<option value="'+v+'"'+(cur===v?' selected':'')+'>'+l+'</option>'; }
  var times = ['','09:00','10:00','11:00','12:00','14:00','15:00','16:00','17:00'].map(function(v){ return '<option'+(v===a.preferredTime?' selected':'')+'>'+(v||'Indifférent')+'</option>'; }).join('');
  var mod = document.createElement('div'); mod.id='apptEditModal';
  mod.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.75);backdrop-filter:blur(6px);z-index:9999;display:flex;align-items:flex-start;justify-content:center;padding:1.5rem 1rem;overflow:auto;';
  mod.innerHTML='<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:32rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.3rem;"><div style="font-family:var(--font-display);font-weight:800;font-size:1.15rem;">Rendez-vous — ' + escape(a.name) + '</div>' +
    '<button onclick="document.getElementById(\'apptEditModal\').remove()" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    '<div style="font-size:.8rem;color:var(--text-muted);margin-bottom:.4rem;">' + escape(a.email) + (a.phone?' · '+escape(a.phone):'') + '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.7rem;">' +
      '<div><label style="'+lbl+'">Date</label><input id="aeDate" type="date" style="'+inp+'" value="'+escape(a.preferredDate||'')+'"></div>' +
      '<div><label style="'+lbl+'">Heure</label><select id="aeTime" style="'+inp+'">'+times+'</select></div>' +
    '</div>' +
    '<label style="'+lbl+'">Statut</label><select id="aeStatus" style="'+inp+'">'+opt('demande','Nouveau',a.status)+opt('confirme','Confirmé',a.status)+opt('effectue','Effectué',a.status)+opt('annule','Annulé',a.status)+opt('no_show','Absent',a.status)+'</select>' +
    '<label style="'+lbl+'">Notes internes</label><textarea id="aeNotes" rows="2" style="'+inp+'resize:vertical;font-family:inherit;">'+escape(a.internalNotes||'')+'</textarea>' +
    '<div style="display:flex;gap:.5rem;justify-content:space-between;align-items:center;margin-top:1.3rem;">' +
      '<button class="btn btn--ghost btn--sm" onclick="document.getElementById(\'apptEditModal\').remove();openApptReminder(\''+a._id+'\')"><span class="material-symbols-outlined">send</span> Rappel</button>' +
      '<div class="row"><button class="btn btn--ghost btn--sm" onclick="document.getElementById(\'apptEditModal\').remove()">Fermer</button><button class="btn btn--sm" id="aeSave">Enregistrer</button></div>' +
    '</div></div>';
  document.body.appendChild(mod);
  document.getElementById('aeSave').onclick = async function(){
    var t = document.getElementById('aeTime').value; if (t==='Indifférent') t='';
    var body = { preferredDate: document.getElementById('aeDate').value, preferredTime: t, status: document.getElementById('aeStatus').value, internalNotes: document.getElementById('aeNotes').value };
    try { await api('/api/admin/appointments/'+id, { method:'PATCH', body: body }); toast('Rendez-vous mis à jour ✓','success'); document.getElementById('apptEditModal').remove(); loadAppointments(APPT_STATUS); if (APPT_VIEW==='cal') setTimeout(renderApptCalendar, 100); }
    catch(e){ toast(e.message||'Erreur','error'); }
  };
}


// ============= CLIENT MODAL LOGIC =============
function showClientModal(returnToQuote) {
  document.getElementById('cmName').value = '';
  document.getElementById('cmEmail').value = '';
  document.getElementById('cmPhone').value = '';
  document.getElementById('cmCompany').value = '';
  document.getElementById('cmStage').value = returnToQuote || CURRENT_VIEW === 'leads' ? 'prospect' : 'client';
  document.getElementById('cmMsg').innerHTML = '';
  document.getElementById('cmTitle').textContent = returnToQuote ? 'Ajouter un client pour le devis' : CURRENT_VIEW === 'leads' ? 'Ajouter un prospect' : 'Ajouter un client';
  document.getElementById('clientModal').style.display = 'flex';
  document.getElementById('clientModal').dataset.returnTo = returnToQuote ? 'quote' : 'list';
}

function hideClientModal() { document.getElementById('clientModal').style.display = 'none'; }

async function saveClient() {
  const name = document.getElementById('cmName').value.trim();
  const email = document.getElementById('cmEmail').value.trim();
  const phone = document.getElementById('cmPhone').value.trim();
  const company = document.getElementById('cmCompany').value.trim();
  const stage = document.getElementById('cmStage').value;
  const msg = document.getElementById('cmMsg');
  if (!name || name.length < 2) { msg.innerHTML = '<div style="color:var(--danger);font-size:0.85rem;">Nom requis.</div>'; return; }
  if (!email || !email.includes('@')) { msg.innerHTML = '<div style="color:var(--danger);font-size:0.85rem;">E-mail invalide.</div>'; return; }
  msg.innerHTML = '<div style="color:var(--info);">Création...</div>';
  try {
    // Créé un Lead via endpoint admin (utilise POST direct sur /api/admin/leads-create)
    const data = await api('/api/admin/leads-create', { method: 'POST', body: JSON.stringify({ name, email, phone, company, stage, status: stage === 'client' ? 'converti' : 'nouveau' }) });
    toast('Fiche créée', 'success');
    const isQuote = document.getElementById('clientModal').dataset.returnTo === 'quote';
    hideClientModal();
    if (isQuote) {
      // Re-load selector with new client selected
      loadLeadsIntoSelector(data.lead._id);
    } else {
      reloadView();
    }
  } catch(e) {
    msg.innerHTML = '<div style="color:var(--danger);font-size:0.85rem;">Erreur : ' + (e.message || 'API') + '</div>';
  }
}

// Bind modals
document.addEventListener('DOMContentLoaded', function() {
  // Quote modal
  document.getElementById('qmClose')?.addEventListener('click', hideQuoteModal);
  document.getElementById('qmCancel')?.addEventListener('click', hideQuoteModal);
  document.getElementById('qmAddItem')?.addEventListener('click', () => addQuoteLine());
  document.getElementById('qmTva')?.addEventListener('input', updateQuoteTotals);
  document.getElementById('qmDiscount')?.addEventListener('input', updateQuoteTotals);
  document.getElementById('qmCurrency')?.addEventListener('change', updateQuoteTotals);
  document.getElementById('qmSave')?.addEventListener('click', () => saveQuote(false));
  document.getElementById('qmSend')?.addEventListener('click', () => saveQuote(true));
  document.getElementById('qmNewClient')?.addEventListener('click', () => showClientModal(true));
  document.getElementById('qmClient')?.addEventListener('change', function() {
    const opt = this.selectedOptions[0];
    const info = document.getElementById('qmClientInfo');
    if (opt && opt.value) {
      const phone = opt.dataset.phone;
      info.innerHTML = 'E-mail&nbsp;: <strong>' + escape(opt.dataset.email) + '</strong>' + (phone ? ' &middot; Tél.&nbsp;: <strong>' + escape(phone) + '</strong>' : '') + (opt.dataset.company ? ' &middot; ' + escape(opt.dataset.company) : '');
    } else info.innerHTML = '';
  });
  document.querySelector('#quoteModal').addEventListener('click', e => { if (e.target.id === 'quoteModal') hideQuoteModal(); });

  // Invoice modal
  document.getElementById('imClose')?.addEventListener('click', hideInvoiceModal);
  document.getElementById('imCancel')?.addEventListener('click', hideInvoiceModal);
  document.getElementById('imAddItem')?.addEventListener('click', () => addInvoiceLine());
  document.getElementById('imTva')?.addEventListener('input', updateInvoiceTotals);
  document.getElementById('imDiscount')?.addEventListener('input', updateInvoiceTotals);
  document.getElementById('imCurrency')?.addEventListener('change', updateInvoiceTotals);
  document.getElementById('imSave')?.addEventListener('click', () => saveInvoice(false));
  document.getElementById('imSend')?.addEventListener('click', () => saveInvoice(true));
  document.getElementById('imClient')?.addEventListener('change', function() {
    const opt = this.selectedOptions[0];
    const info = document.getElementById('imClientInfo');
    if (opt && opt.value) {
      const phone = opt.dataset.phone;
      info.innerHTML = 'E-mail&nbsp;: <strong>' + escape(opt.dataset.email) + '</strong>' + (phone ? ' &middot; Tél.&nbsp;: <strong>' + escape(phone) + '</strong>' : '') + (opt.dataset.company ? ' &middot; ' + escape(opt.dataset.company) : '');
    } else info.innerHTML = '';
  });
  document.querySelector('#invoiceModal').addEventListener('click', e => { if (e.target.id === 'invoiceModal') hideInvoiceModal(); });
  document.getElementById('cpExport')?.addEventListener('click', function(){
    var p = (document.getElementById('cpPeriode')||{}).value || '';
    window.open('/api/admin/comptabilite/export' + (p ? '?periode=' + p : ''), '_blank');
  });
  document.querySelectorAll('#rcOnglets button').forEach(function(b){
    b.addEventListener('click', function(){
      RC_ONGLET = b.dataset.o;
      document.querySelectorAll('#rcOnglets button').forEach(function(x){ x.classList.toggle('is-active', x === b); });
      loadRecrutement();
    });
  });
  document.querySelectorAll('#csFilters button').forEach(function(b){
    b.addEventListener('click', function(){
      CS_FILTER = b.dataset.q || '';
      document.querySelectorAll('#csFilters button').forEach(function(x){ x.setAttribute('aria-pressed', x === b); });
      loadChatSessions();
    });
  });

  // Client modal
  document.getElementById('cmClose')?.addEventListener('click', hideClientModal);
  document.getElementById('cmCancel')?.addEventListener('click', hideClientModal);
  document.getElementById('cmSave')?.addEventListener('click', saveClient);
  document.querySelector('#clientModal').addEventListener('click', e => { if (e.target.id === 'clientModal') hideClientModal(); });

});


