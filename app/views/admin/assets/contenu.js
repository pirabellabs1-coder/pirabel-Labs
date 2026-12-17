// ============ Commentaires (modération) ============
var CM_STATUS = 'en_attente';
async function loadComments(status, btn) {
  if (typeof status === 'string') CM_STATUS = status;
  var box = document.getElementById('commentsList');
  if (!box) return;
  if (btn) { document.querySelectorAll('#cmFilters button').forEach(function(b){ b.classList.remove('is-active'); }); btn.classList.add('is-active'); }
  box.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    var data = await api('/api/admin/comments' + (CM_STATUS ? '?status=' + CM_STATUS : ''));
    var list = data.comments || [];
    updateCmBadge((data.counts || {}).en_attente || 0);
    if (!list.length) { box.innerHTML = '<div class="empty"><span class="material-symbols-outlined">forum</span><p>Aucun commentaire ' + (CM_STATUS === 'en_attente' ? 'en attente' : (CM_STATUS === 'approuve' ? 'approuvé' : '')) + '.</p></div>'; return; }
    box.innerHTML = list.map(function(c){
      var st = c.status === 'approuve' ? '<span style="color:var(--success);">● Approuvé</span>' : (c.status === 'rejete' ? '<span style="color:var(--danger);">● Rejeté</span>' : '<span style="color:var(--warning);">● En attente</span>');
      var actions = '';
      if (c.status !== 'approuve') actions += '<button class="btn btn--sm" onclick="moderateComment(\'' + c._id + '\',\'approuve\')"><span class="material-symbols-outlined">check</span> Approuver</button> ';
      if (c.status !== 'rejete') actions += '<button class="btn btn--ghost btn--sm" onclick="moderateComment(\'' + c._id + '\',\'rejete\')"><span class="material-symbols-outlined">block</span> Rejeter</button> ';
      actions += '<button class="btn btn--ghost btn--sm btn--danger" onclick="deleteComment(\'' + c._id + '\')" title="Supprimer"><span class="material-symbols-outlined">delete</span></button>';
      return '<div class="card" style="margin-bottom:.8rem;padding:1rem 1.2rem;">' +
        '<div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:.35rem;">' +
        '<div><strong>' + escape(c.author) + '</strong> ' + (c.email ? '<span style="color:var(--text-muted);font-size:.76rem;">&lt;' + escape(c.email) + '&gt;</span>' : '') + ' &middot; ' + st + '</div>' +
        '<div style="font-size:.76rem;color:var(--text-muted);">' + fmtDate(c.createdAt) + '</div></div>' +
        '<div style="font-size:.8rem;color:var(--text-muted);margin-bottom:.5rem;">sur «&nbsp;<a href="/blog/' + escape(c.articleSlug) + '" target="_blank" rel="noopener" style="color:var(--accent);">' + escape(c.articleTitle || c.articleSlug) + '</a>&nbsp;»</div>' +
        '<p style="margin:0 0 .8rem;color:var(--text);white-space:pre-wrap;line-height:1.55;">' + escape(c.content) + '</p>' +
        '<div class="row">' + actions + '</div></div>';
    }).join('');
  } catch(e) { box.innerHTML = '<div class="empty">Erreur de chargement</div>'; }
}
async function moderateComment(id, status) {
  try { await api('/api/admin/comments/' + id, { method: 'PATCH', body: { status: status } }); toast(status === 'approuve' ? 'Commentaire approuvé ✓' : 'Commentaire rejeté', 'success'); loadComments(); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}
async function deleteComment(id) {
  if (!confirm('Supprimer définitivement ce commentaire ?')) return;
  try { await api('/api/admin/comments/' + id, { method: 'DELETE' }); toast('Commentaire supprimé', 'success'); loadComments(); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}


// ============ BLOG / CMS ============
var _bCharts = {};
function _destroyBChart(id) { if (_bCharts[id]) { _bCharts[id].destroy(); delete _bCharts[id]; } }

async function loadBlog() {
  var tbody = document.getElementById('blogTableBody');
  if (!tbody) return;
  // Charger articles + stats en parallèle
  var [dataArts, dataStats] = await Promise.all([
    api('/api/admin/articles').catch(() => ({ articles: [] })),
    api('/api/admin/blog-stats').catch(() => null),
  ]);
  var arts = dataArts.articles || [];

  // --- KPIs ---
  if (dataStats && dataStats.kpi) {
    var k = dataStats.kpi;
    var fmtV = function(n){ return n >= 1000 ? (n/1000).toFixed(1)+'k' : String(n); };
    var el = function(id, v){ var e = document.getElementById(id); if(e) e.textContent = v; };
    el('bKpiTotal', k.total || 0);
    el('bKpiPublie', k.publie || 0);
    el('bKpiViews', fmtV(k.totalViews || 0));
    el('bKpiRead', (k.avgReadTime || 0) + ' min');
    el('bKpiBrouillon', k.brouillon || 0);
  }

  // --- Graphes ---
  var ORANGE = CHART_COLORS.primary, MUTED = CHART_COLORS.grid, TEXT = CHART_COLORS.textMuted;
  var baseOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: {} } }, scales: { x: { ticks: { color: TEXT, font: { size: 10 } }, grid: { color: MUTED } }, y: { ticks: { color: TEXT, font: { size: 10 } }, grid: { color: MUTED } } } };
  var noScale = JSON.parse(JSON.stringify(baseOpts)); noScale.scales = {};

  if (dataStats) {
    // 1. Top 10 articles (vues)
    _destroyBChart('bChartTop10');
    var c1 = document.getElementById('bChartTop10');
    if (c1 && dataStats.top10 && dataStats.top10.length) {
      var t10 = dataStats.top10.slice().reverse();
      var opts1 = JSON.parse(JSON.stringify(baseOpts));
      opts1.indexAxis = 'y'; opts1.plugins.legend.display = false;
      opts1.scales.x.ticks.callback = function(v){ return v >= 1000 ? (v/1000).toFixed(1)+'k' : v; };
      _bCharts['bChartTop10'] = new Chart(c1, { type: 'bar', data: {
        labels: t10.map(function(a){ return a.title.length > 28 ? a.title.slice(0,28)+'…' : a.title; }),
        datasets: [{ data: t10.map(function(a){ return a.views; }), backgroundColor: ORANGE, borderRadius: 4 }]
      }, options: opts1 });
    }

    // 2. Vues par catégorie (donut)
    _destroyBChart('bChartCat');
    var c2 = document.getElementById('bChartCat');
    if (c2 && dataStats.byCategory) {
      var cats = Object.keys(dataStats.byCategory); var cvals = cats.map(function(c){ return dataStats.byCategory[c]; });
      var palette = ['#FF5500','#FF8C42','#FFB347','#4ade80','#60a5fa','#c084fc','#f472b6'];
      var opts2 = JSON.parse(JSON.stringify(noScale)); opts2.plugins.legend = { display: true, position: 'right', labels: { color: TEXT, font: { size: 11 }, boxWidth: 12 } };
      _bCharts['bChartCat'] = new Chart(c2, { type: 'doughnut', data: { labels: cats, datasets: [{ data: cvals, backgroundColor: palette.slice(0, cats.length), borderWidth: 0 }] }, options: opts2 });
    }
  }

  // --- Tableau ---
  if (!arts.length) { tbody.innerHTML = '<tr><td colspan="7" class="empty"><span class="material-symbols-outlined">article</span><p>Aucun article. Cliquez « Nouvel article ».</p></td></tr>'; return; }
  tbody.innerHTML = arts.map(function(a){
    var badge = a.status === 'publie'
      ? '<span class="badge badge--success">Publié</span>'
      : '<span class="badge badge--neutral">Brouillon</span>';
    return '<tr>' +
      '<td><strong>' + escape(a.title) + '</strong><br><span style="font-size:.72rem;color:var(--text-muted);">/blog/' + escape(a.slug) + '</span></td>' +
      '<td>' + escape(a.category || '--') + '</td>' +
      '<td>' + badge + '</td>' +
      '<td style="font-weight:700;color:var(--accent);">' + (a.views || 0) + '</td>' +
      '<td style="font-size:.82rem;color:var(--text-muted);">' + (a.readTime ? a.readTime + ' min' : '--') + '</td>' +
      '<td style="font-size:.8rem;">' + fmtDate(a.updatedAt) + '</td>' +
      '<td style="text-align:right;white-space:nowrap;">' +
        '<a href="/blog/' + escape(a.slug) + (a.status === 'publie' ? '' : '?preview=1') + '" target="_blank" rel="noopener" class="btn btn--ghost btn--sm" title="' + (a.status === 'publie' ? 'Voir sur le site' : 'Aperçu') + '"><span class="material-symbols-outlined">' + (a.status === 'publie' ? 'open_in_new' : 'visibility') + '</span></a> ' +
        '<button class="btn btn--ghost btn--sm" onclick="openArticleEditor(\'' + a._id + '\')" title="Modifier"><span class="material-symbols-outlined">edit</span></button> ' +
        '<button class="btn btn--ghost btn--sm btn--danger" onclick="deleteArticle(\'' + a._id + '\')" title="Supprimer"><span class="material-symbols-outlined">delete</span></button>' +
      '</td></tr>';
  }).join('');
}

