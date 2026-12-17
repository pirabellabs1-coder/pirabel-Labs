const STATE = {
  user: null,
  stats: null,
  leads: [],
  currentLead: null,
  search: '',
  filterStatus: '',
  filterService: '',
  filterSource: '',
};

const CHART_COLORS = {
  primary: '#f2600c', primaryLight: 'rgba(255,85,0,0.3)', primaryGradient: 'rgba(255,85,0,0.1)',
  success: '#4ade80', warning: '#fbbf24', danger: '#f87171', info: '#60a5fa',
  text: 'rgba(229,226,225,0.9)', textMuted: 'rgba(229,226,225,0.45)', grid: 'rgba(229,226,225,0.08)',
};

// Statuts en FRANCAIS (aligne sur l'enum du modèle Lead : nouveau, lu, en_cours, converti, perdu, newsletter_ok)
const STATUS_LABELS = { nouveau: 'Nouveau', lu: 'Lu', en_cours: 'En cours', converti: 'Converti', perdu: 'Perdu', newsletter_ok: 'Newsletter OK' };
const STATUS_COLORS = { nouveau: CHART_COLORS.info, lu: CHART_COLORS.warning, en_cours: CHART_COLORS.primary, converti: CHART_COLORS.success, perdu: CHART_COLORS.danger, newsletter_ok: '#c084fc' };

