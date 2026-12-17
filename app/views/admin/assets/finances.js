// ============ QUOTES ============
var QUOTES_CACHE = {};
async function loadQuotes() {
  document.getElementById('qTbody').innerHTML = '<tr><td colspan="7" class="empty">Chargement…</td></tr>';
  try {
    const data = await api('/api/admin/quotes');
    const quotes = data.quotes || [];
    const st = data.stats || { total: quotes.length, byStatus: {}, acceptedByCurrency: {}, acceptanceRate: 0 };
    QUOTES_CACHE = {};
    quotes.forEach(q => { QUOTES_CACHE[q._id] = q; });

    // KPI calculés côté serveur sur TOUS les devis (pas la liste plafonnée), par devise.
    document.getElementById('qKpis').innerHTML =
      kpiCard('request_quote', '', st.total, 'Total devis') +
      kpiCard('check_circle', 'kpi__icon--success', (st.byStatus && st.byStatus.accepte) || 0, 'Acceptés') +
      kpiParDevise(st.acceptedByCurrency, 'payments', '', 'CA devis acceptés') +
      kpiCard('percent', 'kpi__icon--info', fmtPct(st.acceptanceRate), 'Taux d’acceptation');

    const tbody = document.getElementById('qTbody');
    if (!quotes.length) { tbody.innerHTML = '<tr><td colspan="7" class="empty">Aucun devis. Cliquez sur « Nouveau devis » pour commencer.</td></tr>'; return; }
    tbody.innerHTML = quotes.map(q => {
      const lab = QUOTE_LABELS[q.status] || ['—', ''];
      const f = q.facturation || {};
      const liees = q.invoices || [];
      const facturesHtml = liees.map(i => {
        const annulee = i.status === 'annulee';
        return '<a href="/facture/' + escape(i.publicToken) + '" target="_blank" rel="noopener" title="' + escape((INVOICE_KIND_LABELS[i.kind] || '') + ' · ' + (INVOICE_LABELS[i.status] || ['—'])[0]) + '" style="display:inline-block;margin:.25rem .4rem 0 0;font-family:monospace;font-size:.72rem;color:' + (annulee ? 'var(--text-faint)' : 'var(--accent)') + ';' + (annulee ? 'text-decoration:line-through;' : '') + '">' + escape(i.reference) + (i.kind && i.kind !== 'totale' ? ' (' + (INVOICE_KIND_LABELS[i.kind] || '').toLowerCase() + ')' : '') + '</a>';
      }).join('');
      const envoyable = ['brouillon', 'envoye', 'consulte'].indexOf(q.status) >= 0;
      const modifiable = ['brouillon', 'envoye', 'consulte', 'expire'].indexOf(q.status) >= 0;
      const actives = liees.some(i => i.status !== 'annulee');
      const annulable = ['refuse', 'annule'].indexOf(q.status) < 0 && !actives;
      const facturable = q.status === 'accepte' && (f.peutTotale || f.peutAcompte || f.peutSolde);
      return '<tr>' +
        '<td style="font-family:monospace;font-size:0.82rem;color:var(--accent);">' + escape(q.reference) + '</td>' +
        '<td style="font-size:0.82rem;color:var(--text-muted);">' + new Date(q.createdAt).toLocaleDateString('fr-FR') + '</td>' +
        '<td style="font-size:0.85rem;font-weight:600;">' + escape(q.clientName) + '</td>' +
        '<td style="font-size:0.85rem;color:var(--text-muted);">' + escape(q.title) + (facturesHtml ? '<div>' + facturesHtml + '</div>' : '') + '</td>' +
        '<td style="font-size:0.88rem;font-weight:700;white-space:nowrap;">' + moneyFmt(q.total, q.currency) + '</td>' +
        '<td><span class="badge ' + lab[1] + '">' + lab[0] + '</span>' + (q.status === 'accepte' && f.complete ? '<div style="font-size:.7rem;color:var(--success);margin-top:.3rem;">Facturé</div>' : '') + '</td>' +
        '<td class="cell-actions">' +
          (q.status === 'brouillon' ? '<button onclick="sendQuote(\'' + q._id + '\')" class="btn btn--sm" title="Envoyer par e-mail"><span class="material-symbols-outlined">mail</span></button>' : '') +
          (envoyable ? '<button onclick="sendQuoteWhatsApp(\'' + q._id + '\')" class="btn btn--sm btn--whatsapp" title="Envoyer sur WhatsApp"><span class="material-symbols-outlined">chat</span></button>' : '') +
          '<a href="/devis/' + escape(q.publicSlug || q.publicToken) + '" target="_blank" class="btn btn--ghost btn--sm" title="Voir le devis public"><span class="material-symbols-outlined">visibility</span></a>' +
          '<button onclick="copyQuoteLink(\'' + escape(q.publicSlug || q.publicToken) + '\')" class="btn btn--ghost btn--sm" title="Copier le lien"><span class="material-symbols-outlined">link</span></button>' +
          (modifiable ? '<button onclick="editQuote(\'' + q._id + '\')" class="btn btn--ghost btn--sm" title="Modifier le devis"><span class="material-symbols-outlined">edit</span></button>' : '') +
          (facturable ? '<button onclick="invoiceFromQuote(\'' + q._id + '\')" class="btn btn--ghost btn--sm t-accent" title="Créer la facture"><span class="material-symbols-outlined">receipt_long</span></button>' : '') +
          (annulable ? '<button onclick="cancelQuote(\'' + q._id + '\')" class="btn btn--ghost btn--sm" title="Annuler le devis"><span class="material-symbols-outlined">block</span></button>' : '') +
          (!liees.length ? '<button onclick="deleteQuote(\'' + q._id + '\')" class="btn btn--ghost btn--sm btn--danger" title="Supprimer"><span class="material-symbols-outlined">delete</span></button>' : '') +
        '</td>' +
        '</tr>';
    }).join('');
  } catch(e) {
    console.error(e);
    errorState('qTbody', 7, 'Erreur de chargement des devis : ' + (e.message || 'API indisponible'));
    toast('Erreur de chargement des devis', 'error');
  }
}

async function sendQuote(id) {
  if (!confirm('Envoyer ce devis par e-mail au client ?')) return;
  try {
    await api('/api/admin/quotes/' + id + '/send', { method: 'POST', body: '{}' });
    toast('Devis envoyé au client', 'success');
    loadQuotes();
  } catch(e) { toast('Erreur d’envoi : ' + (e.message || ''), 'error'); }
}

async function copyQuoteLink(token) {
  const url = window.location.origin + '/devis/' + token;
  try { await navigator.clipboard.writeText(url); toast('Lien copié : ' + url, 'success'); }
  catch(e) { toast('Copie impossible, copiez manuellement : ' + url, 'error'); }
}

async function deleteQuote(id) {
  const q = QUOTES_CACHE[id] || {};
  const reference = q.reference || '';
  // Un devis déjà envoyé/accepté est un document commercial : double confirmation.
  const sensible = q.status && q.status !== 'brouillon';
  const msg = sensible
    ? 'Ce devis (' + reference + ') a le statut « ' + ((QUOTE_LABELS[q.status] || ['—'])[0]) + ' ».\n\nLe supprimer est DÉFINITIF et casse le lien public déjà transmis au client. Préférez « Annuler ».\n\nConfirmer la suppression ?'
    : 'Supprimer le brouillon ' + reference + ' ?';
  if (!confirm(msg)) return;
  try {
    await api('/api/admin/quotes/' + id, { method: 'DELETE' });
    toast('Devis supprimé', 'success');
    loadQuotes();
  } catch(e) { toast('Erreur de suppression : ' + (e.message || ''), 'error'); }
}

async function cancelQuote(id) {
  const q = QUOTES_CACHE[id] || {};
  if (!confirm('Annuler le devis ' + (q.reference || '') + ' ?\n\nLe client ne pourra plus l’accepter. Le devis reste visible dans l’historique avec le statut « Annulé ».')) return;
  try {
    await api('/api/admin/quotes/' + id + '/cancel', { method: 'POST', body: '{}' });
    toast('Devis annulé', 'success');
    loadQuotes();
  } catch(e) { toast('Erreur : ' + (e.message || ''), 'error'); }
}

async function editQuote(id) {
  try {
    const q = await api('/api/admin/quotes/' + id);
    if (typeof showQuoteModal === 'function') showQuoteModal(String(q.leadId || ''), q);
  } catch(e) { toast('Erreur : ' + (e.message || ''), 'error'); }
}