async function openArticleEditor(id) {
  var art = { title:'', slug:'', category:'Marketing', excerpt:'', content:'', featuredImage:'', imageAlt:'', seoTitle:'', metaDescription:'', status:'brouillon' };
  if (id) { try { var d = await api('/api/admin/articles/' + id); art = d.article; } catch(e) { toast('Article introuvable', 'error'); return; } }
  var old = document.getElementById('artModal'); if (old) old.remove();
  var m = document.createElement('div'); m.id = 'artModal';
  m.className = 'modal';
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:0.6rem 0.8rem;border-radius:var(--r-sm);font-size:0.9rem;';
  function f(label, inner){ return '<label style="display:block;font-size:0.78rem;font-weight:600;margin:0.9rem 0 0.35rem;color:var(--text-muted);font-family:var(--font-ui);">' + label + '</label>' + inner; }
  m.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:44rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.3rem;">' +
      '<div class="modal__title">' + (id ? 'Modifier l\'article' : 'Nouvel article') + '</div>' +
      '<button id="amClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    f('Titre', '<input id="amTitle" style="' + inp + '" value="' + escape(art.title) + '">') +
    f('Catégorie', '<input id="amCat" style="' + inp + '" value="' + escape(art.category || '') + '">') +
    f('Extrait (chapô — résumé court)', '<textarea id="amExcerpt" rows="2" style="' + inp + 'resize:vertical;">' + escape(art.excerpt || '') + '</textarea>') +
    f('Image à la une', '<div style="display:flex;gap:.5rem;align-items:center;"><input id="amImg" placeholder="URL, ou téléversez →" style="' + inp + '" value="' + escape(art.featuredImage || '') + '"><button class="btn btn--ghost btn--sm" id="amUpload" type="button"><span class="material-symbols-outlined">upload</span></button><input type="file" id="amFile" accept="image/*" style="display:none;"></div><div id="amImgPrev" style="margin-top:.5rem;">' + (art.featuredImage ? '<img src="' + escape(art.featuredImage) + '" style="max-height:90px;border-radius:8px;">' : '') + '</div>') +
    f('Texte alternatif de l\'image', '<input id="amAlt" style="' + inp + '" value="' + escape(art.imageAlt || '') + '">') +
    f('Contenu (HTML : &lt;h2&gt; &lt;p&gt; &lt;ul&gt;&lt;li&gt; &lt;a&gt; &lt;img&gt; …)', '<textarea id="amContent" rows="12" style="' + inp + 'font-family:monospace;font-size:0.82rem;resize:vertical;">' + escape(art.content || '') + '</textarea>') +
    '<div style="border-top:1px solid var(--border);margin:1.2rem 0 0.2rem;padding-top:0.6rem;font-size:0.8rem;color:var(--accent);font-weight:800;letter-spacing:.05em;">RÉFÉRENCEMENT (SEO)</div>' +
    f('Titre SEO (balise titre Google)', '<input id="amSeoTitle" style="' + inp + '" placeholder="Par défaut : le titre de l\'article" value="' + escape(art.seoTitle || '') + '"> <span id="amSeoTitleLen" style="font-size:.7rem;color:var(--text-muted);"></span>') +
    f('Meta description', '<textarea id="amMeta" rows="2" style="' + inp + 'resize:vertical;" placeholder="Idéal : 150-160 caractères">' + escape(art.metaDescription || '') + '</textarea> <span id="amMetaLen" style="font-size:.7rem;color:var(--text-muted);"></span>') +
    f('Slug (adresse de la page)', '<input id="amSlug" style="' + inp + '" placeholder="auto depuis le titre" value="' + escape(art.slug || '') + '">') +
    f('Statut', '<select id="amStatus" style="' + inp + '"><option value="brouillon"' + (art.status!=='publie'?' selected':'') + '>Brouillon (non visible)</option><option value="publie"' + (art.status==='publie'?' selected':'') + '>Publié (visible sur le site)</option></select>') +
    '<div class="modal__foot">' +
      '<button class="btn btn--ghost btn--sm" id="amCancel">Annuler</button>' +
      '<button class="btn btn--sm" id="amSave"><span class="material-symbols-outlined">save</span> Enregistrer</button>' +
    '</div></div>';
  document.body.appendChild(m);
  if (id) m.dataset.id = id;
  function close(){ m.remove(); }
  m.addEventListener('click', function(e){ if (e.target === m) close(); });
  document.getElementById('amClose').addEventListener('click', close);
  document.getElementById('amCancel').addEventListener('click', close);
  function upd(){ var st=(document.getElementById('amSeoTitle').value||document.getElementById('amTitle').value); document.getElementById('amSeoTitleLen').textContent=st.length+' car.'; document.getElementById('amMetaLen').textContent=document.getElementById('amMeta').value.length+' car.'; }
  ['amSeoTitle','amMeta','amTitle'].forEach(function(idd){ document.getElementById(idd).addEventListener('input', upd); }); upd();
  document.getElementById('amUpload').addEventListener('click', function(){ document.getElementById('amFile').click(); });
  document.getElementById('amFile').addEventListener('change', function(e){
    var file = e.target.files[0]; if (!file) return;
    if (file.size > 2*1024*1024) { toast('Image trop lourde (max 2 Mo)', 'error'); return; }
    var rd = new FileReader();
    rd.onload = async function(){
      try {
        var up = await api('/api/admin/media', { method:'POST', body:{ data: rd.result, filename: file.name, alt: document.getElementById('amAlt').value, folder:'blog' } });
        var url = '/media/' + up.media._id;
        document.getElementById('amImg').value = url;
        document.getElementById('amImgPrev').innerHTML = '<img src="' + url + '" style="max-height:90px;border-radius:8px;">';
        toast('Image téléversée', 'success');
      } catch(err){ toast(err.message || 'Échec upload', 'error'); }
    };
    rd.readAsDataURL(file);
  });
  document.getElementById('amSave').addEventListener('click', async function(){
    var payload = {
      title: document.getElementById('amTitle').value.trim(),
      category: document.getElementById('amCat').value.trim(),
      excerpt: document.getElementById('amExcerpt').value,
      featuredImage: document.getElementById('amImg').value.trim(),
      imageAlt: document.getElementById('amAlt').value.trim(),
      content: document.getElementById('amContent').value,
      seoTitle: document.getElementById('amSeoTitle').value.trim(),
      metaDescription: document.getElementById('amMeta').value.trim(),
      slug: document.getElementById('amSlug').value.trim(),
      status: document.getElementById('amStatus').value
    };
    if (!payload.title || payload.title.length < 3) { toast('Titre requis (3 caractères min)', 'error'); return; }
    var btn = document.getElementById('amSave'); btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span> ...';
    try {
      if (m.dataset.id) await api('/api/admin/articles/' + m.dataset.id, { method:'PATCH', body: payload });
      else await api('/api/admin/articles', { method:'POST', body: payload });
      toast('Article enregistré ✓', 'success'); close(); loadBlog();
    } catch(err){ toast(err.message || 'Erreur', 'error'); btn.disabled=false; btn.innerHTML='<span class="material-symbols-outlined">save</span> Enregistrer'; }
  });
}
window.openArticleEditor = openArticleEditor;

