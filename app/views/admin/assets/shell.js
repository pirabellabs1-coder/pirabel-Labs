// ============================================================================
// COQUILLE DE L'ADMINISTRATION
// Huit espaces, chacun avec ses onglets. Une vue = un bloc .view[data-view] dans la page.
// `load` (re)charge la vue ; `action` est le bouton principal affiché en haut à droite.
// ============================================================================
var SPACES = [
  { id: 'accueil', icon: 'home', label: 'Accueil', tabs: [
    { view: 'dashboard', label: 'Aujourd’hui', load: function () { loadHome(); } },
    { view: 'analytics', label: 'Statistiques', load: function () { loadAnalytics(); } },
  ] },
  { id: 'messagerie', icon: 'mail', label: 'Messagerie', count: ['emails', 'conversations'], tabs: [
    { view: 'inbox', label: 'Boîte mail', count: 'emails', load: function () { loadMail(); }, action: ['edit', 'Écrire', function () { openCompose(); }] },
    { view: 'conversations', label: 'Chat du site', count: 'conversations', load: function () { loadChatSessions(); } },
    { view: 'bulk-email', label: 'Campagnes', load: function () { initBulkEmail(); } },
    { view: 'emails', label: 'Journal d’envoi', load: function () { loadEmails(); } },
  ] },
  { id: 'ventes', icon: 'handshake', label: 'Ventes', count: ['prospects', 'rendezVous', 'aValider'], tabs: [
    { view: 'leads', label: 'Prospects', count: 'prospects', load: function () { loadLeads(); }, action: ['person_add', 'Ajouter', function () { showClientModal(false); }] },
    { view: 'prospection', label: 'Prospection IA', count: 'aValider', load: function () { loadProspection(); } },
    { view: 'numeros', label: 'Numéros', load: function () { loadNumeros(1); }, action: ['content_copy', 'Copier la liste', function () { nuCopyAll(document.getElementById('mainAction')); }] },
    { view: 'appointments', label: 'Rendez-vous', count: 'rendezVous', load: function () { loadAppointments(); }, action: ['link', 'Copier le lien', function () { copyText(location.origin + '/rdv', 'Lien de rendez-vous copié'); }] },
    { view: 'clients', label: 'Clients', load: function () { loadClients(); }, action: ['person_add', 'Ajouter', function () { showClientModal(false); }] },
  ] },
  { id: 'projets', icon: 'view_kanban', label: 'Projets', count: ['messages', 'taches'], tabs: [
    { view: 'projects', label: 'Projets clients', count: 'messages', load: function () { loadProjects(); }, action: ['add', 'Nouveau projet', function () { openNewProjectModal(); }] },
    { view: 'tasks', label: 'Tâches', count: 'taches', load: function () { loadTasks(); }, action: ['add', 'Nouvelle tâche', function () { openTaskEditor(); }] },
  ] },
  { id: 'finances', icon: 'account_balance_wallet', label: 'Finances', count: ['factures'], tabs: [
    { view: 'finances', label: 'Résumé', load: function () { loadFinOverview(); } },
    { view: 'quotes', label: 'Devis', load: function () { loadQuotes(); }, action: ['add', 'Nouveau devis', function () { openNewQuoteModal(); }] },
    { view: 'invoices', label: 'Factures', count: 'factures', load: function () { loadInvoices(); }, action: ['add', 'Nouvelle facture', function () { openNewInvoiceModal(); }] },
    { view: 'depenses', label: 'Dépenses', load: function () { loadComptabilite(); }, action: ['add', 'Saisir une charge', function () { cpSaisirCharge(); }] },
    { view: 'comptabilite', label: 'Comptabilité', load: function () { loadComptabilite(); } },
  ] },
  { id: 'contenu', icon: 'article', label: 'Contenu', count: ['commentaires', 'avis'], tabs: [
    { view: 'blog', label: 'Blog', load: function () { loadBlog(); }, action: ['add', 'Nouvel article', function () { openArticleEditor(); }] },
    { view: 'comments', label: 'Commentaires', count: 'commentaires', load: function () { loadComments(); } },
    { view: 'cases', label: 'Réalisations', load: function () { loadCases(); }, action: ['add', 'Nouvelle réalisation', function () { openCaseEditor(); }] },
    { view: 'reviews', label: 'Avis', count: 'avis', load: function () { loadReviews(); }, action: ['add_link', 'Demander un avis', function () { openReviewLink(); }] },
    { view: 'livres-blancs', label: 'Livres blancs', load: function () { loadLivresBlancsCMS(); loadLivresBlancs(); }, action: ['add', 'Nouveau', function () { openLBEditor(); }] },
    { view: 'gallery', label: 'Images', load: function () { loadGallery(); }, action: ['upload', 'Importer', function () { document.getElementById('galUpload').click(); }] },
  ] },
  { id: 'equipe', icon: 'groups', label: 'Équipe', count: ['candidatures'], tabs: [
    { view: 'team', label: 'Membres', load: function () { loadTeam(); }, action: ['person_add', 'Inviter', function () { openMemberEditor(); }] },
    { view: 'recrutement', label: 'Recrutement', count: 'candidatures', load: function () { loadRecrutement(); }, action: ['add', 'Nouvelle offre', function () { rcNouvelleOffre(); }] },
  ] },
  { id: 'ayaba', icon: 'auto_awesome', label: 'Ayaba', count: ['actions'], tabs: [
    { view: 'assistant', label: 'Ayaba', load: function () { initAssistant(); } },
  ] },
  { id: 'parametres', icon: 'settings', label: 'Paramètres', foot: true, tabs: [
    { view: 'settings', label: 'Paramètres', load: function () { loadSettings(); } },
  ] },
];
var CURRENT_VIEW = '';
var COUNTS = {};
var LAST_TAB = {};

