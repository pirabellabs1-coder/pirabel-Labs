// ============ ACCUEIL : ce qu'il y a à faire, puis l'essentiel en chiffres ============
var TODO = [
  ['emails', 'mail', 'e-mail à traiter', 'e-mails à traiter', 'inbox'],
  ['actions', 'auto_awesome', 'action d’Ayaba à confirmer', 'actions d’Ayaba à confirmer', 'assistant'],
  ['rendezVous', 'event', 'demande de rendez-vous', 'demandes de rendez-vous', 'appointments'],
  ['prospects', 'person', 'nouveau prospect du site', 'nouveaux prospects du site', 'leads'],
  ['messages', 'forum', 'message client non lu', 'messages clients non lus', 'projects'],
  ['factures', 'receipt_long', 'facture en retard', 'factures en retard', 'invoices'],
  ['taches', 'task_alt', 'tâche en retard', 'tâches en retard', 'tasks'],
  ['aValider', 'travel_explore', 'adresse de prospection à valider', 'adresses de prospection à valider', 'prospection'],
  ['conversations', 'chat', 'conversation du site non lue', 'conversations du site non lues', 'conversations'],
  ['commentaires', 'comment', 'commentaire à modérer', 'commentaires à modérer', 'comments'],
  ['avis', 'star', 'avis à modérer', 'avis à modérer', 'reviews'],
  ['candidatures', 'badge', 'candidature non lue', 'candidatures non lues', 'recrutement'],
];
function renderTodo() {
  var box = document.getElementById('todo'); if (!box) return;
  if (COUNTS.emails === undefined) return;
  var rows = TODO.filter(function (t) { return COUNTS[t[0]] > 0; }).map(function (t) {
    var n = COUNTS[t[0]];
    return '<a class="todo" href="#' + t[4] + '"><span class="material-symbols-outlined" aria-hidden="true">' + t[1] + '</span><span><strong>' + n + '</strong> ' + (n > 1 ? t[3] : t[2]) + '</span><span class="material-symbols-outlined todo__go" aria-hidden="true">chevron_right</span></a>';
  });
  if (COUNTS.boitesEnErreur) rows.unshift('<a class="todo todo--alert" href="#inbox"><span class="material-symbols-outlined" aria-hidden="true">error</span><span>Une boîte mail ne répond plus</span><span class="material-symbols-outlined todo__go" aria-hidden="true">chevron_right</span></a>');
  if (!COUNTS.boites) rows.push('<a class="todo" href="#inbox"><span class="material-symbols-outlined" aria-hidden="true">add_link</span><span>Brancher votre boîte mail</span><span class="material-symbols-outlined todo__go" aria-hidden="true">chevron_right</span></a>');
  box.innerHTML = rows.length ? rows.join('') : '<div class="empty"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span>Tout est à jour</div>';
}

function stat(value, label, trend, view) {
  var t = trend && trend.txt && trend.txt !== 'stable' ? '<span class="kpi__trend' + (trend.down ? ' kpi__trend--down' : '') + '">' + trend.txt + '</span>' : '';
  var inner = '<div class="kpi__value">' + value + t + '</div><div class="kpi__label">' + label + '</div>';
  return view ? '<a class="kpi" href="#' + view + '">' + inner + '</a>' : '<div class="kpi">' + inner + '</div>';
}
// Évolution par rapport à la période précédente, en % fr-FR.
function evolutionTxt(cur, prev) {
  cur = Number(cur) || 0; prev = Number(prev);
  if (!isFinite(prev) || !prev) return { txt: '', down: false };
  var ev = Math.round(((cur - prev) / prev) * 1000) / 10;
  return { txt: ev ? (ev > 0 ? '+' : '−') + fmtNb(Math.abs(ev), 0) + ' %' : 'stable', down: ev < 0 };
}

async function loadHome() {
  renderTodo();
  var box = document.getElementById('homeStats');
  var now = new Date(), per = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  var safe = function (p) { return p.catch(function (e) { return { error: e.message }; }); };
  var r = await Promise.all([safe(api('/api/admin/traffic')), safe(api('/api/admin/stats')), safe(api('/api/admin/comptabilite?periode=' + per)), safe(api('/api/admin/leads'))]);
  var t = r[0], s = r[1], c = r[2], l = r[3];
  var out = [];
  var v30 = t.last30 || {}, k = s.kpis || {};
  out.push(stat(t.error ? kpiErr(t.error) : fmtNb(v30.uniqueVisitors), 'Visiteurs, 30 jours', null, 'analytics'));
  out.push(stat(s.error ? kpiErr(s.error) : fmtNb(k.last30), 'Prospects, 30 jours', evolutionTxt(k.last30, k.prev30), 'leads'));
  // Une valeur par devise : jamais d'addition entre devises.
  var pd = c.parDevise || {}, devs = Object.keys(pd).filter(function (d) { return pd[d].ca || pd[d].creances; });
  if (!devs.length) devs = [Object.keys(pd)[0] || 'EUR'];
  devs.forEach(function (d) {
    var x = pd[d] || {}, tag = devs.length > 1 ? ' (' + d + ')' : '';
    out.push(stat(c.error ? kpiErr(c.error) : moneyFmt(x.ca, d), 'Encaissé ce mois' + tag, null, 'finances'));
    out.push(stat(c.error ? kpiErr(c.error) : moneyFmt(x.creances, d), 'Reste à encaisser' + tag, null, 'invoices'));
  });
  box.innerHTML = out.join('');
  STATE.leads = Array.isArray(l.leads) ? l.leads : STATE.leads;
  document.getElementById('recentLeads').innerHTML = l.error ? '<div class="empty empty--error">' + escape(l.error) + '</div>' : (STATE.leads.slice(0, 5).map(function (x) {
    return '<button type="button" class="line" onclick="openDetail(\'' + x._id + '\')"><span class="line__main"><strong>' + escape(x.name) + '</strong><small>' + escape(x.service || x.email || '') + '</small></span>' + statusBadge(x.status || 'nouveau') + '</button>';
  }).join('') || '<div class="empty">Aucun prospect</div>');
  drawTraffic(t);
}
// Rafraîchissement demandé par la fiche prospect après une modification.
function renderRecentLeads() { if (CURRENT_VIEW === 'dashboard') loadHome(); }
function loadStats() { STATE.stats = null; }