// ============ API ============
async function api(path, opts) {
  opts = opts || {};
  opts.credentials = 'include';
  opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  if (opts.body && typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
  let res;
  try {
    res = await fetch(path, opts);
  } catch (netErr) {
    throw new Error('Connexion impossible au serveur (backend hors ligne ?). ' + (netErr.message || ''));
  }
  if (res.status === 401) { window.location.href = '/' + (window.ADMIN_PATH || 'pirabel-admin-7x9k2m'); throw new Error('Session expirée, reconnectez-vous.'); }
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { /* réponse non-JSON */ }
  if (!res.ok) {
    var err = new Error(data.error || ('Erreur ' + res.status + (res.statusText ? ' ' + res.statusText : '') + ' sur ' + path));
    err.status = res.status;
    throw err;
  }
  return data;
}

// ============ UI helpers ============
function toast(msg, type) {
  const el = document.getElementById('toast');
  const msgEl = document.getElementById('toastMsg');
  msgEl.textContent = msg;
  el.className = 'toast is-visible' + (type ? ' toast--' + type : '');
  setTimeout(function(){ el.classList.remove('is-visible'); }, 3000);
}
function fmtDate(d) {
  const date = new Date(d);
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtDateTime(d) {
  const date = new Date(d);
  return date.toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function escape(str) { return String(str || '').replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

// ============ Montants & statuts (devis / factures) ============
// Montant formaté selon la devise : pas de décimales pour XOF, XAF et GNF.
function moneyFmt(amount, currency) {
  var cur = currency || 'EUR', d = ['XOF', 'XAF', 'GNF'].indexOf(cur) >= 0 ? 0 : 2;
  try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(amount) || 0); }
  catch (e) { return (Number(amount) || 0).toFixed(d) + ' ' + cur; }
}
function arrondiDevise(v, cur) { var f = ['XOF', 'XAF', 'GNF'].indexOf(cur) >= 0 ? 1 : 100; return Math.round((Number(v) || 0) * f) / f; }
var QUOTE_LABELS = { brouillon: ['Brouillon', 'badge--neutral'], envoye: ['Envoyé', 'badge--info'], consulte: ['Consulté', 'badge--warning'], accepte: ['Accepté', 'badge--won'], refuse: ['Refusé', 'badge--lost'], expire: ['Expiré', 'badge--lost'], annule: ['Annulé', 'badge--lost'] };
var INVOICE_LABELS = { brouillon: ['Brouillon', 'badge--neutral'], envoyee: ['Envoyée', 'badge--info'], consultee: ['Consultée', 'badge--warning'], partiellement_payee: ['Partiellement payée', 'badge--warning'], payee: ['Payée', 'badge--won'], en_retard: ['En retard', 'badge--lost'], annulee: ['Annulée', 'badge--lost'] };
var INVOICE_KIND_LABELS = { totale: 'Facture totale', acompte: 'Acompte', solde: 'Solde' };
var PAYMENT_METHODS = ['Virement', 'Mobile Money', 'Espèces', 'Carte', 'Chèque', 'Autre'];
function dateLocaleISO(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function kpiCard(icon, iconClass, valueHtml, label) {
  return '<div class="kpi"><div class="kpi__value">' + valueHtml + '</div><div class="kpi__label">' + label + '</div></div>';
}
// Nombres et pourcentages au format français (espace fine, virgule décimale).
function fmtNb(n, dec) {
  var v = Number(n); if (!isFinite(v)) v = 0;
  return v.toLocaleString('fr-FR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
}
function fmtPct(n) { return fmtNb(n, 1) + '\u00a0%'; }
// Valeur de KPI en erreur : explicite (jamais « -- » indéfiniment), détail au survol.
function kpiErr(msg) { return '<span class="kpi__err" role="alert" title="' + escape(msg || '') + '">Indisponible</span>'; }
function setKpiErr(ids, msg) { ids.forEach(function (id) { var el = document.getElementById(id); if (el) el.innerHTML = kpiErr(msg); }); }
function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
// Une carte par devise présente : on n'additionne jamais des devises différentes.
// Aucune somme non nulle : une carte à 0 (dans la devise connue, sinon EUR).
function kpiParDevise(map, icon, iconClass, label) {
  var keys = Object.keys(map || {});
  var devs = keys.filter(function (d) { return Number(map[d]); });
  if (!devs.length) return kpiCard(icon, iconClass, moneyFmt(0, keys[0] || 'EUR'), label);
  return devs.map(function (d) { return kpiCard(icon, iconClass, moneyFmt(map[d], d), label + (devs.length > 1 ? ' · ' + d : '')); }).join('');
}
function erreurBox(txt) { return '<div class="notice notice--danger" role="alert">' + escape(txt) + '</div>'; }
function statusBadge(status) { return '<span class="badge badge--' + status + '">' + (STATUS_LABELS[status] || status) + '</span>'; }


// ============ Helpers : états erreur/loading + modal lien copiable ============
function errorState(tbodyId, colspan, msg) {
  const el = document.getElementById(tbodyId);
  if (el) el.innerHTML = '<tr><td colspan="' + colspan + '" class="empty empty--error"><span class="material-symbols-outlined" style="vertical-align:middle;">error</span> ' + msg + '</td></tr>';
}
function emptyState(containerId, msg, html) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = html || '<div class="empty">' + msg + '</div>';
}
// ============ COMPOSER : répondre / ecrire un email a un client ou prospect ============
// Qualification (formulaire en étapes de /contact) : badge dans la liste + bloc détaillé dans la fiche.
var HEAT = { chaud: ['#15803d', 'rgba(21,128,61,.14)', 'Chaud'], tiede: ['#b45309', 'rgba(180,83,9,.14)', 'Tiède'], froid: ['#64748b', 'rgba(100,116,139,.16)', 'Froid'] };
function heatBadge(l) {
  var h = HEAT[l.qualificationLabel];
  if (!h) return '';
  return ' <span title="Score de qualification" style="display:inline-block;margin-left:.35rem;padding:.08rem .45rem;border-radius:999px;font-size:.68rem;font-weight:700;color:' + h[0] + ';background:' + h[1] + ';vertical-align:middle;">' + h[2] + (typeof l.qualificationScore === 'number' ? ' · ' + l.qualificationScore : '') + '</span>';
}
function qualificationBlock(l) {
  var rows = (l.qualificationRows || []).filter(function(r){ return r[0] !== 'Score'; });
  if (!rows.length) return '';
  var h = HEAT[l.qualificationLabel] || ['#64748b', 'rgba(100,116,139,.16)', '—'];
  return '<div class="detail__field"><div class="detail__label">Qualification du formulaire</div><div class="detail__value">' +
    '<div style="display:inline-block;padding:.3rem .75rem;border-radius:999px;font-weight:800;font-size:.85rem;color:' + h[0] + ';background:' + h[1] + ';margin-bottom:.6rem;">Prospect ' + h[2].toLowerCase() + (typeof l.qualificationScore === 'number' ? ' · ' + l.qualificationScore + '/100' : '') + '</div>' +
    '<table style="width:100%;border-collapse:collapse;font-size:.84rem;">' + rows.map(function(r){
      return '<tr><td style="padding:.38rem .6rem .38rem 0;color:var(--text-muted);vertical-align:top;width:42%;border-bottom:1px solid var(--border);">' + escape(r[0]) + '</td>' +
        '<td style="padding:.38rem 0;vertical-align:top;border-bottom:1px solid var(--border);">' + (/^https?:\/\//.test(r[1]) ? '<a href="' + escape(r[1]) + '" target="_blank" rel="noopener noreferrer">' + escape(r[1]) + '</a>' : escape(r[1])) + '</td></tr>';
    }).join('') + '</table></div></div>';
}

// Aperçu fidèle d'un e-mail (même modèle qu'à l'envoi), dans une iframe isolée.
async function showEmailPreview(payload, title) {
  try {
    var d = await api('/api/admin/email-preview', { method: 'POST', body: payload });
    var old = document.getElementById('emailPreviewModal'); if (old) old.remove();
    var m = document.createElement('div'); m.id = 'emailPreviewModal';
    m.className = 'modal modal--top';
    m.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;width:min(820px,100%);height:min(92vh,1000px);display:flex;flex-direction:column;overflow:hidden;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:.8rem 1rem;border-bottom:1px solid var(--border);"><strong>' + escape(title || 'Aperçu de l’e-mail') + '</strong>' +
      '<button id="epClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
      '<iframe id="epFrame" title="Aperçu de l’e-mail" sandbox="" style="flex:1;width:100%;border:0;background:#f6f3ef;"></iframe></div>';
    document.body.appendChild(m);
    document.getElementById('epFrame').srcdoc = d.html || '';
    function close(){ m.remove(); }
    m.addEventListener('click', function(e){ if (e.target === m) close(); });
    document.getElementById('epClose').addEventListener('click', close);
  } catch (e) { toast(e.message || 'Aperçu indisponible', 'error'); }
}

function openCompose(prefill) {
  prefill = prefill || {};
  var old = document.getElementById('composeModal');
  if (old) old.remove();
  var modal = document.createElement('div');
  modal.id = 'composeModal';
  modal.className = 'modal';
  modal.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.75rem;max-width:36rem;width:100%;max-height:92vh;overflow:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">' +
      '<div class="modal__title">' + (prefill.leadId ? 'Répondre par e-mail' : 'Écrire un e-mail') + '</div>' +
      '<button id="cpsClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button>' +
    '</div>' +
    '<label class="field-label">Destinataire (e-mail)</label>' +
    '<input class="input" id="cmTo" type="email" placeholder="client@exemple.com" value="' + escape(prefill.email || '') + '" style="margin-bottom:0.85rem;">' +
    '<label class="field-label">Sujet</label>' +
    '<input class="input" id="cmSubject" type="text" placeholder="Votre demande chez Pirabel Labs" value="' + escape(prefill.subject || '') + '" style="margin-bottom:0.85rem;">' +
    '<label class="field-label">Message</label>' +
    '<textarea class="input" id="cmMessage" rows="8" placeholder="Bonjour,&#10;&#10;Merci pour votre message..." style="margin-bottom:0.4rem;resize:vertical;"></textarea>' +
        '<div class="modal__foot">' +
      '<button id="cpsCancel" class="btn btn--ghost btn--sm">Annuler</button>' +
      '<button id="cmPreview" class="btn btn--ghost btn--sm"><span class="material-symbols-outlined">visibility</span> Aperçu</button>' +
      '<button id="cmSend" class="btn btn--sm"><span class="material-symbols-outlined">send</span> Envoyer</button>' +
    '</div></div>';
  document.body.appendChild(modal);
  if (prefill.leadId) modal.dataset.leadId = prefill.leadId;
  if (prefill.message) document.getElementById('cmMessage').value = prefill.message;
  function close() { modal.remove(); }
  modal.addEventListener('click', function(e){ if (e.target === modal) close(); });
  document.getElementById('cpsClose').addEventListener('click', close);
  document.getElementById('cpsCancel').addEventListener('click', close);
  document.getElementById('cmPreview').addEventListener('click', function() {
    var message = document.getElementById('cmMessage').value.trim();
    if (!message) { toast('Écrivez d’abord le message', 'error'); return; }
    showEmailPreview({ message: message, subject: document.getElementById('cmSubject').value.trim(), leadId: modal.dataset.leadId || '' }, 'Aperçu : ' + (document.getElementById('cmSubject').value.trim() || 'sans sujet'));
  });
  document.getElementById('cmSend').addEventListener('click', async function() {
    var to = document.getElementById('cmTo').value.trim();
    var subject = document.getElementById('cmSubject').value.trim();
    var message = document.getElementById('cmMessage').value.trim();
    if (!to || !subject || !message) { toast('Destinataire, sujet et message requis', 'error'); return; }
    var btn = document.getElementById('cmSend');
    btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span> Envoi...';
    try {
      var payload = { to: to, subject: subject, message: message };
      if (modal.dataset.leadId) payload.leadId = modal.dataset.leadId;
      var r = await api('/api/admin/send-email', { method: 'POST', body: payload });
      toast(r.message || 'E-mail envoyé\u00a0!', 'success');
      close();
      if (modal.dataset.leadId) { loadLeads(); }
    } catch(e) {
      toast(e.message || 'Échec de l’envoi', 'error');
      btn.disabled = false; btn.innerHTML = '<span class="material-symbols-outlined">send</span> Envoyer';
    }
  });
}
window.openCompose = openCompose;
window.openComposeForCurrentLead = function() {
  var l = STATE.currentLead;
  if (!l) return;
  openCompose({ email: l.email, leadId: l._id, name: l.name, subject: 'Votre demande chez Pirabel Labs' });
};
window.requestReviewForCurrentLead = function() {
  var l = STATE.currentLead;
  if (!l) return;
  requestReview(l._id);
};


// ============ Charts ============
let charts = {};
function destroyChart(name) { if (charts[name]) { charts[name].destroy(); delete charts[name]; } }

// État vide propre : si pas de données, masque le canvas et affiche un message centre.
// Retourne true si VIDE (le rendu du chart doit alors être saute).
function chartEmpty(canvasId, isEmpty, msg, isError) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return true;
  var wrap = canvas.closest('.card__chart') || canvas.parentNode;
  var existing = wrap ? wrap.querySelector('.chart-empty') : null;
  if (isEmpty) {
    canvas.style.display = 'none';
    if (existing) existing.remove();
    if (wrap) {
      var el = document.createElement('div');
      el.className = 'chart-empty' + (isError ? ' chart-empty--error' : '');
      if (isError) el.setAttribute('role', 'alert');
      el.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">' + (isError ? 'error' : 'bar_chart') + '</span><span>' + escape(msg || 'Aucune donnée pour le moment') + '</span>';
      wrap.appendChild(el);
    }
    return true;
  } else {
    canvas.style.display = '';
    if (existing) existing.remove();
    return false;
  }
}
function chartDefaults() {
  return {
    plugins: { legend: { labels: { color: CHART_COLORS.text, font: { family: "Inter, system-ui, sans-serif", size: 11 } } }, tooltip: { backgroundColor: CHART_COLORS.tooltip || '#1a1a1a', titleColor: CHART_COLORS.tooltipText || '#ece9e7', bodyColor: CHART_COLORS.tooltipText || '#ece9e7', borderColor: CHART_COLORS.grid, borderWidth: 1, padding: 12, titleFont: { family: "Space Grotesk, system-ui, sans-serif", weight: 700 }, bodyFont: { family: "Inter, system-ui, sans-serif" } } },
    scales: { x: { ticks: { color: CHART_COLORS.textMuted, font: { family: "Inter, system-ui, sans-serif", size: 10 } }, grid: { color: CHART_COLORS.grid } }, y: { ticks: { color: CHART_COLORS.textMuted, font: { family: "Inter, system-ui, sans-serif", size: 10 } }, grid: { color: CHART_COLORS.grid } } },
    responsive: true, maintainAspectRatio: false,
  };
}

// last12Months ([{ _id: { y, m }, count }]) → 12 mois glissants, mois vides à 0.
function derniers12Mois(list) {
  var noms = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  var map = {};
  (Array.isArray(list) ? list : []).forEach(function (m) { if (m && m._id) map[m._id.y + '-' + m._id.m] = (map[m._id.y + '-' + m._id.m] || 0) + (Number(m.count) || 0); });
  var now = new Date(), labels = [], values = [];
  for (var i = 11; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    labels.push(noms[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2));
    values.push(map[d.getFullYear() + '-' + (d.getMonth() + 1)] || 0);
  }
  return { labels: labels, values: values };
}
function libelleService(id) { return id ? String(id) : 'Non précisé'; }


// ============ Thème clair / sombre ============
// Par défaut : thème sombre. Le choix manuel est mémorisé (localStorage).
function effectiveTheme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
function applyChartTheme(t) {
  var light = t === 'light';
  CHART_COLORS.text = light ? 'rgba(23,18,15,0.85)' : 'rgba(236,233,231,0.9)';
  CHART_COLORS.textMuted = light ? 'rgba(23,18,15,0.62)' : 'rgba(236,233,231,0.55)';
  CHART_COLORS.grid = light ? 'rgba(40,26,16,0.09)' : 'rgba(255,255,255,0.07)';
  CHART_COLORS.tooltip = light ? '#ffffff' : '#1a1a1a';
  CHART_COLORS.tooltipText = light ? '#17120f' : '#ece9e7';
  if (window.Chart && Chart.defaults) { Chart.defaults.color = CHART_COLORS.textMuted; Chart.defaults.borderColor = CHART_COLORS.grid; Chart.defaults.font.family = "Inter, system-ui, sans-serif"; }
}
function syncThemeUi() {
  var t = effectiveTheme(), btn = document.getElementById('themeToggle'), ic = document.getElementById('themeIcon');
  if (btn) btn.setAttribute('aria-label', t === 'light' ? 'Passer au thème sombre' : 'Passer au thème clair');
  if (ic) ic.textContent = t === 'light' ? 'dark_mode' : 'light_mode';
  applyChartTheme(t);
}
function rerenderCharts() {
  if (CURRENT_VIEW === 'analytics') renderAnalyticsCharts();
  else if (CURRENT_VIEW === 'dashboard' && STATE.traffic) drawTraffic(STATE.traffic);
  else if (CURRENT_VIEW === 'blog') loadBlog();
}
function toggleTheme() {
  var next = effectiveTheme() === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('pirabel-admin-theme', next); } catch (e) {}
  syncThemeUi();
  rerenderCharts();
}
function initTheme() {
  syncThemeUi();
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
}

// ============ Boutons « icône seule » ============
// Carrés, et nommés pour les lecteurs d'écran (aria-label repris du title).
function markIconButtons(root) {
  if (!root || !root.querySelectorAll) return;
  var list = root.matches && root.matches('.btn') ? [root] : [];
  root.querySelectorAll('.btn').forEach(function(b){ list.push(b); });
  list.forEach(function(b){
    var ic = b.querySelector('.material-symbols-outlined');
    var only = !!ic && b.children.length === 1 && b.textContent.trim() === ic.textContent.trim();
    b.classList.toggle('btn--icon', only);
    if (only) {
      ic.setAttribute('aria-hidden', 'true');
      if (!b.getAttribute('aria-label') && b.getAttribute('title')) b.setAttribute('aria-label', b.getAttribute('title'));
    }
  });
}
function initIconButtons() {
  markIconButtons(document.body);
  if (!('MutationObserver' in window)) return;
  new MutationObserver(function(muts){
    muts.forEach(function(m){ m.addedNodes.forEach(function(nd){ if (nd.nodeType === 1) markIconButtons(nd); }); });
  }).observe(document.body, { childList: true, subtree: true });
}