// Facturation d'un devis accepté : totale, acompte (X % du devis) ou solde.
function invoiceFromQuote(quoteId) {
  const q = QUOTES_CACHE[quoteId];
  if (!q) { toast('Devis introuvable, actualisez la liste.', 'error'); return; }
  const f = q.facturation || {};
  const opts = [];
  if (f.peutSolde) opts.push({ v: 'solde', t: 'Facture de solde (reste environ ' + moneyFmt((q.total || 0) - (f.montantAcomptes || 0), q.currency) + ')' });
  if (f.peutTotale) opts.push({ v: 'totale', t: 'Facture totale (' + moneyFmt(q.total, q.currency) + ')' });
  if (f.peutAcompte) opts.push({ v: 'acompte', t: 'Facture d’acompte' });
  if (!opts.length) { toast('Ce devis est déjà entièrement facturé.', 'error'); return; }
  showFormModal('Facturer le devis ' + q.reference, [
    { id: 'kind', label: 'Type de facture', type: 'select', options: opts, value: opts[0].v },
    { id: 'depositPercent', label: 'Acompte (%) — pour une facture d’acompte uniquement', type: 'number', step: '0.5', value: q.depositPercent != null ? q.depositPercent : 30 },
  ], async function (vals) {
    const body = { quoteId: quoteId, kind: vals.kind };
    if (vals.kind === 'acompte') body.depositPercent = vals.depositPercent;
    await api('/api/admin/invoices', { method: 'POST', body: JSON.stringify(body) });
    toast('Facture créée en brouillon', 'success');
    setView('invoices');
    setTimeout(loadInvoices, 200);
  });
}

// Ouvre le modal devis complet (defini plus bas, scope global). Remplace l'ancien prompt().
function openNewQuoteModal(preLeadId) {
  if (typeof showQuoteModal === 'function') {
    showQuoteModal(typeof preLeadId === 'string' ? preLeadId : undefined);
  } else {
    toast('Fenêtre de devis indisponible, rechargez la page', 'error');
  }
}

// ============ COMPTABILITÉ ============
var CP_CATS = { outils:'Outils & logiciels', sous_traitance:'Sous-traitance', salaires:'Salaires', marketing:'Marketing',
  hebergement:'Hébergement', materiel:'Matériel', deplacement:'Déplacement', banque:'Frais bancaires', impots:'Impôts & taxes', autre:'Autre' };

function cpMontant(v, d) { return moneyFmt(v, d || 'EUR'); }
function cpDate(d) { if (!d) return '—'; var x = new Date(d); return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('fr-FR'); }

function cpRemplirPeriodes() {
  var sel = document.getElementById('cpPeriode');
  if (!sel || sel.options.length) return;
  var now = new Date(), opts = ['<option value="">Depuis le début</option>'];
  opts.push('<option value="' + now.getFullYear() + '">Année ' + now.getFullYear() + '</option>');
  for (var i = 0; i < 12; i++) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    var v = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    opts.push('<option value="' + v + '">' + d.toLocaleDateString('fr-FR',{month:'long',year:'numeric'}) + '</option>');
  }
  sel.innerHTML = opts.join('');
  sel.onchange = loadComptabilite;
}