function lineSet(label, data, color) { return { label: label, data: data, borderColor: color, backgroundColor: color, borderWidth: 2, fill: false, tension: 0.3, pointRadius: 0, pointHoverRadius: 4 }; }
function drawTraffic(t) {
  STATE.traffic = t;
  destroyChart('traffic');
  var ctx = document.getElementById('chartTraffic'); if (!ctx) return;
  if (t.error) { chartEmpty('chartTraffic', true, t.error, true); return; }
  var series = Array.isArray(t.series) ? t.series : [];
  var day = function (d) { var p = String(d.day || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; };
  var visitors = series.map(function (d) { return Number(d.uniqueVisitors) || 0; });
  if (chartEmpty('chartTraffic', !visitors.some(Boolean), 'Aucune visite pour l’instant')) return;
  var o = chartDefaults(); o.plugins.legend.display = false; o.interaction = { mode: 'index', intersect: false };
  o.scales.x.grid.display = false; o.scales.x.ticks.maxTicksLimit = 7; o.scales.x.ticks.maxRotation = 0; o.scales.y.beginAtZero = true; o.scales.y.ticks.maxTicksLimit = 4;
  charts.traffic = new Chart(ctx, { type: 'line', data: { labels: series.map(day), datasets: [lineSet('Visiteurs', visitors, CHART_COLORS.primary)] }, options: o });
}

// ============ STATISTIQUES ============
async function loadAnalytics() {
  var box = document.getElementById('anaStats');
  try {
    var r = await Promise.all([api('/api/admin/stats'), api('/api/admin/traffic').catch(function () { return {}; })]);
    STATE.stats = r[0]; var k = r[0].kpis || {}, v = r[1].last30 || {};
    box.innerHTML = stat(fmtNb(k.total), 'Prospects au total') + stat(fmtNb(k.converted), 'Devenus clients') + stat(fmtPct(k.conversionRate), 'Conversion') +
      stat(fmtNb(v.pageviews), 'Pages vues, 30 jours') + stat(fmtNb(v.whatsappClicks), 'Clics WhatsApp, 30 jours');
    renderAnalyticsCharts();
  } catch (e) {
    box.innerHTML = '<div class="empty empty--error">' + escape(e.message) + '</div>';
    ['chartTrend', 'chartServices', 'chartSources', 'chartStatus'].forEach(function (id) { destroyChart(id); chartEmpty(id, true, 'Indisponible', true); });
  }
}
function bars(id, rows, horizontal) {
  destroyChart(id);
  if (chartEmpty(id, !rows.some(function (r) { return r[1]; }))) return;
  var o = chartDefaults(); o.plugins.legend.display = false;
  var val = horizontal ? o.scales.x : o.scales.y, cat = horizontal ? o.scales.y : o.scales.x;
  cat.grid.display = false; val.beginAtZero = true; val.ticks.precision = 0; val.ticks.maxTicksLimit = 5;
  if (horizontal) o.indexAxis = 'y';
  charts[id] = new Chart(document.getElementById(id), { type: 'bar', data: { labels: rows.map(function (r) { return r[0]; }), datasets: [{ data: rows.map(function (r) { return r[1]; }), backgroundColor: CHART_COLORS.primary, borderRadius: 4, maxBarThickness: 22 }] }, options: o });
}
function renderAnalyticsCharts() {
  var s = STATE.stats; if (!s) return;
  var m = derniers12Mois(s.last12Months);
  var list = function (a, name) { return (a || []).slice(0, 8).map(function (d) { return [name(d._id), Number(d.count) || 0]; }); };
  bars('chartTrend', m.labels.map(function (x, i) { return [x, m.values[i]]; }));
  bars('chartServices', list(s.byService, libelleService), true);
  bars('chartSources', list(s.bySource, function (x) { return x || 'Direct'; }), true);
  bars('chartStatus', list(s.byStatus, function (x) { return STATUS_LABELS[x] || x; }), true);
}