async function deleteArticle(id) {
  if (!confirm('Supprimer cet article définitivement ?')) return;
  try { await api('/api/admin/articles/' + id, { method:'DELETE' }); toast('Article supprimé', 'success'); loadBlog(); }
  catch(e){ toast('Erreur suppression', 'error'); }
}
window.deleteArticle = deleteArticle;

// ============ ETUDES DE CAS ============
async function loadCases() {
  var tbody = document.getElementById('casesTableBody');
  if (!tbody) return;
  try {
    var data = await api('/api/admin/case-studies');
    var cs = data.cases || [];
    if (!cs.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty"><span class="material-symbols-outlined">workspaces</span><p>Aucune étude de cas. Cliquez « Nouveau cas client ».</p></td></tr>'; return; }
    tbody.innerHTML = cs.map(function(c){
      var badge = c.status === 'publie'
        ? '<span class="badge badge--success">Publié</span>'
        : '<span class="badge badge--neutral">Brouillon</span>';
      var sub = [c.sector, c.location].filter(Boolean).join(' · ');
      return '<tr><td><strong>' + escape(c.title) + '</strong><br><span style="font-size:.72rem;color:var(--text-muted);">/realisations/' + escape(c.slug) + '</span></td>' +
        '<td>' + escape(sub || '--') + '</td><td>' + badge + '</td><td style="font-size:.8rem;">' + fmtDate(c.updatedAt) + '</td>' +
        '<td style="text-align:right;white-space:nowrap;">' +
          (c.status === 'publie' ? '<a href="/realisations/' + escape(c.slug) + '" target="_blank" rel="noopener" class="btn btn--ghost btn--sm" title="Voir"><span class="material-symbols-outlined">open_in_new</span></a> ' : '') +
          '<button class="btn btn--ghost btn--sm" onclick="openCaseEditor(\'' + c._id + '\')" title="Modifier"><span class="material-symbols-outlined">edit</span></button> ' +
          '<button class="btn btn--ghost btn--sm btn--danger" onclick="deleteCase(\'' + c._id + '\')" title="Supprimer"><span class="material-symbols-outlined">delete</span></button></td></tr>';
    }).join('');
  } catch(e) { tbody.innerHTML = '<tr><td colspan="5" class="empty">Erreur de chargement</td></tr>'; }
}
async function openCaseEditor(id) {
  var c = { title:'', slug:'', sector:'', location:'', excerpt:'', content:'', featuredImage:'', imageAlt:'', metric1Value:'', metric1Label:'', metric2Value:'', metric2Label:'', seoTitle:'', metaDescription:'', status:'brouillon' };
  if (id) { try { var d = await api('/api/admin/case-studies/' + id); c = d.caseStudy; } catch(e) { toast('Introuvable', 'error'); return; } }
  var old = document.getElementById('caseModal'); if (old) old.remove();
  var m = document.createElement('div'); m.id = 'caseModal';
  m.className = 'modal';
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:0.6rem 0.8rem;border-radius:var(--r-sm);font-size:0.9rem;';
  function f(label, inner){ return '<label style="display:block;font-size:0.78rem;font-weight:600;margin:0.9rem 0 0.35rem;color:var(--text-muted);font-family:var(--font-ui);">' + label + '</label>' + inner; }
  m.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:44rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.3rem;"><div class="modal__title">' + (id ? 'Modifier le cas' : 'Nouveau cas client') + '</div><button id="caClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    f('Titre', '<input id="caTitle" style="' + inp + '" value="' + escape(c.title) + '">') +
    '<div style="display:flex;gap:.6rem;"><div style="flex:1;">' + f('Secteur', '<input id="caSector" style="' + inp + '" placeholder="ex : Cabinet conseil" value="' + escape(c.sector || '') + '">') + '</div><div style="flex:1;">' + f('Ville', '<input id="caLoc" style="' + inp + '" placeholder="ex : Cotonou" value="' + escape(c.location || '') + '">') + '</div></div>' +
    f('Description courte (carte)', '<textarea id="caExcerpt" rows="2" style="' + inp + 'resize:vertical;">' + escape(c.excerpt || '') + '</textarea>') +
    f('Image à la une', '<div style="display:flex;gap:.5rem;align-items:center;"><input id="caImg" placeholder="URL, ou téléversez →" style="' + inp + '" value="' + escape(c.featuredImage || '') + '"><button class="btn btn--ghost btn--sm" id="caUpload" type="button"><span class="material-symbols-outlined">upload</span></button><input type="file" id="caFile" accept="image/*" style="display:none;"></div><div id="caImgPrev" style="margin-top:.5rem;">' + (c.featuredImage ? '<img src="' + escape(c.featuredImage) + '" style="max-height:90px;border-radius:8px;">' : '') + '</div>') +
    f('Lien du site en ligne (bouton « Visiter le site »)', '<input id="caUrl" placeholder="https://exemple.com" style="' + inp + '" value="' + escape(c.projectUrl || '') + '">') +
    f('Galerie de captures d\'écran (une URL par ligne — idéal pour les études de cas SEO)', '<div style="display:flex;gap:.5rem;align-items:flex-start;"><textarea id="caGallery" rows="3" placeholder="/media/xxxxx (une capture par ligne)" style="' + inp + 'resize:vertical;font-family:monospace;font-size:.8rem;">' + escape((c.gallery || []).join('\n')) + '</textarea><button class="btn btn--ghost btn--sm" id="caGalUpload" type="button" title="Téléverser des captures"><span class="material-symbols-outlined">upload</span></button><input type="file" id="caGalFile" accept="image/*" multiple style="display:none;"></div>') +
    '<div style="border-top:1px solid var(--border);margin:1rem 0 0.2rem;padding-top:0.5rem;font-size:0.8rem;color:var(--accent);font-weight:800;">RÉSULTATS (2 chiffres clés)</div>' +
    '<div style="display:flex;gap:.6rem;"><div style="flex:1;">' + f('Chiffre 1', '<input id="caM1V" style="' + inp + '" placeholder="+187%" value="' + escape(c.metric1Value || '') + '">') + '</div><div style="flex:2;">' + f('Libellé 1', '<input id="caM1L" style="' + inp + '" placeholder="leads en 3 mois" value="' + escape(c.metric1Label || '') + '">') + '</div></div>' +
    '<div style="display:flex;gap:.6rem;"><div style="flex:1;">' + f('Chiffre 2', '<input id="caM2V" style="' + inp + '" placeholder="x3.2" value="' + escape(c.metric2Value || '') + '">') + '</div><div style="flex:2;">' + f('Libellé 2', '<input id="caM2L" style="' + inp + '" placeholder="chiffre d affaires" value="' + escape(c.metric2Label || '') + '">') + '</div></div>' +
    f('Contenu détaillé (HTML)', '<textarea id="caContent" rows="9" style="' + inp + 'font-family:monospace;font-size:0.82rem;resize:vertical;">' + escape(c.content || '') + '</textarea>') +
    '<div style="border-top:1px solid var(--border);margin:1rem 0 0.2rem;padding-top:0.5rem;font-size:0.8rem;color:var(--accent);font-weight:800;">SEO</div>' +
    f('Titre SEO', '<input id="caSeoTitle" style="' + inp + '" placeholder="Par défaut : le titre" value="' + escape(c.seoTitle || '') + '">') +
    f('Meta description', '<textarea id="caMeta" rows="2" style="' + inp + 'resize:vertical;">' + escape(c.metaDescription || '') + '</textarea>') +
    f('Slug (URL)', '<input id="caSlug" style="' + inp + '" placeholder="auto" value="' + escape(c.slug || '') + '">') +
    f('Statut', '<select id="caStatus" style="' + inp + '"><option value="brouillon"' + (c.status!=='publie'?' selected':'') + '>Brouillon</option><option value="publie"' + (c.status==='publie'?' selected':'') + '>Publié (visible sur le site)</option></select>') +
    '<label style="display:flex;align-items:center;gap:.5rem;margin:0.9rem 0 0.2rem;font-size:0.82rem;color:var(--text);cursor:pointer;"><input type="checkbox" id="caInProgress"' + (c.inProgress ? ' checked' : '') + ' style="width:auto;"> Projet en cours (affiche un badge « En cours »)</label>' +
    '<label style="display:flex;align-items:center;gap:.5rem;margin:0.4rem 0 0.2rem;font-size:0.82rem;color:var(--text);cursor:pointer;"><input type="checkbox" id="caConfidential"' + (c.confidential ? ' checked' : '') + ' style="width:auto;"> Projet confidentiel (masque le bouton « Visiter le site »)</label>' +
    '<label style="display:flex;align-items:center;gap:.5rem;margin:0.4rem 0 0.2rem;font-size:0.82rem;color:var(--text);cursor:pointer;"><input type="checkbox" id="caFeatured"' + (c.featured ? ' checked' : '') + ' style="width:auto;"> En vedette (mis en avant en tête du portfolio)</label>' +
    '<div class="modal__foot"><button class="btn btn--ghost btn--sm" id="caCancel">Annuler</button><button class="btn btn--sm" id="caSave"><span class="material-symbols-outlined">save</span> Enregistrer</button></div></div>';
  document.body.appendChild(m);
  if (id) m.dataset.id = id;
  function close(){ m.remove(); }
  m.addEventListener('click', function(e){ if (e.target === m) close(); });
  document.getElementById('caClose').addEventListener('click', close);
  document.getElementById('caCancel').addEventListener('click', close);
  document.getElementById('caUpload').addEventListener('click', function(){ document.getElementById('caFile').click(); });
  document.getElementById('caFile').addEventListener('change', function(e){
    var file = e.target.files[0]; if (!file) return;
    if (file.size > 2*1024*1024) { toast('Image trop lourde (max 2 Mo)', 'error'); return; }
    var rd = new FileReader();
    rd.onload = async function(){
      try { var up = await api('/api/admin/media', { method:'POST', body:{ data: rd.result, filename: file.name, alt: document.getElementById('caTitle').value, folder:'réalisations' } });
        var url = '/media/' + up.media._id; document.getElementById('caImg').value = url;
        document.getElementById('caImgPrev').innerHTML = '<img src="' + url + '" style="max-height:90px;border-radius:8px;">'; toast('Image téléversée', 'success');
      } catch(err){ toast(err.message || 'Échec upload', 'error'); }
    };
    rd.readAsDataURL(file);
  });
  document.getElementById('caGalUpload').addEventListener('click', function(){ document.getElementById('caGalFile').click(); });
  document.getElementById('caGalFile').addEventListener('change', function(e){
    var files = [].slice.call(e.target.files); if (!files.length) return;
    files.forEach(function(file){
      if (file.size > 2*1024*1024) { toast(file.name + ' trop lourde (max 2 Mo)', 'error'); return; }
      var rd = new FileReader();
      rd.onload = async function(){
        try { var up = await api('/api/admin/media', { method:'POST', body:{ data: rd.result, filename: file.name, alt: document.getElementById('caTitle').value, folder:'réalisations' } });
          var ta = document.getElementById('caGallery'); ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + '/media/' + up.media._id; toast('Capture ajoutée', 'success');
        } catch(err){ toast(err.message || 'Échec upload', 'error'); }
      };
      rd.readAsDataURL(file);
    });
  });
  document.getElementById('caSave').addEventListener('click', async function(){
    var payload = {
      title: document.getElementById('caTitle').value.trim(), sector: document.getElementById('caSector').value.trim(), location: document.getElementById('caLoc').value.trim(),
      excerpt: document.getElementById('caExcerpt').value, featuredImage: document.getElementById('caImg').value.trim(),
      projectUrl: document.getElementById('caUrl').value.trim(),
      gallery: document.getElementById('caGallery').value.split('\n').map(function(s){ return s.trim(); }).filter(Boolean),
      metric1Value: document.getElementById('caM1V').value.trim(), metric1Label: document.getElementById('caM1L').value.trim(),
      metric2Value: document.getElementById('caM2V').value.trim(), metric2Label: document.getElementById('caM2L').value.trim(),
      content: document.getElementById('caContent').value, seoTitle: document.getElementById('caSeoTitle').value.trim(),
      metaDescription: document.getElementById('caMeta').value.trim(), slug: document.getElementById('caSlug').value.trim(), status: document.getElementById('caStatus').value,
      inProgress: document.getElementById('caInProgress').checked,
      confidential: document.getElementById('caConfidential').checked,
      featured: document.getElementById('caFeatured').checked
    };
    if (!payload.title || payload.title.length < 3) { toast('Titre requis (3 caractères min)', 'error'); return; }
    var btn = document.getElementById('caSave'); btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span> ...';
    try {
      if (m.dataset.id) await api('/api/admin/case-studies/' + m.dataset.id, { method:'PATCH', body: payload });
      else await api('/api/admin/case-studies', { method:'POST', body: payload });
      toast('Cas enregistré ✓', 'success'); close(); loadCases();
    } catch(err){ toast(err.message || 'Erreur', 'error'); btn.disabled=false; btn.innerHTML='<span class="material-symbols-outlined">save</span> Enregistrer'; }
  });
}
window.openCaseEditor = openCaseEditor;
async function deleteCase(id) {
  if (!confirm('Supprimer cette étude de cas définitivement ?')) return;
  try { await api('/api/admin/case-studies/' + id, { method:'DELETE' }); toast('Supprimé', 'success'); loadCases(); }
  catch(e){ toast('Erreur suppression', 'error'); }
}
window.deleteCase = deleteCase;

// ============ LIVRES BLANCS / CMS ============
async function loadLivresBlancsCMS() {
  var tbody = document.getElementById('lbCmsTableBody');
  if (!tbody) return;
  try {
    var data = await api('/api/admin/livres-blancs');
    var list = data.livresBlancs || [];
    if (!list.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty"><span class="material-symbols-outlined">menu_book</span><p>Aucun livre blanc. <button type="button" class="btn btn--ghost btn--sm" onclick="seedLB()">Importer ceux du site</button></p></td></tr>'; return; }
    tbody.innerHTML = list.map(function(lb){
      var badge = lb.status === 'publie'
        ? '<span class="badge badge--success">Publié</span>'
        : '<span class="badge badge--neutral">Brouillon</span>';
      var toggleLabel = lb.status === 'publie' ? 'Dépublier' : 'Publier';
      var toggleIcon = lb.status === 'publie' ? 'visibility_off' : 'visibility';
      return '<tr>' +
        '<td><strong>' + escape(lb.title) + '</strong><br><span style="font-size:.72rem;color:var(--text-muted);">/livres-blancs#' + escape(lb.slug) + '</span></td>' +
        '<td>' + escape(lb.category || '--') + '</td>' +
        '<td>' + badge + '</td>' +
        '<td>' + (lb.downloads || 0) + '</td>' +
        '<td style="text-align:right;white-space:nowrap;">' +
          '<button class="btn btn--ghost btn--sm" onclick="openLBEditor(\'' + lb._id + '\')" title="Modifier"><span class="material-symbols-outlined">edit</span></button> ' +
          '<button class="btn btn--ghost btn--sm" onclick="toggleLBStatus(\'' + lb._id + '\',\'' + lb.status + '\')" title="' + toggleLabel + '"><span class="material-symbols-outlined">' + toggleIcon + '</span></button> ' +
          '<button class="btn btn--ghost btn--sm btn--danger" onclick="deleteLB(\'' + lb._id + '\')" title="Supprimer"><span class="material-symbols-outlined">delete</span></button>' +
        '</td></tr>';
    }).join('');
  } catch(e) { tbody.innerHTML = '<tr><td colspan="5" class="empty">Erreur de chargement</td></tr>'; }
}

async function openLBEditor(id) {
  var lb = { title:'', slug:'', description:'', pages:0, pdfUrl:'', coverImage:'', icon:'menu_book', category:'', toc:[], status:'brouillon' };
  if (id) { try { var d = await api('/api/admin/livres-blancs/' + id); lb = d.livreBlanc; } catch(e) { toast('Livre blanc introuvable', 'error'); return; } }
  var old = document.getElementById('lbModalAdmin'); if (old) old.remove();
  var m = document.createElement('div'); m.id = 'lbModalAdmin';
  m.className = 'modal';
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:0.6rem 0.8rem;border-radius:var(--r-sm);font-size:0.9rem;';
  function f(label, inner){ return '<label style="display:block;font-size:0.78rem;font-weight:600;margin:0.9rem 0 0.35rem;color:var(--text-muted);font-family:var(--font-ui);">' + label + '</label>' + inner; }
  var tocText = Array.isArray(lb.toc) ? lb.toc.join('\n') : '';
  m.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:44rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.3rem;">' +
      '<div class="modal__title">' + (id ? 'Modifier le livre blanc' : 'Nouveau livre blanc') + '</div>' +
      '<button id="lbmClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    f('Titre', '<input id="lbmTitle" style="' + inp + '" value="' + escape(lb.title) + '">') +
    f('Slug (adresse — auto depuis le titre si vide)', '<input id="lbmSlug" style="' + inp + '" placeholder="auto depuis le titre" value="' + escape(lb.slug || '') + '">') +
    f('Catégorie', '<input id="lbmCat" style="' + inp + '" placeholder="ex : SEO &amp; Référencement" value="' + escape(lb.category || '') + '">') +
    f('Description', '<textarea id="lbmDesc" rows="3" style="' + inp + 'resize:vertical;">' + escape(lb.description || '') + '</textarea>') +
    '<div style="display:flex;gap:.6rem;"><div style="flex:1;">' + f('Pages', '<input id="lbmPages" type="number" min="0" style="' + inp + '" value="' + escape(lb.pages || 0) + '">') + '</div><div style="flex:1;">' + f('Icône (Material Symbols)', '<input id="lbmIcon" style="' + inp + '" placeholder="menu_book" value="' + escape(lb.icon || 'menu_book') + '">') + '</div></div>' +
    f('URL du PDF (ex : /downloads/mon-guide.pdf ou lien externe)', '<input id="lbmPdf" style="' + inp + '" placeholder="/downloads/mon-guide.pdf" value="' + escape(lb.pdfUrl || '') + '">') +
    f('Image de couverture (URL — optionnel)', '<input id="lbmCover" style="' + inp + '" placeholder="URL (optionnel)" value="' + escape(lb.coverImage || '') + '">') +
    f('Sommaire (une ligne par point)', '<textarea id="lbmToc" rows="6" style="' + inp + 'resize:vertical;">' + escape(tocText) + '</textarea>') +
    f('Statut', '<select id="lbmStatus" style="' + inp + '"><option value="brouillon"' + (lb.status!=='publie'?' selected':'') + '>Brouillon (non visible)</option><option value="publie"' + (lb.status==='publie'?' selected':'') + '>Publié (visible sur le site)</option></select>') +
    '<div class="modal__foot">' +
      '<button class="btn btn--ghost btn--sm" id="lbmCancel">Annuler</button>' +
      '<button class="btn btn--sm" id="lbmSave"><span class="material-symbols-outlined">save</span> Enregistrer</button>' +
    '</div></div>';
  document.body.appendChild(m);
  if (id) m.dataset.id = id;
  function close(){ m.remove(); }
  m.addEventListener('click', function(e){ if (e.target === m) close(); });
  document.getElementById('lbmClose').addEventListener('click', close);
  document.getElementById('lbmCancel').addEventListener('click', close);
  document.getElementById('lbmSave').addEventListener('click', saveLB);
}
window.openLBEditor = openLBEditor;

async function saveLB() {
  var m = document.getElementById('lbModalAdmin');
  if (!m) return;
  var toc = document.getElementById('lbmToc').value.split('\n').map(function(s){ return s.trim(); }).filter(Boolean);
  var payload = {
    title: document.getElementById('lbmTitle').value.trim(),
    slug: document.getElementById('lbmSlug').value.trim(),
    category: document.getElementById('lbmCat').value.trim(),
    description: document.getElementById('lbmDesc').value.trim(),
    pages: parseInt(document.getElementById('lbmPages').value, 10) || 0,
    icon: document.getElementById('lbmIcon').value.trim() || 'menu_book',
    pdfUrl: document.getElementById('lbmPdf').value.trim(),
    coverImage: document.getElementById('lbmCover').value.trim(),
    toc: toc,
    status: document.getElementById('lbmStatus').value
  };
  if (!payload.title || payload.title.length < 3) { toast('Titre requis (3 caractères min)', 'error'); return; }
  var btn = document.getElementById('lbmSave'); btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span> ...';
  try {
    if (m.dataset.id) await api('/api/admin/livres-blancs/' + m.dataset.id, { method:'PATCH', body: payload });
    else await api('/api/admin/livres-blancs', { method:'POST', body: payload });
    toast('Livre blanc enregistré ✓', 'success'); m.remove(); loadLivresBlancsCMS();
  } catch(err){ toast(err.message || 'Erreur', 'error'); btn.disabled=false; btn.innerHTML='<span class="material-symbols-outlined">save</span> Enregistrer'; }
}
window.saveLB = saveLB;

async function deleteLB(id) {
  if (!confirm('Supprimer ce livre blanc définitivement ?')) return;
  try { await api('/api/admin/livres-blancs/' + id, { method:'DELETE' }); toast('Livre blanc supprimé', 'success'); loadLivresBlancsCMS(); }
  catch(e){ toast(e.message || 'Erreur suppression', 'error'); }
}
window.deleteLB = deleteLB;

async function toggleLBStatus(id, current) {
  var next = current === 'publie' ? 'brouillon' : 'publie';
  try {
    await api('/api/admin/livres-blancs/' + id, { method:'PATCH', body: { status: next } });
    toast(next === 'publie' ? 'Livre blanc publié ✓' : 'Livre blanc dépublié', 'success');
    loadLivresBlancsCMS();
  } catch(e){ toast(e.message || 'Erreur', 'error'); }
}
window.toggleLBStatus = toggleLBStatus;

async function seedLB() {
  if (!confirm('Importer les 5 livres blancs historiques ? Les doublons sont ignorés.')) return;
  try {
    var r = await api('/api/admin/livres-blancs/seed', { method:'POST', body: {} });
    toast((r.created || 0) + ' livre(s) blanc(s) importé(s) ✓', 'success');
    loadLivresBlancsCMS();
  } catch(e){ toast(e.message || 'Erreur import', 'error'); }
}
window.seedLB = seedLB;

function showLinkModal(title, body, url) {
  // Modal simple pour afficher + copier un lien
  let modal = document.getElementById('linkModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'linkModal';
    modal.className = 'modal';
    modal.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:2rem;max-width:32rem;width:100%;">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:1rem;">' +
      '<div><div id="lmTitle" style="font-family:var(--font-display);font-weight:800;font-size:1.2rem;margin-bottom:0.4rem;"></div>' +
      '<p id="lmBody" style="font-size:0.88rem;color:var(--text-muted);line-height:1.55;"></p></div>' +
      '<button id="lmClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button>' +
      '</div>' +
      '<div style="display:flex;gap:0.5rem;align-items:stretch;margin-top:1rem;">' +
      '<input class="input" id="lmInput" readonly style="flex:1;font-family:monospace;">' +
      '<button id="lmCopy" class="btn btn--sm"><span class="material-symbols-outlined">content_copy</span> Copier</button>' +
      '</div>' +
      '<div style="display:flex;gap:0.5rem;margin-top:0.85rem;">' +
      '<a id="lmOpen" class="btn btn--ghost btn--sm" target="_blank" rel="noopener" style="flex:1;justify-content:center;"><span class="material-symbols-outlined">open_in_new</span> Ouvrir le lien</a>' +
      '<a id="lmWa" class="btn btn--ghost btn--sm" target="_blank" rel="noopener" style="flex:1;justify-content:center;"><span class="material-symbols-outlined">chat</span> WhatsApp</a>' +
      '</div></div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.getElementById('lmClose').addEventListener('click', () => modal.remove());
    document.getElementById('lmCopy').addEventListener('click', async () => {
      const v = document.getElementById('lmInput').value;
      try { await navigator.clipboard.writeText(v); toast('Lien copié', 'success'); } catch(e) { toast('Copie manuelle requise', 'error'); }
    });
  }
  document.getElementById('lmTitle').textContent = title;
  document.getElementById('lmBody').textContent = body;
  document.getElementById('lmInput').value = url;
  document.getElementById('lmOpen').href = url;
  document.getElementById('lmWa').href = 'https://wa.me/?text=' + encodeURIComponent(url);
}


// ============ REVIEWS ============
async function loadReviews() {
  document.getElementById('rvList').innerHTML = '<div class="empty">Chargement…</div>';
  try {
    const data = await api('/api/admin/reviews');
    const reviews = data.reviews || [];
    const kpis = document.getElementById('rvKpis');
    const pending = reviews.filter(r => r.status === 'en_attente' && r.submittedAt).length;
    const published = reviews.filter(r => r.publishedOnSite).length;
    const requestSent = reviews.filter(r => !r.submittedAt).length;
    kpis.innerHTML = '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">reviews</span></div></div><div class="kpi__value">' + reviews.length + '</div><div class="kpi__label">Total avis</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--info"><span class="material-symbols-outlined">schedule_send</span></div></div><div class="kpi__value">' + requestSent + '</div><div class="kpi__label">Demandes en attente</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">pending</span></div></div><div class="kpi__value">' + pending + '</div><div class="kpi__label">A modérer</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--success"><span class="material-symbols-outlined">check_circle</span></div></div><div class="kpi__value">' + published + '</div><div class="kpi__label">Publiés sur le site</div></div>';

    const list = document.getElementById('rvList');
    const submitted = reviews.filter(r => r.submittedAt);
    if (!submitted.length) { list.innerHTML = '<div class="empty">Aucun avis reçu</div>'; return; }

    list.innerHTML = submitted.map(r => {
      const stars = '&#9733;'.repeat(r.rating) + '<span style="color:rgba(var(--ink),0.2);">' + '&#9733;'.repeat(5 - r.rating) + '</span>';
      return '<div style="padding:1.25rem;background:var(--surface);border:1px solid var(--border);border-radius:12px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.75rem;gap:1rem;">' +
        '<div><div style="font-family:Montserrat,sans-serif;font-weight:700;font-size:0.95rem;">' + escape(r.clientName) + (r.clientRole ? ' &middot; ' + escape(r.clientRole) : '') + '</div>' +
        '<div style="font-size:0.78rem;color:var(--text-muted);">' + escape(r.clientEmail) + (r.clientCity ? ' &middot; ' + escape(r.clientCity) : '') + '</div></div>' +
        '<div style="font-size:1rem;color:var(--accent);">' + stars + '</div></div>' +
        '<p style="font-size:0.92rem;line-height:1.6;color:var(--text);margin-bottom:0.85rem;font-style:italic;">"' + escape(r.comment) + '"</p>' +
        '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">' +
        '<span class="badge ' + (r.publishedOnSite ? 'badge--won' : 'badge--new') + '">' + (r.publishedOnSite ? 'Publié' : 'Non publié') + '</span>' +
        '<button onclick="togglePublishReview(\'' + r._id + '\', ' + !r.publishedOnSite + ')" class="btn btn--sm" style="margin-left:auto;">' + (r.publishedOnSite ? '<span class="material-symbols-outlined">visibility_off</span> Dépublier' : '<span class="material-symbols-outlined">visibility</span> Publier sur site') + '</button>' +
        '<button onclick="deleteReview(\'' + r._id + '\')" class="btn btn--ghost btn--sm btn--danger"><span class="material-symbols-outlined">delete</span></button>' +
        '</div></div>';
    }).join('');
  } catch(e) {
    console.error(e);
    emptyState('rvList', null, '<div class="empty empty--error"><span class="material-symbols-outlined" style="vertical-align:middle;">error</span> Erreur chargement avis : ' + (e.message || 'API indisponible') + '</div>');
    toast('Erreur chargement avis', 'error');
  }
}

async function togglePublishReview(id, publish) {
  try {
    await api('/api/admin/reviews/' + id, { method: 'PATCH', body: JSON.stringify({ publishedOnSite: publish, status: publish ? 'publie' : 'en_attente' }) });
    toast(publish ? 'Avis publié' : 'Avis dépublié', 'success');
    loadReviews();
  } catch(e) { toast('Erreur', 'error'); }
}

async function deleteReview(id) {
  if (!confirm('Supprimer cet avis ?')) return;
  try { await api('/api/admin/reviews/' + id, { method: 'DELETE' }); toast('Avis supprimé', 'success'); loadReviews(); }
  catch(e) { toast('Erreur', 'error'); }
}

function openReviewLink() {
  var old = document.getElementById('rvLinkModal'); if (old) old.remove();
  var m = document.createElement('div'); m.id = 'rvLinkModal';
  m.className = 'modal';
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:0.65rem 0.85rem;border-radius:var(--r-sm);margin-bottom:0.85rem;';
  m.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.75rem;max-width:32rem;width:100%;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;"><div class="modal__title">Demander un avis client</div><button id="rlClose" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    '<label class="field-label">Nom du client</label><input id="rlName" style="' + inp + '" placeholder="Ex : Awa Diallo">' +
    '<label class="field-label">Email du client</label><input id="rlEmail" type="email" style="' + inp + '" placeholder="client@exemple.com">' +
    '<label class="field-label">Service concerné (optionnel)</label><input id="rlService" style="' + inp + '" placeholder="Ex : Création site web">' +
    '<label style="display:flex;align-items:center;gap:.5rem;font-size:0.82rem;color:var(--text-muted);margin-bottom:1rem;"><input type="checkbox" id="rlSendEmail" checked> Envoyer aussi le lien par email au client</label>' +
    '<div class="modal__foot"><button class="btn btn--ghost btn--sm" id="rlCancel">Annuler</button><button class="btn btn--sm" id="rlGo"><span class="material-symbols-outlined">add_link</span> Créer le lien</button></div></div>';
  document.body.appendChild(m);
  function close(){ m.remove(); }
  m.addEventListener('click', function(e){ if (e.target === m) close(); });
  document.getElementById('rlClose').addEventListener('click', close);
  document.getElementById('rlCancel').addEventListener('click', close);
  document.getElementById('rlGo').addEventListener('click', async function(){
    var name = document.getElementById('rlName').value.trim();
    var email = document.getElementById('rlEmail').value.trim();
    var service = document.getElementById('rlService').value.trim();
    var sendEmail = document.getElementById('rlSendEmail').checked;
    if (!name || !email) { toast('Nom et email requis', 'error'); return; }
    var btn = document.getElementById('rlGo'); btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span> ...';
    try {
      var r = await api('/api/admin/reviews/create-link', { method:'POST', body:{ name: name, email: email, serviceUsed: service, sendEmail: sendEmail } });
      close();
      showLinkModal('Lien d\'avis créé', (sendEmail ? 'Le lien a été envoyé par email à ' + email + '. ' : '') + 'Copie-le aussi pour l\'envoyer (WhatsApp, SMS…). Quand le client aura répondu, valide l\'avis ici (« Publier sur site ») pour qu\'il apparaisse sur /temoignages.', r.publicUrl);
      loadReviews();
    } catch(err){ toast(err.message || 'Erreur', 'error'); btn.disabled=false; btn.innerHTML='<span class="material-symbols-outlined">add_link</span> Créer le lien'; }
  });
}
window.openReviewLink = openReviewLink;

// ============ GALLERY ============
async function loadGallery(folder) {
  document.getElementById('galGrid').innerHTML = '<div style="grid-column:1/-1;padding:2rem;text-align:center;color:var(--text-muted);">Chargement…</div>';
  try {
    const url = folder ? '/api/admin/media?folder=' + folder : '/api/admin/media';
    const data = await api(url);
    const items = data.items || [];
    const folders = data.folders || [];

    // Folder filter
    const folEl = document.getElementById('galFolders');
    const total = folders.reduce((s, f) => s + f.count, 0);
    folEl.innerHTML = '<button class="btn ' + (!folder ? '' : 'btn--ghost') + ' btn--sm" onclick="loadGallery()">Tous (' + total + ')</button>' +
      folders.map(f => '<button class="btn ' + (folder === f._id ? '' : 'btn--ghost') + ' btn--sm" onclick="loadGallery(\'' + f._id + '\')">' + f._id + ' (' + f.count + ')</button>').join('');

    const grid = document.getElementById('galGrid');
    if (!items.length) { grid.innerHTML = '<div style="grid-column:1/-1;padding:2rem;text-align:center;color:var(--text-muted);">Aucune image</div>'; return; }
    grid.innerHTML = items.map(m => '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:12px;overflow:hidden;">' +
      '<div style="aspect-ratio:1;background:#000;display:flex;align-items:center;justify-content:center;cursor:pointer;" onclick="viewMedia(\'' + m._id + '\')"><img src="/api/admin/media/' + m._id + '" data-id="' + m._id + '" alt="' + escape(m.alt) + '" style="max-width:100%;max-height:100%;object-fit:contain;" loading="lazy" onerror="this.parentElement.innerHTML=\'<span class=\\\'material-symbols-outlined\\\' style=\\\'color:rgba(var(--ink),0.3);font-size:3rem;\\\'>image</span>\'"></div>' +
      '<div style="padding:0.75rem;">' +
      '<div style="font-size:0.78rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + escape(m.filename) + '">' + escape(m.filename) + '</div>' +
      '<div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:0.5rem;">' + escape(m.folder) + ' &middot; ' + Math.round(m.size/1024) + ' KB</div>' +
      '<div style="display:flex;gap:0.3rem;">' +
      '<button onclick="copyMediaUrl(\'' + m._id + '\')" class="btn btn--ghost btn--sm" style="flex:1;font-size:0.7rem;padding:0.4rem 0.5rem;"><span class="material-symbols-outlined" style="font-size:0.95rem;">content_copy</span> URL</button>' +
      '<button onclick="deleteMedia(\'' + m._id + '\')" class="btn btn--ghost btn--sm" style="color:var(--danger);padding:0.4rem 0.5rem;"><span class="material-symbols-outlined" style="font-size:0.95rem;">delete</span></button>' +
      '</div></div></div>').join('');
  } catch(e) {
    console.error(e);
    document.getElementById('galGrid').innerHTML = '<div style="grid-column:1/-1;padding:2rem;text-align:center;color:var(--danger);"><span class="material-symbols-outlined" style="vertical-align:middle;">error</span> Erreur chargement galerie : ' + (e.message || 'API indisponible') + '</div>';
    toast('Erreur chargement galerie', 'error');
  }
}

async function viewMedia(id) {
  try {
    const m = await api('/api/admin/media/' + id);
    const w = window.open('', '_blank');
    w.document.write('<title>' + m.filename + '</title><body style="background:#000;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;"><img src="' + m.data + '" style="max-width:100%;max-height:100vh;"></body>');
  } catch(e) { toast('Erreur', 'error'); }
}

async function copyMediaUrl(id) {
  try {
    const m = await api('/api/admin/media/' + id);
    await navigator.clipboard.writeText(m.data);
    toast('Data URL copiee (' + Math.round(m.data.length/1024) + ' KB)', 'success');
  } catch(e) { toast('Erreur copie', 'error'); }
}

async function deleteMedia(id) {
  if (!confirm('Supprimer cette image ?')) return;
  try { await api('/api/admin/media/' + id, { method: 'DELETE' }); toast('Image supprimée', 'success'); loadGallery(); }
  catch(e) { toast('Erreur', 'error'); }
}

function uploadFiles(files) {
  const folder = prompt('Dossier ? (general, réalisations, blog, team, logos, icones, autres)', 'general');
  if (!folder) return;
  Array.from(files).forEach(file => {
    if (file.size > 2 * 1024 * 1024) { toast(file.name + ' trop gros (2MB max)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = async function(e) {
      try {
        await api('/api/admin/media', { method: 'POST', body: JSON.stringify({ data: e.target.result, filename: file.name, alt: file.name.replace(/\.[^.]+$/, ''), folder }) });
        loadGallery();
        toast('Image uploadee : ' + file.name, 'success');
      } catch(err) { toast('Erreur upload : ' + (err.message || file.name), 'error'); }
    };
    reader.readAsDataURL(file);
  });
}

// ============ Livres blancs ============
async function loadLivresBlancs() {
  try {
    const data = await api('/api/admin/leads?type=livre-blanc');
    const leads = data.leads || [];
    const byLivreBlanc = data.byLivreBlanc || [];

    // KPIs
    const kpisEl = document.getElementById('lbKpis');
    const total = leads.length;
    const optIn = leads.filter(l => l.newsletterOptIn).length;
    const last7 = leads.filter(l => (Date.now() - new Date(l.createdAt).getTime()) < 7 * 86400000).length;
    kpisEl.innerHTML = '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">menu_book</span></div></div><div class="kpi__value">' + total + '</div><div class="kpi__label">Téléchargements total</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--success"><span class="material-symbols-outlined">mail</span></div></div><div class="kpi__value">' + optIn + '</div><div class="kpi__label">Opt-in newsletter</div></div>' +
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--info"><span class="material-symbols-outlined">trending_up</span></div></div><div class="kpi__value">' + last7 + '</div><div class="kpi__label">7 derniers jours</div></div>';

    // Filter dropdown
    const filterEl = document.getElementById('lbFilter');
    if (filterEl && byLivreBlanc.length) {
      const currentValue = filterEl.value;
      filterEl.innerHTML = '<option value="">Tous les livres blancs (' + total + ')</option>' +
        byLivreBlanc.map(b => '<option value="' + escape(b._id) + '">' + escape(b.title || b._id) + ' (' + b.count + ')</option>').join('');
      filterEl.value = currentValue;
    }

    // Table
    const tbody = document.getElementById('lbTbody');
    const filterSlug = filterEl ? filterEl.value : '';
    const filtered = filterSlug ? leads.filter(l => l.livreBlancSlug === filterSlug) : leads;
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty">Aucun téléchargement.</td></tr>';
      return;
    }
    tbody.innerHTML = filtered.map(l => '<tr>' +
      '<td><input type="checkbox" class="lb-checkbox" value="' + l._id + '"></td>' +
      '<td style="font-size:0.82rem;color:var(--text-muted);">' + new Date(l.createdAt).toLocaleDateString('fr-FR', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) + '</td>' +
      '<td style="font-size:0.88rem;font-weight:600;">' + escape(l.name) + '</td>' +
      '<td style="font-size:0.85rem;"><a href="mailto:' + escape(l.email) + '" style="color:var(--accent);">' + escape(l.email) + '</a></td>' +
      '<td style="font-size:0.85rem;color:var(--text-muted);">' + escape(l.company || '-') + '</td>' +
      '<td style="font-size:0.82rem;">' + escape(l.livreBlancTitle || l.livreBlancSlug) + '</td>' +
      '<td style="font-size:0.85rem;">' + (l.newsletterOptIn ? '<span style="color:var(--success);">✓ Oui</span>' : '<span style="color:var(--text-faint);">Non</span>') + '</td>' +
      '</tr>').join('');

    // Bind checkboxes
    document.querySelectorAll('.lb-checkbox').forEach(cb => {
      cb.addEventListener('change', updateLbSelection);
    });
  } catch(e) { console.error(e); toast('Erreur chargement livres blancs', 'error'); }
}

function updateLbSelection() {
  const checked = document.querySelectorAll('.lb-checkbox:checked');
  const bulkBox = document.getElementById('lbBulkActions');
  const countEl = document.getElementById('lbSelectedCount');
  if (checked.length > 0) {
    bulkBox.style.display = '';
    countEl.textContent = checked.length + ' sélectionné(s)';
  } else {
    bulkBox.style.display = 'none';
  }
}

function mailLivresBlancs() {
  window._bulkLeadIds = [].map.call(document.querySelectorAll('.lb-checkbox:checked'), function (c) { return c.value; });
  setView('bulk-email');
  setTimeout(function () { document.getElementById('bulkPreviewResult').textContent = window._bulkLeadIds.length + ' destinataire(s) choisis'; }, 100);
}
async function exportLivresBlancs() {
  try {
    var leads = (await api('/api/admin/leads?type=livre-blanc')).leads || [];
    // Une cellule qui commence par = + - @ serait exécutée comme une formule par le tableur.
    var cell = function (v) { v = String(v || ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var csv = 'Date,Nom,E-mail,Entreprise,Téléphone,Livre blanc,Newsletter\n' + leads.map(function (l) {
      return [new Date(l.createdAt).toISOString(), l.name, l.email, l.company, l.phone, l.livreBlancTitle || l.livreBlancSlug, l.newsletterOptIn ? 'oui' : 'non'].map(cell).join(',');
    }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = 'livres-blancs-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  } catch (e) { toast(e.message, 'error'); }
}