async function loadComptabilite() {
  cpRemplirPeriodes();
  var box = document.getElementById('cpContenu');
  var per = (document.getElementById('cpPeriode') || {}).value || '';
  var depBox = document.getElementById('cpDepContenu');
  box.innerHTML = '<div class="empty">Chargement…</div>';
  if (depBox) depBox.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    var c = await api('/api/admin/comptabilite' + (per ? '?periode=' + per : ''));
    // parDevise : { XOF: { ca, charges, resultat, creances, pipeline, marge } } — jamais additionné entre devises.
    var pd = {};
    Object.keys(c.parDevise || {}).forEach(function(d){
      var v = c.parDevise[d] || {};
      pd[d] = { ca: Number(v.ca) || 0, charges: Number(v.charges) || 0, resultat: Number(v.resultat) || 0, creances: Number(v.creances) || 0, pipeline: Number(v.pipeline) || 0, marge: Number(v.marge) || 0 };
    });
    var aucunMouvement = !Object.keys(pd).length;
    if (aucunMouvement) pd.EUR = { ca: 0, charges: 0, resultat: 0, creances: 0, pipeline: 0, marge: 0 };
    var devises = Object.keys(pd).sort();
    var html = aucunMouvement ? '<p class="hint" style="margin:0 0 .8rem;">Aucun mouvement sur cette période.</p>' : '', dep = '';

    devises.forEach(function(d){
      var v = pd[d];
      html += (devises.length > 1 ? '<h2 class="section-title">' + escape(d) + '</h2>' : '')
        + '<div class="kpi-grid">'
        + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--success"><span class="material-symbols-outlined">trending_up</span></div></div><div class="kpi__value">' + cpMontant(v.ca,d) + '</div><div class="kpi__label">Chiffre d’affaires encaissé</div></div>'
        + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--warning"><span class="material-symbols-outlined">trending_down</span></div></div><div class="kpi__value">' + cpMontant(v.charges,d) + '</div><div class="kpi__label">Charges</div></div>'
        + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">savings</span></div></div><div class="kpi__value" style="color:' + (v.resultat>=0?'var(--success)':'var(--danger)') + ';">' + cpMontant(v.resultat,d) + '</div><div class="kpi__label">Résultat · ' + fmtPct(v.marge) + ' de marge</div></div>'
        + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--info"><span class="material-symbols-outlined">schedule</span></div></div><div class="kpi__value">' + cpMontant(v.creances,d) + '</div><div class="kpi__label">Créances à recouvrer</div></div>'
        + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">target</span></div></div><div class="kpi__value">' + cpMontant(v.pipeline,d) + '</div><div class="kpi__label">Pipeline (devis acceptés non facturés)</div></div>'
        + '</div>';
    });

    // Avertissement seulement si AUCUNE devise ne porte de charge.
    var aucuneCharge = devises.every(function(d){ return !pd[d].charges; });
    if (aucuneCharge) {
      html += '<div class="card card--warning" style="margin-bottom:var(--section);"><div style="display:flex;gap:.6rem;align-items:flex-start;">'
        + '<span class="material-symbols-outlined" style="color:var(--warning);">info</span>'
        + '<div style="font-size:.88rem;line-height:1.6;color:var(--text-muted);"><strong style="color:var(--text);">Aucune charge saisie :</strong> le résultat est surévalué.</div></div></div>';
    }

    // Évolution mensuelle : une série (un graphique) par devise.
    var evo = c.evolution || {};
    Object.keys(evo).forEach(function(dev){
      var serie = evo[dev] || [];
      if (!serie.length) return;
      var max = Math.max.apply(null, serie.map(function(m){ return Math.max(m.ca, m.charges); })) || 1;
      html += '<div class="card" style="margin-bottom:var(--section);"><div class="card__header"><div><div class="card__title">12 mois, ' + escape(dev) + '</div></div></div>'
        + '<div style="display:flex;align-items:flex-end;gap:.5rem;height:150px;padding:1rem .3rem 0;overflow-x:auto;">'
        + serie.map(function(m){
            return '<div style="flex:1;min-width:38px;display:flex;flex-direction:column;align-items:center;gap:.25rem;">'
              + '<div style="display:flex;gap:2px;align-items:flex-end;height:110px;">'
              + '<div title="Chiffre d’affaires : ' + escape(cpMontant(m.ca, dev)) + '" style="width:12px;background:var(--success);border-radius:3px 3px 0 0;height:' + Math.max(2,(m.ca/max)*110) + 'px;"></div>'
              + '<div title="Charges : ' + escape(cpMontant(m.charges, dev)) + '" style="width:12px;background:var(--warning);border-radius:3px 3px 0 0;height:' + Math.max(2,(m.charges/max)*110) + 'px;"></div>'
              + '</div><span style="font-size:.62rem;color:var(--text-faint);">' + m.mois.slice(5) + '/' + m.mois.slice(2,4) + '</span></div>';
          }).join('')
        + '</div><div style="display:flex;gap:1.2rem;font-size:.75rem;color:var(--text-muted);padding:.6rem .3rem 0;">'
        + '<span><i style="display:inline-block;width:9px;height:9px;background:var(--success);border-radius:2px;"></i> Chiffre d’affaires</span>'
        + '<span><i style="display:inline-block;width:9px;height:9px;background:var(--warning);border-radius:2px;"></i> Charges</span></div></div>';
    });

    // Charges par poste et par devise
    var cats = Object.keys(c.chargesParCategorie || {});
    if (cats.length) {
      dep += '<div class="card" style="margin-bottom:var(--section);"><div class="card__header"><div><div class="card__title">Répartition des charges</div></div></div><div style="display:grid;gap:.5rem;">'
        + cats.sort(function(a,b){
            var A = c.chargesParCategorie[a], B = c.chargesParCategorie[b];
            return A.devise === B.devise ? B.montant - A.montant : (A.devise < B.devise ? -1 : 1);
          }).map(function(k){
            var v = c.chargesParCategorie[k];
            return '<div class="list-row">'
              + '<span style="font-size:.88rem;">' + escape(CP_CATS[v.categorie]||v.categorie) + ' <span style="color:var(--text-faint);font-size:.78rem;">(' + v.nombre + ')</span></span>'
              + '<strong style="font-size:.9rem;">' + cpMontant(v.montant, v.devise) + '</strong></div>';
          }).join('') + '</div></div>';
    }

    // Créances (reste à payer de chaque facture)
    if (c.creances && c.creances.length) {
      html += '<div class="card" style="margin-bottom:var(--section);"><div class="card__header"><div><div class="card__title">Créances à recouvrer</div></div></div><div class="table-scroll"><table class="table">'
        + '<thead><tr><th>Référence</th><th>Client</th><th>Échéance</th><th style="text-align:right;">Reste à payer</th></tr></thead><tbody>'
        + c.creances.map(function(x){
            return '<tr><td style="font-family:monospace;font-size:.8rem;color:var(--accent);">' + escape(x.ref) + '</td>'
              + '<td style="font-size:.85rem;">' + escape(x.client) + '</td>'
              + '<td style="font-size:.82rem;color:' + (x.retard>0?'var(--danger)':'var(--text-muted)') + ';">' + cpDate(x.echeance) + (x.retard>0?' · +'+x.retard+' j':'') + '</td>'
              + '<td style="text-align:right;font-weight:700;font-size:.88rem;">' + cpMontant(x.montant,x.devise)
              + (x.total != null && x.total !== x.montant ? '<div style="font-weight:400;font-size:.72rem;color:var(--text-faint);">sur ' + cpMontant(x.total, x.devise) + '</div>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div></div>';
    }

    // Dernières charges
    dep += '<div class="card"><div class="card__header"><div><div class="card__title">Charges enregistrées</div></div></div>';
    if (!c.depenses || !c.depenses.length) {
      dep += '<div class="empty">Aucune charge sur cette période.</div>';
    } else {
      dep += '<div style="display:grid;gap:.5rem;">' + c.depenses.map(function(x){
        return '<div class="list-row">'
          + '<div><div style="font-size:.9rem;font-weight:600;">' + escape(x.libelle) + (x.recurrente?' <span class="badge badge--info badge--xs">récurrente</span>':'') + '</div>'
          + '<div style="font-size:.75rem;color:var(--text-faint);">' + escape(CP_CATS[x.categorie]||x.categorie) + ' · ' + cpDate(x.le) + (x.fournisseur?' · '+escape(x.fournisseur):'') + '</div></div>'
          + '<div style="display:flex;align-items:center;gap:.6rem;"><strong style="font-size:.9rem;color:var(--warning);">− ' + cpMontant(x.montant,x.devise) + '</strong>'
          + (x.id ? '<button type="button" class="btn btn--ghost btn--sm btn--danger" title="Supprimer cette charge" data-dep-id="' + escape(x.id) + '" data-dep-lib="' + escape(x.libelle) + '" onclick="cpSupprimerCharge(this.dataset.depId, this.dataset.depLib)"><span class="material-symbols-outlined">delete</span></button>' : '')
          + '</div></div>';
      }).join('') + '</div>';
    }
    dep += '</div>';
    box.innerHTML = html;
    if (depBox) {
      var totCharges = {};
      devises.forEach(function(d){ totCharges[d] = pd[d].charges; });
      depBox.innerHTML = '<div class="kpi-grid">' + kpiParDevise(totCharges, 'shopping_bag', 'kpi__icon--warning', 'Charges de la période') + '</div>' + dep;
    }
  } catch(e) {
    box.innerHTML = '<div class="card"><div class="empty empty--error" role="alert">Impossible de charger la comptabilité : ' + escape((e&&e.message)||'erreur inconnue') + '</div></div>';
    if (depBox) depBox.innerHTML = '<div class="card"><div class="empty empty--error" role="alert">Impossible de charger les dépenses : ' + escape((e&&e.message)||'erreur inconnue') + '</div></div>';
  }
}

function cpSaisirCharge() {
  showFormModal('Saisir une charge', [
    { id:'label', label:'Libellé', required:true, placeholder:'Abonnement Vercel Pro' },
    { id:'amount', label:'Montant', type:'number', required:true, step:'0.01' },
    { id:'category', label:'Poste', type:'select', options:Object.keys(CP_CATS).map(function(k){return {v:k,t:CP_CATS[k]};}) },
    { id:'currency', label:'Devise', type:'select', options:['EUR','USD','CAD','XOF','XAF','MAD','TND','GNF','CHF'].map(function(x){return {v:x,t:x};}) },
    { id:'supplier', label:'Fournisseur', placeholder:'Optionnel' },
    { id:'date', label:'Date de l’opération', type:'date' },
    { id:'recurring', label:'Charge récurrente (chaque mois)', type:'checkbox' },
  ], async function(vals){
    await api('/api/admin/depenses', { method:'POST', body: JSON.stringify(vals) });
    toast('Charge enregistrée', 'success');
    loadComptabilite();
  });
}

async function cpSupprimerCharge(id, libelle) {
  if (!confirm('Supprimer la charge « ' + (libelle || '') + ' » ? Cette action est définitive.')) return;
  try {
    await api('/api/admin/depenses/' + id, { method: 'DELETE' });
    toast('Charge supprimée', 'success');
    loadComptabilite();
  } catch(e) { toast('Erreur de suppression : ' + (e.message || ''), 'error'); }
}

// Petit formulaire modal générique, réutilisé par la comptabilité, la facturation et le recrutement.
// Chaque champ accepte une valeur initiale facultative (c.value).
function showFormModal(titre, champs, onValider) {
  var old = document.getElementById('formModal'); if (old) old.remove();
  var m = document.createElement('div');
  m.id = 'formModal';
  m.className = 'modal';
  var inputs = champs.map(function(c){
    var base = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:.6rem .8rem;border-radius:var(--r-sm);font-family:inherit;font-size:.9rem;';
    var val = c.value == null ? '' : String(c.value);
    if (c.type === 'checkbox') return '<label style="display:flex;gap:.5rem;align-items:center;font-size:.85rem;margin-bottom:.9rem;"><input type="checkbox" id="fm_'+c.id+'"'+(c.value?' checked':'')+'> '+escape(c.label)+'</label>';
    if (c.type === 'select') return '<label for="fm_'+c.id+'" class="field-label">'+escape(c.label)+'</label>'
      + '<select id="fm_'+c.id+'" style="'+base+'margin-bottom:.9rem;">'+c.options.map(function(o){return '<option value="'+escape(o.v)+'"'+(String(o.v)===val?' selected':'')+'>'+escape(o.t)+'</option>';}).join('')+'</select>';
    if (c.type === 'textarea') return '<label for="fm_'+c.id+'" class="field-label">'+escape(c.label)+'</label>'
      + '<textarea id="fm_'+c.id+'" rows="3" placeholder="'+escape(c.placeholder||'')+'" style="'+base+'margin-bottom:.9rem;resize:vertical;">'+escape(val)+'</textarea>';
    return '<label for="fm_'+c.id+'" class="field-label">'+escape(c.label)+(c.required?' *':'')+'</label>'
      + '<input id="fm_'+c.id+'" type="'+(c.type||'text')+'"'+(c.step?' step="'+c.step+'"':'')+' value="'+escape(val)+'" placeholder="'+escape(c.placeholder||'')+'" style="'+base+'margin-bottom:.9rem;">';
  }).join('');
  m.innerHTML = '<div role="dialog" aria-modal="true" style="background:var(--bg-2);border:1px solid var(--border);border-radius:16px;max-width:32rem;width:100%;max-height:90vh;overflow-y:auto;">'
    + '<div style="padding:1.3rem 1.6rem;border-bottom:1px solid var(--border);font-family:var(--font-display);font-weight:800;font-size:1.1rem;">'+escape(titre)+'</div>'
    + '<div style="padding:1.3rem 1.6rem;">'+inputs+'<div id="fmErr" style="color:var(--danger);font-size:.83rem;margin-bottom:.8rem;display:none;"></div>'
    + '<div class="modal__foot"><button class="btn btn--ghost btn--sm" id="fmNon">Annuler</button><button class="btn btn--sm" id="fmOui">Enregistrer</button></div></div></div>';
  document.body.appendChild(m);
  m.addEventListener('click', function(e){ if (e.target === m) m.remove(); });
  m.querySelector('#fmNon').onclick = function(){ m.remove(); };
  m.querySelector('#fmOui').onclick = async function(){
    var vals = {}, err = m.querySelector('#fmErr'), btn = this;
    for (var i=0;i<champs.length;i++) {
      var c = champs[i], el = m.querySelector('#fm_'+c.id);
      var v = c.type === 'checkbox' ? el.checked : el.value.trim();
      if (c.required && !v) { err.textContent = c.label + ' est requis.'; err.style.display='block'; return; }
      if (c.type === 'number' && v) v = parseFloat(v);
      if (v !== '' && v !== false) vals[c.id] = v;
    }
    btn.disabled = true;
    try { await onValider(vals); m.remove(); }
    catch(e){ err.textContent = (e&&e.message)||'Erreur.'; err.style.display='block'; btn.disabled = false; }
  };
}


// ============ INVOICES ============
var INVOICES_CACHE = {};
async function loadInvoices() {
  document.getElementById('ivTbody').innerHTML = '<tr><td colspan="8" class="empty">Chargement…</td></tr>';
  try {
    const data = await api('/api/admin/invoices');
    const invoices = data.invoices || [];
    const st = data.stats || { total: invoices.length, byStatus: {}, byCurrency: {} };
    INVOICES_CACHE = {};
    invoices.forEach(i => { INVOICES_CACHE[i._id] = i; });

    // KPI serveur sur TOUTES les factures, par devise ; l'encaissé vient des paiements.
    const encaisse = {}, reste = {};
    Object.keys(st.byCurrency || {}).forEach(d => { encaisse[d] = st.byCurrency[d].encaisse; reste[d] = st.byCurrency[d].reste; });
    document.getElementById('ivKpis').innerHTML =
      kpiCard('receipt_long', '', st.total, 'Total factures') +
      kpiCard('check_circle', 'kpi__icon--success', (st.byStatus && st.byStatus.payee) || 0, 'Payées') +
      kpiParDevise(encaisse, 'payments', '', 'CA encaissé') +
      kpiParDevise(reste, 'pending', 'kpi__icon--warning', 'En attente de paiement');

    const tbody = document.getElementById('ivTbody');
    if (!invoices.length) { tbody.innerHTML = '<tr><td colspan="8" class="empty">Aucune facture. Cliquez sur « Nouvelle facture » pour commencer.</td></tr>'; return; }
    tbody.innerHTML = invoices.map(i => {
      const lab = INVOICE_LABELS[i.status] || ['—', ''];
      const paye = Number(i.amountPaid) || 0, du = Number(i.balanceDue) || 0;
      const detailMontant = i.status === 'annulee' ? '' :
        '<div style="font-size:.74rem;font-weight:500;color:var(--text-muted);line-height:1.5;margin-top:.2rem;">Payé : ' + moneyFmt(paye, i.currency) + '<br>Reste à payer : <span style="color:' + (du > 0 ? 'var(--warning)' : 'var(--success)') + ';">' + moneyFmt(du, i.currency) + '</span></div>';
      return '<tr>' +
        '<td style="font-family:monospace;font-size:0.82rem;color:var(--accent);">' + escape(i.reference) + '</td>' +
        '<td style="font-size:0.82rem;color:var(--text-muted);">' + new Date(i.createdAt).toLocaleDateString('fr-FR') + '</td>' +
        '<td style="font-size:0.85rem;font-weight:600;">' + escape(i.clientName) + '</td>' +
        '<td style="font-size:0.85rem;color:var(--text-muted);">' + escape(i.title) + (i.kind && i.kind !== 'totale' ? ' <span class="badge badge--info badge--xs">' + INVOICE_KIND_LABELS[i.kind] + '</span>' : '') + '</td>' +
        '<td style="font-size:0.82rem;color:' + (i.status === 'en_retard' ? 'var(--danger)' : 'var(--text-muted)') + ';">' + (i.dueDate ? new Date(i.dueDate).toLocaleDateString('fr-FR') : '—') + '</td>' +
        '<td style="font-size:0.88rem;font-weight:700;white-space:nowrap;">' + moneyFmt(i.total, i.currency) + detailMontant + '</td>' +
        '<td><span class="badge ' + lab[1] + '">' + lab[0] + '</span></td>' +
        '<td class="cell-actions">' +
          (i.status === 'brouillon' ? '<button onclick="sendInvoice(\'' + i._id + '\')" class="btn btn--sm" title="Envoyer par e-mail"><span class="material-symbols-outlined">mail</span></button>' : '') +
          (i.status !== 'annulee' ? '<button onclick="sendInvoiceWhatsApp(\'' + i._id + '\')" class="btn btn--sm btn--whatsapp" title="Envoyer sur WhatsApp"><span class="material-symbols-outlined">chat</span></button>' : '') +
          '<a href="/facture/' + escape(i.publicToken) + '" target="_blank" class="btn btn--ghost btn--sm" title="Voir la facture publique"><span class="material-symbols-outlined">visibility</span></a>' +
          '<button onclick="copyInvoiceLink(\'' + escape(i.publicToken) + '\')" class="btn btn--ghost btn--sm" title="Copier le lien"><span class="material-symbols-outlined">link</span></button>' +
          (i.status === 'brouillon' ? '<button onclick="editInvoice(\'' + i._id + '\')" class="btn btn--ghost btn--sm" title="Modifier la facture"><span class="material-symbols-outlined">edit</span></button>' : '') +
          (['annulee', 'payee', 'brouillon'].indexOf(i.status) < 0 && du > 0 ? '<button onclick="openPaymentModal(\'' + i._id + '\')" class="btn btn--ghost btn--sm btn--success" title="Enregistrer un paiement"><span class="material-symbols-outlined">payments</span></button>' : '') +
          ((i.payments || []).length ? '<button onclick="showPayments(\'' + i._id + '\')" class="btn btn--ghost btn--sm" title="Historique des paiements"><span class="material-symbols-outlined">history</span></button>' : '') +
          (['annulee', 'brouillon', 'payee'].indexOf(i.status) < 0 ? '<button onclick="cancelInvoice(\'' + i._id + '\')" class="btn btn--ghost btn--sm" title="Annuler la facture"><span class="material-symbols-outlined">block</span></button>' : '') +
          (i.status === 'brouillon' ? '<button onclick="deleteInvoice(\'' + i._id + '\')" class="btn btn--ghost btn--sm btn--danger" title="Supprimer le brouillon"><span class="material-symbols-outlined">delete</span></button>' : '') +
        '</td>' +
        '</tr>';
    }).join('');
  } catch(e) {
    console.error(e);
    errorState('ivTbody', 8, 'Erreur de chargement des factures : ' + (e.message || 'API indisponible'));
    toast('Erreur de chargement des factures', 'error');
  }
}

async function sendInvoice(id) {
  if (!confirm('Envoyer cette facture par e-mail au client ?')) return;
  try {
    await api('/api/admin/invoices/' + id + '/send', { method: 'POST', body: '{}' });
    toast('Facture envoyée au client', 'success');
    loadInvoices();
  } catch(e) { toast('Erreur d’envoi : ' + (e.message || ''), 'error'); }
}

async function copyInvoiceLink(token) {
  const url = window.location.origin + '/facture/' + token;
  try { await navigator.clipboard.writeText(url); toast('Lien copié : ' + url, 'success'); }
  catch(e) { toast('Copie impossible, copiez manuellement : ' + url, 'error'); }
}

// Seul un brouillon peut être supprimé (règle appliquée aussi côté serveur).
async function deleteInvoice(id) {
  const i = INVOICES_CACHE[id] || {};
  if (i.status && i.status !== 'brouillon') { toast('Une facture émise ne peut pas être supprimée : annulez-la.', 'error'); return; }
  if (!confirm('Supprimer le brouillon ' + (i.reference || '') + ' ?')) return;
  try {
    await api('/api/admin/invoices/' + id, { method: 'DELETE' });
    toast('Facture supprimée', 'success');
    loadInvoices();
  } catch(e) { toast('Erreur de suppression : ' + (e.message || ''), 'error'); }
}

async function cancelInvoice(id) {
  const i = INVOICES_CACHE[id] || {};
  if ((i.payments || []).length) { toast('Des paiements sont enregistrés sur cette facture : supprimez-les d’abord (historique des paiements).', 'error'); return; }
  if (!confirm('Annuler la facture ' + (i.reference || '') + ' ?\n\nElle restera dans l’historique avec le statut « Annulée » et ne sera plus due par le client.')) return;
  try {
    await api('/api/admin/invoices/' + id + '/cancel', { method: 'POST', body: '{}' });
    toast('Facture annulée', 'success');
    loadInvoices();
  } catch(e) { toast('Erreur : ' + (e.message || ''), 'error'); }
}

// Enregistrer un paiement (acompte, partiel ou solde) : montant prérempli avec le reste à payer.
function openPaymentModal(id) {
  const i = INVOICES_CACHE[id];
  if (!i) { toast('Facture introuvable, actualisez la liste.', 'error'); return; }
  const sansDecimales = ['XOF', 'XAF', 'GNF'].indexOf(i.currency) >= 0;
  showFormModal('Enregistrer un paiement — ' + i.reference, [
    { id: 'amount', label: 'Montant (' + i.currency + ') — reste à payer : ' + moneyFmt(i.balanceDue, i.currency), type: 'number', required: true, step: sansDecimales ? '1' : '0.01', value: i.balanceDue },
    { id: 'date', label: 'Date du paiement', type: 'date', required: true, value: dateLocaleISO(new Date()) },
    { id: 'method', label: 'Moyen de paiement', type: 'select', options: PAYMENT_METHODS.map(function (m) { return { v: m, t: m }; }), value: 'Virement' },
    { id: 'note', label: 'Note (facultatif)', type: 'textarea', placeholder: 'Référence de transaction, remarque…' },
  ], async function (vals) {
    await api('/api/admin/invoices/' + id + '/payments', { method: 'POST', body: JSON.stringify(vals) });
    toast('Paiement enregistré', 'success');
    loadInvoices();
  });
}
// Compatibilité : l'ancien bouton « Marquer payée » ouvre désormais la saisie de paiement.
function markInvoicePaid(id) { openPaymentModal(id); }

function showPayments(id) {
  const i = INVOICES_CACHE[id];
  if (!i) return;
  const th = 'text-align:left;padding:.6rem .5rem;font-size:.7rem;text-transform:uppercase;color:var(--text-muted);';
  const rows = (i.payments || []).map(function (p) {
    return '<tr>' +
      '<td style="font-size:.85rem;">' + (p.date ? new Date(p.date).toLocaleDateString('fr-FR') : '—') + '</td>' +
      '<td style="font-size:.85rem;">' + escape(p.method || '—') + (p.note ? '<div style="font-size:.75rem;color:var(--text-faint);">' + escape(p.note) + '</div>' : '') + '</td>' +
      '<td style="font-size:.88rem;font-weight:700;text-align:right;white-space:nowrap;">' + moneyFmt(p.amount, i.currency) + '</td>' +
      '<td style="text-align:right;">' + (p._id && !p.legacy
        ? '<button type="button" onclick="deletePayment(\'' + i._id + '\',\'' + p._id + '\')" class="btn btn--ghost btn--sm btn--danger" title="Supprimer ce paiement"><span class="material-symbols-outlined">delete</span></button>'
        : '<span style="font-size:.72rem;color:var(--text-faint);" title="Paiement enregistré avant le suivi détaillé des règlements">antérieur</span>') + '</td></tr>';
  }).join('');
  showInfoModal('Paiements — ' + escape(i.reference),
    '<table class="table"><thead><tr><th style="' + th + '">Date</th><th style="' + th + '">Moyen</th><th style="' + th + 'text-align:right;">Montant</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div style="margin-top:1rem;font-size:.85rem;color:var(--text-muted);">Total : <strong>' + moneyFmt(i.total, i.currency) + '</strong> · Payé : <strong style="color:var(--success);">' + moneyFmt(i.amountPaid, i.currency) + '</strong> · Reste à payer : <strong>' + moneyFmt(i.balanceDue, i.currency) + '</strong></div>');
}

async function deletePayment(invoiceId, paymentId) {
  if (!confirm('Supprimer ce paiement ? Le statut de la facture sera recalculé.')) return;
  try {
    await api('/api/admin/invoices/' + invoiceId + '/payments/' + paymentId, { method: 'DELETE' });
    toast('Paiement supprimé', 'success');
    var m = document.getElementById('infoModal'); if (m) m.remove();
    loadInvoices();
  } catch(e) { toast('Erreur : ' + (e.message || ''), 'error'); }
}

async function editInvoice(id) {
  try {
    const i = await api('/api/admin/invoices/' + id);
    if (i.status !== 'brouillon') { toast('Seul un brouillon peut être modifié.', 'error'); return; }
    if (typeof showInvoiceModal === 'function') showInvoiceModal(String(i.leadId || ''), i);
  } catch(e) { toast('Erreur : ' + (e.message || ''), 'error'); }
}

function openNewInvoiceModal(preLeadId) {
  if (typeof showInvoiceModal === 'function') {
    showInvoiceModal(typeof preLeadId === 'string' ? preLeadId : undefined);
  } else {
    toast('Fenêtre de facture indisponible, rechargez la page', 'error');
  }
}


// ============ FINANCES : VUE D'ENSEMBLE ============
// Mêmes sources que les écrans détaillés : comptabilité du mois (encaissé),
// factures (reste à encaisser, retards) et devis (en attente de réponse).
// Jamais d'addition entre devises : une rangée de cartes par devise.
async function loadFinOverview() {
  var box = document.getElementById('finOverview');
  if (!box) return;
  box.innerHTML = '<div class="empty">Chargement…</div>';
  var now = new Date(), per = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  // Chaque source est suivie : une source en échec affiche « Indisponible », jamais un faux 0.
  var errs = {};
  function charge(cle, url) { return api(url).catch(function(e){ errs[cle] = String((e && e.message) || 'erreur inconnue').replace(/\.\s*$/, ''); return null; }); }
  var res = await Promise.all([
    charge('cp', '/api/admin/comptabilite?periode=' + per), // { parDevise: { XOF: { ca, creances, … } } }
    charge('iv', '/api/admin/invoices'),                      // { invoices: [{ status, balanceDue, dueDate, currency }], stats: { byCurrency: { XOF: { reste, enRetard } } } }
    charge('qt', '/api/admin/quotes')                         // { quotes: [{ status, total, currency }], stats: { pendingByCurrency: { XOF: n } } }
  ]);
  var cp = res[0], iv = res[1], qt = res[2];
  if (!cp && !iv && !qt) { box.innerHTML = '<div class="card"><div class="empty empty--error" role="alert"><span class="material-symbols-outlined">error</span><p>Impossible de charger les données financières : ' + escape(errs.cp || errs.iv || errs.qt || '') + '</p></div></div>'; return; }
  var cur = {};
  function slot(d) { d = d || 'EUR'; return cur[d] || (cur[d] = { encaisse: 0, reste: 0, retard: 0, nRetard: 0, devis: 0, nDevis: 0 }); }
  var parDevise = (cp && cp.parDevise) || {};
  Object.keys(parDevise).forEach(function(d){ var v = parDevise[d] || {}; slot(d).encaisse = Number(v.ca) || 0; slot(d).reste = Number(v.creances) || 0; });
  var ivStats = (iv && iv.stats && iv.stats.byCurrency) || null;
  var qtStats = (qt && qt.stats && qt.stats.pendingByCurrency) || null;
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var late = [], pending = [];
  ((iv && iv.invoices) || []).forEach(function(i){
    var du = Number(i.balanceDue) || 0;
    if (['annulee', 'payee', 'brouillon'].indexOf(i.status) >= 0 || du <= 0) return;
    if (!(i.status === 'en_retard' || (i.dueDate && new Date(i.dueDate) < today))) return;
    var c = slot(i.currency); c.retard += du; c.nRetard++; late.push(i);
  });
  ((qt && qt.quotes) || []).forEach(function(q){
    if (['envoye', 'consulte'].indexOf(q.status) < 0) return;
    var c = slot(q.currency); c.devis += Number(q.total) || 0; c.nDevis++; pending.push(q);
  });
  // Montants serveur calculés sur TOUS les documents (la liste est plafonnée à 300).
  if (ivStats) Object.keys(ivStats).forEach(function(d){ var v = ivStats[d] || {}; slot(d).reste = Number(v.reste) || 0; slot(d).retard = Number(v.enRetard) || 0; });
  if (qtStats) Object.keys(qtStats).forEach(function(d){ slot(d).devis = Number(qtStats[d]) || 0; });
  var devs = Object.keys(cur).filter(function(d){ var c = cur[d]; return c.encaisse || c.reste || c.retard || c.devis; }).sort();
  var aucunMouvement = !devs.length;
  if (aucunMouvement) { devs = [Object.keys(cur)[0] || 'EUR']; slot(devs[0]); }
  function val(src, montant, d) { return errs[src] ? kpiErr(errs[src]) : moneyFmt(montant, d); }
  var html = '<div class="view-head"><div class="row">' +
    '<button type="button" class="btn btn--sm" onclick="openNewQuoteModal()"><span class="material-symbols-outlined" aria-hidden="true">request_quote</span> Nouveau devis</button>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="openNewInvoiceModal()"><span class="material-symbols-outlined" aria-hidden="true">receipt_long</span> Nouvelle facture</button>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="cpSaisirCharge()"><span class="material-symbols-outlined" aria-hidden="true">add</span> Saisir une charge</button>' +
    '</div></div>';
  var echecs = [];
  if (errs.cp) echecs.push('comptabilité (' + errs.cp + ')');
  if (errs.iv) echecs.push('factures (' + errs.iv + ')');
  if (errs.qt) echecs.push('devis (' + errs.qt + ')');
  if (echecs.length) html += '<div class="notice notice--danger" role="alert" style="margin-bottom:var(--section);">Certaines données n’ont pas pu être chargées : ' + escape(echecs.join(', ')) + '.</div>';
  if (aucunMouvement && !echecs.length) html += '<p class="hint" style="margin:0 0 .8rem;">Aucun mouvement financier pour l’instant.</p>';
  devs.forEach(function(d){
    var c = cur[d];
    html += '<section class="fin-cur" aria-label="Montants en ' + escape(d) + '">' + (devs.length > 1 ? '<h2 class="section-title">' + escape(d) + '</h2>' : '') +
      '<div class="kpi-grid">' +
      kpiCard('payments', 'kpi__icon--success', val('cp', c.encaisse, d), 'Encaissé ce mois-ci') +
      kpiCard('pending', 'kpi__icon--warning', (errs.cp && errs.iv) ? kpiErr(errs.iv) : moneyFmt(c.reste, d), 'Reste à encaisser') +
      kpiCard('warning', 'kpi__icon--danger', val('iv', c.retard, d), 'En retard' + (c.nRetard ? ' · ' + c.nRetard + ' facture' + (c.nRetard > 1 ? 's' : '') : '')) +
      kpiCard('request_quote', 'kpi__icon--info', val('qt', c.devis, d), 'Devis en attente' + (c.nDevis ? ' · ' + c.nDevis : '')) +
      '</div></section>';
  });
  function table(rows, head, emptyMsg) {
    if (!rows.length) return '<div class="empty">' + emptyMsg + '</div>';
    return '<div class="table-scroll"><table class="table"><thead><tr>' + head + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  late.sort(function(a, b){ return new Date(a.dueDate || 0) - new Date(b.dueDate || 0); });
  pending.sort(function(a, b){ return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); });
  var lateRows = late.slice(0, 6).map(function(i){
    return '<tr onclick="setView(\'invoices\')"><td class="mono t-accent">' + escape(i.reference) + '</td><td>' + escape(i.clientName) + '</td>' +
      '<td class="t-danger">' + (i.dueDate ? new Date(i.dueDate).toLocaleDateString('fr-FR') : '—') + '</td>' +
      '<td style="text-align:right;font-weight:700;white-space:nowrap;">' + moneyFmt(i.balanceDue, i.currency) + '</td></tr>';
  });
  var quoteRows = pending.slice(0, 6).map(function(q){
    var lab = QUOTE_LABELS[q.status] || ['—', ''];
    return '<tr onclick="setView(\'quotes\')"><td class="mono t-accent">' + escape(q.reference) + '</td><td>' + escape(q.clientName) + '</td>' +
      '<td><span class="badge ' + lab[1] + '">' + lab[0] + '</span></td>' +
      '<td style="text-align:right;font-weight:700;white-space:nowrap;">' + moneyFmt(q.total, q.currency) + '</td></tr>';
  });
  html += '<div class="grid-2 grid-2--equal" style="margin-top:var(--section);">' +
    '<div class="card"><div class="card__header"><div><div class="card__title">Factures en retard</div></div>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="setView(\'invoices\')">Factures <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></button></div>' +
    (errs.iv ? '<div class="empty empty--error" role="alert">Factures indisponibles : ' + escape(errs.iv) + '</div>' : table(lateRows, '<th>Référence</th><th>Client</th><th>Échéance</th><th style="text-align:right;">Reste</th>', 'Aucune facture en retard.')) + '</div>' +
    '<div class="card"><div class="card__header"><div><div class="card__title">Devis en attente</div></div>' +
    '<button type="button" class="btn btn--ghost btn--sm" onclick="setView(\'quotes\')">Devis <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></button></div>' +
    (errs.qt ? '<div class="empty empty--error" role="alert">Devis indisponibles : ' + escape(errs.qt) + '</div>' : table(quoteRows, '<th>Référence</th><th>Client</th><th>Statut</th><th style="text-align:right;">Montant</th>', 'Aucun devis en attente.')) + '</div>' +
    '</div>';
  box.innerHTML = html;
}


// ============= QUOTE MODAL LOGIC =============
// Mode création (quote absent) ou modification (quote = devis existant, PATCH).
var QM_EDIT_ID = null, QM_VALID_INIT = null;
function showQuoteModal(preLeadId, quote) {
  QM_EDIT_ID = quote ? quote._id : null;
  loadLeadsIntoSelector(preLeadId);
  document.getElementById('qmClient').disabled = !!quote;
  document.getElementById('qmNewClient').style.display = quote ? 'none' : '';
  document.getElementById('qmKicker').textContent = quote ? 'Devis ' + (quote.reference || '') : 'Nouveau devis';
  document.getElementById('qmHeading').textContent = quote ? 'Modifier le devis' : 'Créer un devis';
  document.getElementById('qmSave').innerHTML = '<span class="material-symbols-outlined">save</span> ' + (quote ? 'Enregistrer les modifications' : 'Enregistrer le brouillon');
  document.getElementById('qmSend').innerHTML = '<span class="material-symbols-outlined">send</span> ' + (quote ? 'Enregistrer et envoyer' : 'Créer et envoyer');
  document.getElementById('qmTitle').value = quote ? (quote.title || '') : '';
  document.getElementById('qmIntro').value = quote ? (quote.introduction || '') : '';
  document.getElementById('qmTerms').value = quote ? (quote.terms || '') : '30 % d’acompte au lancement, 40 % à la validation des maquettes, 30 % à la livraison. Devis valable 30 jours.';
  document.getElementById('qmTva').value = quote ? (quote.taxRate || 0) : 0;
  document.getElementById('qmDiscount').value = quote ? (quote.discountPercent || 0) : 0;
  document.getElementById('qmDeposit').value = quote && quote.depositPercent != null ? quote.depositPercent : 30;
  document.getElementById('qmCurrency').value = quote ? (quote.currency || 'EUR') : 'EUR';
  // Devis expiré : on propose 30 jours et la nouvelle validité sera toujours envoyée.
  var joursRestants = quote && quote.validUntil ? Math.ceil((new Date(quote.validUntil) - Date.now()) / 86400000) : 30;
  QM_VALID_INIT = quote && joursRestants >= 1 ? joursRestants : null;
  document.getElementById('qmValid').value = joursRestants >= 1 ? joursRestants : 30;
  document.getElementById('qmItems').innerHTML = '';
  if (quote && (quote.items || []).length) quote.items.forEach(function (it) { addQuoteLine(it.description, it.quantity, it.unitPrice); });
  else addQuoteLine();
  updateQuoteTotals();
  document.getElementById('qmMsg').innerHTML = '';
  document.getElementById('quoteModal').style.display = 'flex';
}

function hideQuoteModal() { document.getElementById('quoteModal').style.display = 'none'; QM_EDIT_ID = null; }

async function loadLeadsIntoSelector(preSelectedId) {
  const sel = document.getElementById('qmClient');
  sel.innerHTML = '<option value="">Chargement…</option>';
  try {
    const data = await api('/api/admin/leads');
    const leads = (data.leads || data).filter(l => l.email);
    sel.innerHTML = '<option value="">-- Sélectionnez --</option>' +
      leads.map(l => '<option value="' + l._id + '" data-name="' + escape(l.name) + '" data-email="' + escape(l.email) + '" data-phone="' + escape(l.phone||'') + '" data-company="' + escape(l.company||'') + '" data-stage="' + escape(l.stage||'prospect') + '">' + escape(l.name) + ' &middot; ' + escape(l.email) + (l.company ? ' (' + escape(l.company) + ')' : '') + '</option>').join('');
    if (preSelectedId) sel.value = preSelectedId;
    sel.dispatchEvent(new Event('change'));
  } catch(e) { sel.innerHTML = '<option value="">Erreur de chargement</option>'; }
}

function ligneDocumentHtml(prefixe, desc, qty, price) {
  return '<input type="text" placeholder="Description de la prestation" value="' + escape(desc || '') + '" class="' + prefixe + '-line-desc input" aria-label="Description" style="border-radius:6px;">' +
    '<input type="number" min="0" step="1" value="' + (qty == null || qty === '' ? 1 : qty) + '" class="' + prefixe + '-line-qty input" aria-label="Quantité" style="border-radius:6px;text-align:right;">' +
    '<input type="number" min="0" step="0.01" placeholder="Prix" value="' + (price || 0) + '" class="' + prefixe + '-line-price input" aria-label="Prix unitaire" style="border-radius:6px;text-align:right;">' +
    '<button type="button" class="' + prefixe + '-line-del" aria-label="Supprimer la ligne" style="background:none;border:1px solid var(--border-2);color:var(--text-muted);border-radius:6px;cursor:pointer;height:2rem;width:2rem;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-outlined" style="font-size:1rem;">delete</span></button>';
}

function addQuoteLine(desc, qty, price) {
  const container = document.getElementById('qmItems');
  const row = document.createElement('div');
  row.style.cssText = 'display:grid;grid-template-columns:1fr 4rem 7rem 2rem;gap:0.5rem;margin-bottom:0.5rem;align-items:center;';
  row.innerHTML = ligneDocumentHtml('qm', desc, qty, price);
  container.appendChild(row);
  row.querySelectorAll('input').forEach(i => i.addEventListener('input', updateQuoteTotals));
  row.querySelector('.qm-line-del').addEventListener('click', () => { row.remove(); updateQuoteTotals(); });
  updateQuoteTotals();
}

// Aperçu des totaux (même règle que le serveur : remise avant TVA, arrondi selon la devise).
function totauxDocumentHtml(rowsSelector, prefixe, cur, tva, remisePct) {
  let subtotal = 0;
  document.querySelectorAll(rowsSelector).forEach(row => {
    const q = parseFloat(row.querySelector('.' + prefixe + '-line-qty').value);
    const p = arrondiDevise(Math.max(0, parseFloat(row.querySelector('.' + prefixe + '-line-price').value) || 0), cur);
    subtotal += arrondiDevise((Number.isFinite(q) ? Math.max(0, q) : 1) * p, cur);
  });
  subtotal = arrondiDevise(subtotal, cur);
  const remise = arrondiDevise(subtotal * remisePct / 100, cur);
  const taxAmt = arrondiDevise((subtotal - remise) * tva / 100, cur);
  const total = arrondiDevise(subtotal - remise + taxAmt, cur);
  return '<div style="display:flex;justify-content:space-between;padding:0.25rem 0;"><span>Sous-total</span><span>' + moneyFmt(subtotal, cur) + '</span></div>' +
    (remise > 0 ? '<div style="display:flex;justify-content:space-between;padding:0.25rem 0;"><span>Remise ' + remisePct + ' %</span><span>− ' + moneyFmt(remise, cur) + '</span></div>' : '') +
    (tva > 0 ? '<div style="display:flex;justify-content:space-between;padding:0.25rem 0;"><span>TVA ' + tva + ' %</span><span>' + moneyFmt(taxAmt, cur) + '</span></div>' : '') +
    '<div style="display:flex;justify-content:space-between;padding:0.5rem 0 0;border-top:1px solid var(--border);margin-top:0.5rem;font-family:var(--font-display);font-weight:800;font-size:1.1rem;color:var(--accent);"><span>Total</span><span>' + moneyFmt(total, cur) + '</span></div>';
}

function updateQuoteTotals() {
  const cur = document.getElementById('qmCurrency').value;
  const tva = parseFloat(document.getElementById('qmTva').value) || 0;
  const remise = parseFloat(document.getElementById('qmDiscount').value) || 0;
  document.getElementById('qmTotals').innerHTML = totauxDocumentHtml('#qmItems > div', 'qm', cur, tva, remise);
}

function lignesDocument(rowsSelector, prefixe) {
  return [...document.querySelectorAll(rowsSelector)].map(row => {
    const q = parseFloat(row.querySelector('.' + prefixe + '-line-qty').value);
    return {
      description: row.querySelector('.' + prefixe + '-line-desc').value.trim(),
      quantity: Number.isFinite(q) ? Math.max(0, q) : 1,   // une quantité 0 reste 0
      unitPrice: parseFloat(row.querySelector('.' + prefixe + '-line-price').value) || 0
    };
  }).filter(i => i.description && i.unitPrice >= 0);
}

function collectQuoteData() {
  return {
    leadId: document.getElementById('qmClient').value,
    title: document.getElementById('qmTitle').value.trim(),
    items: lignesDocument('#qmItems > div', 'qm'),
    introduction: document.getElementById('qmIntro').value.trim(),
    terms: document.getElementById('qmTerms').value.trim(),
    taxRate: parseFloat(document.getElementById('qmTva').value) || 0,
    discountPercent: parseFloat(document.getElementById('qmDiscount').value) || 0,
    depositPercent: parseFloat(document.getElementById('qmDeposit').value) || 0,
    currency: document.getElementById('qmCurrency').value,
    validDays: parseInt(document.getElementById('qmValid').value) || 30
  };
}

// Contrôles communs (création / modification) avant envoi au serveur.
function verifierDocument(data, avecClient) {
  if (avecClient && !data.leadId) return 'Sélectionnez un client.';
  if (!data.title || data.title.length < 3) return 'Titre requis (3 caractères minimum).';
  if (!data.items.length) return 'Au moins une ligne valide est requise.';
  if (data.taxRate < 0 || data.taxRate > 100) return 'Le taux de TVA doit être compris entre 0 et 100 %.';
  if (data.discountPercent < 0 || data.discountPercent > 100) return 'La remise doit être comprise entre 0 et 100 %.';
  if (data.depositPercent != null && (data.depositPercent < 0 || data.depositPercent > 100)) return 'L’acompte doit être compris entre 0 et 100 %.';
  return null;
}

async function saveQuote(sendAfter) {
  const data = collectQuoteData();
  const msg = document.getElementById('qmMsg');
  const editId = QM_EDIT_ID;
  const errV = verifierDocument(data, !editId);
  if (errV) { msg.innerHTML = erreurBox(errV); return; }
  msg.innerHTML = '<div style="color:var(--info);">Enregistrement…</div>';
  let quote;
  try {
    if (editId) {
      const body = Object.assign({}, data);
      delete body.leadId;
      if (QM_VALID_INIT !== null && Number(body.validDays) === Number(QM_VALID_INIT)) delete body.validDays;   // validité inchangée
      quote = (await api('/api/admin/quotes/' + editId, { method: 'PATCH', body: JSON.stringify(body) })).quote;
    } else {
      quote = (await api('/api/admin/quotes', { method: 'POST', body: JSON.stringify(data) })).quote;
    }
  } catch(e) {
    msg.innerHTML = erreurBox('Erreur : ' + (e.message || 'API'));
    return;
  }
  // Le document existe : on ferme et on rafraîchit, même si l'envoi échoue ensuite.
  hideQuoteModal();
  if (typeof loadQuotes === 'function') loadQuotes();
  if (!sendAfter) { toast(editId ? 'Devis modifié' : 'Devis enregistré en brouillon', 'success'); return; }
  try {
    const r = await api('/api/admin/quotes/' + quote._id + '/send', { method: 'POST', body: '{}' });
    showLinkModal('Devis envoyé !', 'Le client reçoit l’e-mail avec le lien ci-dessous. Vous pouvez aussi le copier ou l’envoyer via WhatsApp.', r.publicUrl || (window.location.origin + '/devis/' + (quote.publicSlug || quote.publicToken)));
    if (typeof loadQuotes === 'function') loadQuotes();
  } catch(e) {
    toast((editId ? 'Document enregistré' : 'Document créé') + ' mais non envoyé : ' + (e.message || 'erreur inconnue'), 'error');
  }
}

// ============= INVOICE MODAL LOGIC =============
var IM_EDIT_ID = null;
function showInvoiceModal(preLeadId, invoice) {
  IM_EDIT_ID = invoice ? invoice._id : null;
  loadLeadsIntoInvoiceSelector(preLeadId);
  document.getElementById('imClient').disabled = !!invoice;
  document.getElementById('imKicker').textContent = invoice ? 'Facture ' + (invoice.reference || '') : 'Nouvelle facture';
  document.getElementById('imHeading').textContent = invoice ? 'Modifier la facture (brouillon)' : 'Créer une facture';
  document.getElementById('imSave').innerHTML = '<span class="material-symbols-outlined">save</span> ' + (invoice ? 'Enregistrer les modifications' : 'Enregistrer le brouillon');
  document.getElementById('imSend').innerHTML = '<span class="material-symbols-outlined">send</span> ' + (invoice ? 'Enregistrer et envoyer' : 'Créer et envoyer');
  document.getElementById('imTitle').value = invoice ? (invoice.title || '') : '';
  document.getElementById('imIntro').value = invoice ? (invoice.introduction || '') : '';
  document.getElementById('imTerms').value = invoice ? (invoice.terms || '') : 'Paiement par virement bancaire ou Mobile Money. Coordonnées transmises sur demande.';
  document.getElementById('imIssuer').value = invoice ? (invoice.issuerBrand || 'Pirabel Labs') : 'Pirabel Labs';
  document.getElementById('imTva').value = invoice ? (invoice.taxRate || 0) : 0;
  document.getElementById('imDiscount').value = invoice ? (invoice.discountPercent || 0) : 0;
  document.getElementById('imCurrency').value = invoice ? (invoice.currency || 'EUR') : 'EUR';
  document.getElementById('imDueDays').value = invoice && invoice.dueDate
    ? Math.max(0, Math.round((new Date(invoice.dueDate) - new Date(invoice.issuedAt || invoice.createdAt || Date.now())) / 86400000))
    : 15;
  document.getElementById('imItems').innerHTML = '';
  if (invoice && (invoice.items || []).length) invoice.items.forEach(function (it) { addInvoiceLine(it.description, it.quantity, it.unitPrice); });
  else addInvoiceLine();
  updateInvoiceTotals();
  document.getElementById('imMsg').innerHTML = '';
  document.getElementById('invoiceModal').style.display = 'flex';
}

function hideInvoiceModal() { document.getElementById('invoiceModal').style.display = 'none'; IM_EDIT_ID = null; }

async function loadLeadsIntoInvoiceSelector(preSelectedId) {
  const sel = document.getElementById('imClient');
  sel.innerHTML = '<option value="">Chargement…</option>';
  try {
    const data = await api('/api/admin/leads');
    const leads = (data.leads || data).filter(l => l.email);
    sel.innerHTML = '<option value="">-- Sélectionnez --</option>' +
      leads.map(l => '<option value="' + l._id + '" data-name="' + escape(l.name) + '" data-email="' + escape(l.email) + '" data-phone="' + escape(l.phone||'') + '" data-company="' + escape(l.company||'') + '">' + escape(l.name) + ' &middot; ' + escape(l.email) + (l.company ? ' (' + escape(l.company) + ')' : '') + '</option>').join('');
    if (preSelectedId) sel.value = preSelectedId;
    sel.dispatchEvent(new Event('change'));
  } catch(e) { sel.innerHTML = '<option value="">Erreur de chargement</option>'; }
}

function addInvoiceLine(desc, qty, price) {
  const container = document.getElementById('imItems');
  const row = document.createElement('div');
  row.style.cssText = 'display:grid;grid-template-columns:1fr 4rem 7rem 2rem;gap:0.5rem;margin-bottom:0.5rem;align-items:center;';
  row.innerHTML = ligneDocumentHtml('im', desc, qty, price);
  container.appendChild(row);
  row.querySelectorAll('input').forEach(i => i.addEventListener('input', updateInvoiceTotals));
  row.querySelector('.im-line-del').addEventListener('click', () => { row.remove(); updateInvoiceTotals(); });
  updateInvoiceTotals();
}

function updateInvoiceTotals() {
  const cur = document.getElementById('imCurrency').value;
  const tva = parseFloat(document.getElementById('imTva').value) || 0;
  const remise = parseFloat(document.getElementById('imDiscount').value) || 0;
  document.getElementById('imTotals').innerHTML = totauxDocumentHtml('#imItems > div', 'im', cur, tva, remise);
}

function collectInvoiceData() {
  return {
    leadId: document.getElementById('imClient').value,
    title: document.getElementById('imTitle').value.trim(),
    items: lignesDocument('#imItems > div', 'im'),
    introduction: document.getElementById('imIntro').value.trim(),
    terms: document.getElementById('imTerms').value.trim(),
    issuerBrand: document.getElementById('imIssuer').value.trim() || 'Pirabel Labs',
    taxRate: parseFloat(document.getElementById('imTva').value) || 0,
    discountPercent: parseFloat(document.getElementById('imDiscount').value) || 0,
    currency: document.getElementById('imCurrency').value,
    dueDays: parseInt(document.getElementById('imDueDays').value) || 15
  };
}

async function saveInvoice(sendAfter) {
  const data = collectInvoiceData();
  const msg = document.getElementById('imMsg');
  const editId = IM_EDIT_ID;
  const errV = verifierDocument(data, !editId);
  if (errV) { msg.innerHTML = erreurBox(errV); return; }
  msg.innerHTML = '<div style="color:var(--info);">Enregistrement…</div>';
  let invoice;
  try {
    if (editId) {
      const body = Object.assign({}, data);
      delete body.leadId;
      invoice = (await api('/api/admin/invoices/' + editId, { method: 'PATCH', body: JSON.stringify(body) })).invoice;
    } else {
      invoice = (await api('/api/admin/invoices', { method: 'POST', body: JSON.stringify(data) })).invoice;
    }
  } catch(e) {
    msg.innerHTML = erreurBox('Erreur : ' + (e.message || 'API'));
    return;
  }
  // La facture existe : on ferme et on rafraîchit, même si l'envoi échoue ensuite.
  hideInvoiceModal();
  if (typeof loadInvoices === 'function') loadInvoices();
  if (!sendAfter) { toast(editId ? 'Facture modifiée' : 'Facture enregistrée en brouillon', 'success'); return; }
  try {
    const r = await api('/api/admin/invoices/' + invoice._id + '/send', { method: 'POST', body: '{}' });
    showLinkModal('Facture envoyée !', 'Le client reçoit l’e-mail avec le lien ci-dessous. Vous pouvez aussi le copier ou l’envoyer via WhatsApp.', r.publicUrl || (window.location.origin + '/facture/' + invoice.publicToken));
    if (typeof loadInvoices === 'function') loadInvoices();
  } catch(e) {
    toast((editId ? 'Document enregistré' : 'Document créé') + ' mais non envoyé : ' + (e.message || 'erreur inconnue'), 'error');
  }
}


// ============= PARTAGE WHATSAPP (devis / factures) =============
// La fenêtre est ouverte TOUT DE SUITE, dans le geste de l'utilisateur : ouverte après
// des appels réseau, elle serait bloquée par le navigateur (fenêtre surgissante).
// Un brouillon partagé par WhatsApp est marqué « envoyé » SANS e-mail au client.
async function partagerWhatsApp(type, id) {
  const w = window.open('', '_blank');
  try {
    const estDevis = type === 'devis';
    const doc = await api('/api/admin/' + (estDevis ? 'quotes/' : 'invoices/') + id);
    const lead = await api('/api/admin/leads/' + doc.leadId);
    if (!lead.phone) { if (w) w.close(); toast('Pas de téléphone pour ce client', 'error'); return; }
    const phone = lead.phone.replace(/[^0-9]/g, '');
    const url = window.location.origin + (estDevis ? '/devis/' + (doc.publicSlug || doc.publicToken) : '/facture/' + doc.publicToken);
    const msg = 'Bonjour ' + String(lead.name || '').split(' ')[0] + ', voici votre ' + (estDevis ? 'devis' : 'facture') + ' Pirabel Labs - ' + doc.reference + ' (' + doc.title + ') : ' + url;
    const waUrl = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(msg);
    if (w) { try { w.opener = null; } catch (e) {} w.location.href = waUrl; }
    else window.open(waUrl, '_blank', 'noopener');
    if (doc.status === 'brouillon') {
      await api('/api/admin/' + (estDevis ? 'quotes/' : 'invoices/') + id + '/send', { method: 'POST', body: JSON.stringify({ canal: 'whatsapp' }) });
      if (estDevis && typeof loadQuotes === 'function') loadQuotes();
      if (!estDevis && typeof loadInvoices === 'function') loadInvoices();
    }
  } catch(e) {
    if (w) w.close();
    toast('Erreur : ' + (e.message || 'API'), 'error');
  }
}
window.sendQuoteWhatsApp = function(quoteId) { return partagerWhatsApp('devis', quoteId); };
window.sendInvoiceWhatsApp = function(invoiceId) { return partagerWhatsApp('facture', invoiceId); };