function findView(view) {
  for (var i = 0; i < SPACES.length; i++) for (var j = 0; j < SPACES[i].tabs.length; j++)
    if (SPACES[i].tabs[j].view === view) return { space: SPACES[i], tab: SPACES[i].tabs[j] };
  return null;
}
function sumCounts(keys) { return [].concat(keys || []).reduce(function (n, k) { return n + (Number(COUNTS[k]) || 0); }, 0); }
function countTag(n) { return n ? '<span class="count">' + (n > 99 ? '99+' : n) + '</span>' : ''; }

function renderNav() {
  var cur = findView(CURRENT_VIEW);
  var item = function (s) {
    var on = cur && cur.space === s;
    return '<a class="nav__link" href="#' + (LAST_TAB[s.id] || s.tabs[0].view) + '"' + (on ? ' aria-current="page"' : '') + '>' +
      '<span class="material-symbols-outlined" aria-hidden="true">' + s.icon + '</span><span class="nav__text">' + s.label + '</span>' + countTag(sumCounts(s.count)) + '</a>';
  };
  document.getElementById('navMain').innerHTML = SPACES.filter(function (s) { return !s.foot; }).map(item).join('');
  document.getElementById('navFoot').innerHTML = SPACES.filter(function (s) { return s.foot; }).map(item).join('');
  if (!cur) return;
  document.getElementById('tabs').innerHTML = cur.space.tabs.length < 2 ? '' : cur.space.tabs.map(function (t) {
    return '<a class="tab" href="#' + t.view + '"' + (t.view === CURRENT_VIEW ? ' aria-current="page"' : '') + '>' + t.label + countTag(sumCounts(t.count)) + '</a>';
  }).join('');
}

// L'adresse (#vue) est la seule source de vérité : liens, retour arrière et favoris fonctionnent.
function setView(view) { if (location.hash === '#' + view) showView(view); else location.hash = view; }
function showView(view) {
  var f = findView(view) || findView('dashboard');
  view = f.tab.view;
  var changed = view !== CURRENT_VIEW;
  CURRENT_VIEW = view; LAST_TAB[f.space.id] = view;
  document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('is-active', v.dataset.view === view); });
  document.body.dataset.view = view;
  document.getElementById('pageTitle').textContent = f.space.label;
  document.title = f.tab.label + ' · Pirabel Labs';
  var a = f.tab.action, btn = document.getElementById('mainAction');
  btn.hidden = !a;
  if (a) { btn.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">' + a[0] + '</span><span>' + a[1] + '</span>'; btn.onclick = a[2]; }
  document.getElementById('finCpBar').hidden = !(view === 'depenses' || view === 'comptabilite');
  renderNav();
  closeSidebar();
  if (changed) { window.scrollTo(0, 0); closeDetail(); }
  var on = document.querySelector('#tabs [aria-current]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  f.tab.load();
}
function reloadView() { var f = findView(CURRENT_VIEW); if (f) f.tab.load(); }

async function refreshCounts() {
  try { COUNTS = await api('/api/admin/sidebar-counts'); renderNav(); if (CURRENT_VIEW === 'dashboard') renderTodo(); }
  catch (e) { if (COUNTS.emails === undefined) document.getElementById('todo').innerHTML = '<div class="empty empty--error">' + escape(e.message) + '</div>'; }
}
// Les modules signalent un changement de leur compteur sans recharger les autres.
function setCount(key, n) { COUNTS[key] = Number(n) || 0; renderNav(); }
function updateCmBadge(n) { setCount('commentaires', n); }
function updateCsBadge(n) { setCount('conversations', n); }
function refreshApptBadge(n) { setCount('rendezVous', n); }
function rcBadge(n) { setCount('candidatures', n); }

function copyText(text, msg) {
  navigator.clipboard.writeText(text).then(function () { toast(msg || 'Copié', 'success'); }, function () { window.prompt('Copiez ce texte :', text); });
}

// ---------------------------------------------------------------- menu mobile
function openSidebar() { document.body.classList.add('nav-open'); document.getElementById('burgerBtn').setAttribute('aria-expanded', 'true'); var l = document.querySelector('.nav__link'); if (l) l.focus(); }
function closeSidebar() { document.body.classList.remove('nav-open'); document.getElementById('burgerBtn').setAttribute('aria-expanded', 'false'); }

// ---------------------------------------------------------------- paramètres
function loadSettings() {
  var u = STATE.user || {};
  document.getElementById('settingsName').textContent = u.name || '—';
  document.getElementById('settingsEmail').textContent = u.email || '—';
  document.getElementById('pwdUser').value = u.email || '';
  renderBoxSettings();
}
async function checkEmailSetup() {
  var box = document.getElementById('emailStatus'); box.textContent = 'Vérification…';
  try {
    var d = await api('/api/admin/email-status');
    box.innerHTML = (d.resendKeyConfigured ? '<span class="t-success">Envoi configuré</span>' : '<span class="t-danger">Clé d’envoi manquante</span>') + ' · depuis ' + escape(d.fromEmail);
  } catch (e) { box.innerHTML = '<span class="t-danger">' + escape(e.message) + '</span>'; }
}
async function sendTestMail() {
  var to = document.getElementById('emailTestTo').value.trim(), box = document.getElementById('emailStatus');
  if (!to) { toast('Saisissez une adresse', 'error'); return; }
  box.textContent = 'Envoi…';
  try {
    var d = await api('/api/admin/test-email', { method: 'POST', body: { to: to } });
    box.innerHTML = d.success ? '<span class="t-success">Test envoyé à ' + escape(to) + '</span>' : '<span class="t-danger">Échec : ' + escape(d.resendError || d.hint || 'erreur inconnue') + '</span>';
  } catch (e) { box.innerHTML = '<span class="t-danger">' + escape(e.message) + '</span>'; }
}
async function changePassword(e) {
  e.preventDefault();
  var msg = document.getElementById('pwdMsg'), btn = document.getElementById('pwdBtn');
  var cur = document.getElementById('pwdCurrent'), nx = document.getElementById('pwdNext'), cf = document.getElementById('pwdConfirm');
  var say = function (t, ok) { msg.className = ok ? 't-success' : 't-danger'; msg.textContent = t; };
  if (nx.value.length < 12) return say('12 caractères minimum, avec une lettre et un chiffre.');
  if (nx.value !== cf.value) return say('Les deux mots de passe sont différents.');
  btn.disabled = true;
  try {
    await api('/api/admin/account/password', { method: 'POST', body: { current: cur.value, next: nx.value, confirm: cf.value } });
    e.target.reset(); say('Mot de passe changé. Vos autres sessions sont fermées.', true);
  } catch (err) { say(err.message); } finally { btn.disabled = false; }
}

// ---------------------------------------------------------------- démarrage
async function logout() {
  try { await api('/api/admin/logout', { method: 'POST' }); } catch (e) { /* session déjà fermée */ }
  window.location.href = '/' + (window.ADMIN_PATH || 'pirabel-admin-7x9k2m');
}
async function init() {
  initTheme(); initIconButtons();
  var on = function (id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  on('burgerBtn', 'click', openSidebar); on('navBackdrop', 'click', closeSidebar);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSidebar(); if (![].some.call(document.querySelectorAll('.modal'), function (m) { return m.getClientRects().length; })) closeDetail(); } });
  on('refreshBtn', 'click', function () { reloadView(); refreshCounts(); });
  on('logoutBtn', 'click', logout);
  on('detailClose', 'click', closeDetail); on('detailSave', 'click', saveDetail); on('detailDelete', 'click', deleteDetail);
  on('leadsSearch', 'input', function (e) { STATE.search = e.target.value; renderLeadsTable(); });
  on('leadsStatusFilter', 'change', function (e) { STATE.filterStatus = e.target.value; renderLeadsTable(); });
  on('leadsServiceFilter', 'change', function (e) { STATE.filterService = e.target.value; renderLeadsTable(); });
  on('leadsSourceFilter', 'change', function (e) { STATE.filterSource = e.target.value; renderLeadsTable(); });
  on('lbFilter', 'change', loadLivresBlancs); on('lbExport', 'click', exportLivresBlancs); on('lbBulkEmail', 'click', mailLivresBlancs);
  on('lbSelectAll', 'change', function (e) { document.querySelectorAll('.lb-checkbox').forEach(function (c) { c.checked = e.target.checked; }); updateLbSelection(); });
  on('bulkPreview', 'click', bulkPreview); on('bulkSend', 'click', bulkSend);
  on('galUpload', 'change', function (e) { uploadFiles(e.target.files); e.target.value = ''; });
  on('pwdForm', 'submit', changePassword); on('emailCheckBtn', 'click', checkEmailSetup); on('emailTestBtn', 'click', sendTestMail);

  try { var me = await api('/api/admin/me'); STATE.user = me.user || me; } catch (e) { return; }   // redirigé vers la connexion
  document.getElementById('userName').textContent = STATE.user.name || STATE.user.email;
  document.getElementById('userAvatar').textContent = (STATE.user.name || STATE.user.email || 'P').charAt(0).toUpperCase();
  window.addEventListener('hashchange', function () { showView(location.hash.slice(1)); });
  showView(location.hash.slice(1) || 'dashboard');
  refreshCounts();
  // Chaque minute : les compteurs, et les rendez-vous si on les regarde (un client a pu modifier le sien).
  setInterval(function () {
    if (document.hidden) return;
    refreshCounts();
    if (CURRENT_VIEW === 'appointments' && !document.getElementById('apptEditModal')) loadAppointments(APPT_STATUS);
  }, 60000);
}
document.addEventListener('DOMContentLoaded', init);
