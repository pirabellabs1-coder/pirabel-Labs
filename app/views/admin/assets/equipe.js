// ============ RECRUTEMENT ============
var RC_ONGLET = 'candidats';
var RC_ETAPES = { nouveau:['Nouveau','badge--new'], en_revue:['En revue','badge--info'], preselectionne:['Présélectionné','badge--warning'],
  entretien:['Entretien','badge--warning'], test:['Test technique','badge--info'], accepte:['Accepté','badge--won'], refuse:['Refusé','badge--lost'] };

async function loadRecrutement() {
  var box = document.getElementById('rcContenu');
  box.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    if (RC_ONGLET === 'offres') return rcAfficherOffres(box);
    var d = await api('/api/admin/candidatures');
    var s = d.parStatut || {};
    document.getElementById('rcKpis').innerHTML =
      '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">group</span></div></div><div class="kpi__value">' + d.candidatures.length + '</div><div class="kpi__label">Candidatures</div></div>'
      + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--info"><span class="material-symbols-outlined">mark_email_unread</span></div></div><div class="kpi__value">' + (d.nonLues||0) + '</div><div class="kpi__label">Non lues</div></div>'
      + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--warning"><span class="material-symbols-outlined">interpreter_mode</span></div></div><div class="kpi__value">' + ((s.entretien||0)+(s.test||0)) + '</div><div class="kpi__label">En entretien</div></div>'
      + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--success"><span class="material-symbols-outlined">how_to_reg</span></div></div><div class="kpi__value">' + (s.accepte||0) + '</div><div class="kpi__label">Acceptés</div></div>';
    rcBadge(d.nonLues||0);

    if (!d.candidatures.length) {
      box.innerHTML = '<div class="card"><div class="empty">'
        + '<span class="material-symbols-outlined" style="font-size:2.2rem;display:block;margin-bottom:.6rem;opacity:.5;">person_search</span>'
        + 'Aucune candidature</div></div>';
      return;
    }
    box.innerHTML = d.candidatures.map(function(c){
      var e = RC_ETAPES[c.statut] || [c.statut,''];
      var opts = Object.keys(RC_ETAPES).map(function(k){ return '<option value="'+k+'"'+(k===c.statut?' selected':'')+'>'+RC_ETAPES[k][0]+'</option>'; }).join('');
      return '<div class="card"' + (c.lu?'':' style="border-color:rgba(255,85,0,.35);"') + '>'
        + '<div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:.7rem;">'
          + '<div><div style="font-family:var(--font-display);font-weight:700;font-size:1rem;">' + escape(c.nom) + (c.lu?'':' <span style="background:var(--accent);color:var(--on-accent);font-size:.6rem;font-weight:700;padding:.1rem .4rem;border-radius:999px;">NOUVEAU</span>') + '</div>'
          + '<div style="font-size:.78rem;color:var(--text-faint);">' + escape(c.poste) + ' · ' + escape(c.email) + (c.ville?' · '+escape(c.ville):'') + '</div></div>'
          + '<div style="text-align:right;"><span class="badge ' + e[1] + '">' + e[0] + '</span>'
          + (c.adequation ? '<div style="font-size:.72rem;color:var(--text-muted);margin-top:.3rem;">adéquation ' + c.adequation + '/100</div>' : '') + '</div>'
        + '</div>'
        + (c.resume ? '<div style="font-size:.87rem;line-height:1.6;color:var(--text-muted);margin-bottom:.6rem;">' + escape(c.resume) + '</div>' : '')
        + (c.pointsForts ? '<div style="font-size:.82rem;color:var(--success);margin-bottom:.3rem;">+ ' + escape(c.pointsForts) + '</div>' : '')
        + (c.reserves ? '<div style="font-size:.82rem;color:var(--warning);margin-bottom:.6rem;">! ' + escape(c.reserves) + '</div>' : '')
        + '<div style="display:flex;gap:.4rem;flex-wrap:wrap;align-items:center;margin-top:.8rem;">'
          + (c.cv ? '<a class="btn btn--ghost btn--sm" href="'+escape(c.cv)+'" target="_blank" rel="noopener"><span class="material-symbols-outlined">description</span> CV</a>' : '')
          + (c.linkedin ? '<a class="btn btn--ghost btn--sm" href="'+escape(c.linkedin)+'" target="_blank" rel="noopener">LinkedIn</a>' : '')
          + (c.portfolio ? '<a class="btn btn--ghost btn--sm" href="'+escape(c.portfolio)+'" target="_blank" rel="noopener">Portfolio</a>' : '')
          + '<button class="btn btn--ghost btn--sm" onclick="rcVoirMotivation(\''+c.id+'\')">Motivation</button>'
          + '<select class="input" onchange="rcChangerEtape(\''+c.id+'\',this.value)" style="margin-left:auto;">'+opts+'</select>'
        + '</div></div>';
    }).join('');
    window.__RC = d.candidatures;
  } catch(e) {
    box.innerHTML = '<div class="card"><div class="empty empty--error">Erreur : ' + escape((e&&e.message)||'') + '</div></div>';
  }
}


function rcVoirMotivation(id) {
  var c = (window.__RC||[]).find(function(x){ return x.id===id; });
  if (!c) return;
  showInfoModal('Motivation — ' + escape(c.nom),
    '<div style="white-space:pre-wrap;font-size:.9rem;line-height:1.7;color:var(--text-muted);">' + escape(c.motivation||'(vide)') + '</div>');
}

async function rcChangerEtape(id, statut) {
  var prevenir = confirm('Faire passer ce candidat à « ' + (RC_ETAPES[statut]||[statut])[0] + ' » ?\n\nOK : le candidat reçoit l\'e-mail correspondant.\nAnnuler : changement sans notification.');
  try {
    var r = await api('/api/admin/candidatures/' + id + '/statut', { method:'POST', body: JSON.stringify({ status: statut, prevenirCandidat: prevenir }) });
    toast(r.candidatPrevenu ? 'Étape mise à jour, candidat prévenu' : 'Étape mise à jour', 'success');
    loadRecrutement();
  } catch(e) { toast('Erreur : ' + ((e&&e.message)||''), 'error'); }
}

async function rcAfficherOffres(box) {
  var d = await api('/api/admin/jobs');
  var jobs = d.jobs || [];
  document.getElementById('rcKpis').innerHTML =
    '<div class="kpi"><div class="kpi__top"><div class="kpi__icon"><span class="material-symbols-outlined">work</span></div></div><div class="kpi__value">' + jobs.length + '</div><div class="kpi__label">Offres</div></div>'
    + '<div class="kpi"><div class="kpi__top"><div class="kpi__icon kpi__icon--success"><span class="material-symbols-outlined">public</span></div></div><div class="kpi__value">' + jobs.filter(function(j){return j.status==='publie';}).length + '</div><div class="kpi__label">En ligne</div></div>';
  if (!jobs.length) {
    box.innerHTML = '<div class="card"><div class="empty">'
      + '<span class="material-symbols-outlined" style="font-size:2.2rem;display:block;margin-bottom:.6rem;opacity:.5;">work_off</span>'
      + 'Aucune offre. Cliquez sur « Nouvelle offre » pour publier votre premier poste.</div></div>';
    return;
  }
  var ST = { brouillon:['Brouillon','badge--new'], publie:['En ligne','badge--won'], pourvu:['Pourvu','badge--info'], archive:['Archivée','badge--lost'] };
  box.innerHTML = jobs.map(function(j){
    var s = ST[j.status] || [j.status,''];
    return '<div class="card"><div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:.6rem;">'
      + '<div><div style="font-family:var(--font-display);font-weight:700;font-size:1rem;">' + escape(j.title) + '</div>'
      + '<div style="font-size:.78rem;color:var(--text-faint);">' + escape(j.location||'') + ' · ' + escape(j.contract||'') + ' · ' + (j.applicationsCount||0) + ' candidature(s)</div></div>'
      + '<span class="badge ' + s[1] + '">' + s[0] + '</span></div>'
      + (j.excerpt ? '<div style="font-size:.87rem;color:var(--text-muted);line-height:1.6;margin-bottom:.7rem;">' + escape(j.excerpt) + '</div>' : '')
      + '<div class="row">'
      + (j.status==='publie' ? '<a class="btn btn--ghost btn--sm" href="/carrieres/'+escape(j.slug)+'" target="_blank"><span class="material-symbols-outlined">visibility</span> Voir</a>' : '')
      + '<button class="btn btn--sm" onclick="rcPublier(\''+j._id+'\',\''+(j.status==='publie'?'archive':'publie')+'\')">' + (j.status==='publie'?'Retirer':'Publier') + '</button>'
      + '<button class="btn btn--ghost btn--sm btn--danger" onclick="rcSupprimerOffre(\''+j._id+'\',\''+escape(j.title)+'\')"><span class="material-symbols-outlined">delete</span></button>'
      + '</div></div>';
  }).join('');
}

async function rcPublier(id, statut) {
  try { await api('/api/admin/jobs/'+id, { method:'PATCH', body: JSON.stringify({ status: statut }) });
    toast(statut==='publie'?'Offre en ligne':'Offre retirée','success'); loadRecrutement(); }
  catch(e){ toast('Erreur','error'); }
}

async function rcSupprimerOffre(id, titre) {
  if (!confirm('Supprimer l\'offre « ' + titre + ' » ?\n\nLes candidatures reçues pour ce poste seront également supprimées.')) return;
  try { await api('/api/admin/jobs/'+id, { method:'DELETE' }); toast('Offre supprimée','success'); loadRecrutement(); }
  catch(e){ toast('Erreur','error'); }
}

function rcNouvelleOffre() {
  showFormModal('Nouvelle offre d\'emploi', [
    { id:'title', label:'Intitulé du poste', required:true, placeholder:'Développeur Next.js' },
    { id:'department', label:'Pôle', placeholder:'Développement' },
    { id:'contract', label:'Contrat', type:'select', options:[{v:'cdi',t:'CDI'},{v:'cdd',t:'CDD'},{v:'stage',t:'Stage'},{v:'alternance',t:'Alternance'},{v:'freelance',t:'Freelance'}] },
    { id:'remote', label:'Présence', type:'select', options:[{v:'hybride',t:'Hybride'},{v:'sur_site',t:'Sur site'},{v:'full_remote',t:'Télétravail complet'}] },
    { id:'location', label:'Lieu', placeholder:'Abomey-Calavi, Bénin' },
    { id:'experience', label:'Expérience', placeholder:'2 à 4 ans' },
    { id:'excerpt', label:'Accroche', type:'textarea', placeholder:'Une ou deux phrases affichées dans la liste.' },
  ], async function(vals){
    await api('/api/admin/jobs', { method:'POST', body: JSON.stringify(vals) });
    toast('Offre créée en brouillon','success');
    RC_ONGLET = 'offres'; loadRecrutement();
  });
}


// =================== ÉQUIPE ===================
var TEAM = [];
function initials(name) { return String(name || '?').trim().split(/\s+/).slice(0,2).map(function(w){ return w[0]; }).join('').toUpperCase(); }
async function loadTeam() {
  var grid = document.getElementById('teamGrid');
  if (!grid) return;
  grid.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    var data = await api('/api/admin/team');
    TEAM = data.team || [];
    if (!TEAM.length) { grid.innerHTML = '<div class="empty"><span class="material-symbols-outlined">groups</span><p>Aucun membre</p></div>'; return; }
    grid.innerHTML = TEAM.map(function(m){
      var roleTag = m.role === 'admin' ? '<span class="member-tag member-tag--admin">Admin</span>' : '<span class="member-tag member-tag--employee">Employé</span>';
      var loadTag = '<span class="member-tag member-tag--load">' + (m.openTasks || 0) + ' tâche' + ((m.openTasks||0) > 1 ? 's' : '') + '</span>';
      return '<div class="member-card' + (m.isActive ? '' : ' is-inactive') + '">' +
        '<div class="member-card__top">' +
          '<div class="member-card__avatar">' + initials(m.name) + '</div>' +
          '<div><div class="member-card__name">' + escape(m.name) + '</div><div class="member-card__poste">' + escape(m.poste || (m.role === 'admin' ? 'Administrateur' : 'Employé')) + '</div></div>' +
        '</div>' +
        '<div class="member-card__tags">' + roleTag + loadTag + (m.isActive ? '' : '<span class="member-tag member-tag--load">Désactivé</span>') +
          (m.invitePending ? '<span class="member-tag member-tag--load">' + (m.inviteExpired ? 'Invitation expirée' : 'Invitation envoyée') + '</span>' : '') + '</div>' +
        '<div class="member-card__row"><span class="material-symbols-outlined">mail</span>' + escape(m.email) + '</div>' +
        (m.phone ? '<div class="member-card__row"><span class="material-symbols-outlined">call</span>' + escape(m.phone) + '</div>' : '') +
        (m.department ? '<div class="member-card__row"><span class="material-symbols-outlined">apartment</span>' + escape(m.department) + '</div>' : '') +
        (m.hiredAt ? '<div class="member-card__row"><span class="material-symbols-outlined">event</span>Depuis le ' + fmtDate(m.hiredAt) + '</div>' : '') +
        '<div class="member-card__actions">' +
          '<button class="btn btn--ghost btn--sm" onclick="openMemberEditor(\'' + m._id + '\')"><span class="material-symbols-outlined">edit</span> Modifier</button>' +
          (m.invitePending && m.isActive ? '<button class="btn btn--ghost btn--sm" onclick="resendInvite(\'' + m._id + '\')"><span class="material-symbols-outlined">forward_to_inbox</span> Renvoyer l’invitation</button>' : '') +
          '<button class="btn btn--ghost btn--sm" style="color:var(--danger);margin-left:auto;" onclick="deleteMember(\'' + m._id + '\',\'' + escape(m.name).replace(/'/g,"\\'") + '\')"><span class="material-symbols-outlined">delete</span></button>' +
        '</div></div>';
    }).join('');
  } catch(e) { grid.innerHTML = '<div class="empty" style="color:var(--danger);">Erreur : ' + escape(e.message) + '</div>'; }
}

function openMemberEditor(id) {
  var m = id ? TEAM.find(function(x){ return x._id === id; }) : null;
  var old = document.getElementById('memberModal'); if (old) old.remove();
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:0.6rem 0.8rem;border-radius:var(--r-sm);font-size:0.9rem;';
  var lbl = 'display:block;font-size:0.78rem;font-weight:600;margin:0.9rem 0 0.35rem;color:var(--text-muted);font-family:var(--font-ui);';
  var mod = document.createElement('div'); mod.id = 'memberModal';
  mod.className = 'modal';
  mod.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:34rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;"><div class="modal__title">' + (m ? 'Modifier le membre' : 'Nouveau membre') + '</div>' +
    '<button onclick="document.getElementById(\'memberModal\').remove()" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    '<label style="' + lbl + '">Nom complet *</label><input id="mbName" style="' + inp + '" value="' + escape(m ? m.name : '') + '">' +
    '<label style="' + lbl + '">E-mail *</label><input id="mbEmail" type="email" style="' + inp + '" value="' + escape(m ? m.email : '') + '"' + (m ? ' disabled' : '') + '>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">' +
      '<div><label style="' + lbl + '">Poste</label><input id="mbPoste" style="' + inp + '" placeholder="Chargé de prospection" value="' + escape(m ? m.poste : '') + '"></div>' +
      '<div><label style="' + lbl + '">Pôle</label><input id="mbDept" style="' + inp + '" placeholder="Commercial" value="' + escape(m ? m.department : '') + '"></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">' +
      '<div><label style="' + lbl + '">Téléphone</label><input id="mbPhone" style="' + inp + '" value="' + escape(m ? m.phone : '') + '"></div>' +
      '<div><label style="' + lbl + '">Rôle</label><select id="mbRole" style="' + inp + '"><option value="admin"' + (!m || m.role === 'admin' ? ' selected' : '') + '>Administrateur (accès complet)</option><option value="employee"' + (m && m.role === 'employee' ? ' selected' : '') + '>Employé (sans connexion)</option></select></div>' +
    '</div>' +
    (m ? '<label style="' + lbl + '">Nouveau mot de passe (laisser vide pour ne pas changer)</label><input id="mbPass" type="text" style="' + inp + '" placeholder="••••••••">'
       : '<p style="margin:0.9rem 0 0;padding:0.7rem 0.85rem;border-radius:var(--r-sm);background:var(--accent-soft);font-size:0.84rem;line-height:1.5;"><span class="material-symbols-outlined" style="font-size:1.1rem;vertical-align:-0.25rem;">forward_to_inbox</span> Le collaborateur recevra un e-mail avec un lien personnel (valable 7 jours) pour créer son mot de passe. Seuls les <strong>administrateurs</strong> peuvent se connecter au tableau de bord.</p>') +
    '<label style="' + lbl + '">Note interne / compétences</label><textarea id="mbBio" rows="2" style="' + inp + 'resize:vertical;font-family:inherit;">' + escape(m ? m.bio : '') + '</textarea>' +
    (m ? '<label style="display:flex;align-items:center;gap:0.5rem;margin-top:0.9rem;font-size:0.85rem;cursor:pointer;"><input type="checkbox" id="mbActive"' + (m.isActive ? ' checked' : '') + '> Compte actif (peut se connecter)</label>' : '') +
    '<div class="modal__foot">' +
      '<button class="btn btn--ghost btn--sm" onclick="document.getElementById(\'memberModal\').remove()">Annuler</button>' +
      '<button class="btn btn--sm" id="mbSave">' + (m ? 'Enregistrer' : 'Inviter le collaborateur') + '</button>' +
    '</div></div>';
  document.body.appendChild(mod);
  document.getElementById('mbSave').onclick = function(){ saveMember(id); };
}

async function saveMember(id) {
  var payload = {
    name: document.getElementById('mbName').value.trim(),
    poste: document.getElementById('mbPoste').value.trim(),
    department: document.getElementById('mbDept').value.trim(),
    phone: document.getElementById('mbPhone').value.trim(),
    role: document.getElementById('mbRole').value,
    bio: document.getElementById('mbBio').value.trim(),
  };
  var passEl = document.getElementById('mbPass');
  var pass = passEl ? passEl.value : '';
  if (pass) payload.password = pass;
  var activeEl = document.getElementById('mbActive'); if (activeEl) payload.isActive = activeEl.checked;
  if (!payload.name) { toast('Nom requis', 'error'); return; }
  try {
    if (id) await api('/api/admin/team/' + id, { method: 'PATCH', body: payload });
    else {
      payload.email = document.getElementById('mbEmail').value.trim();
      if (!payload.email) { toast('E-mail requis', 'error'); return; }
      payload.invite = true;
      var created = await api('/api/admin/team', { method: 'POST', body: payload });
      if (!created.invited) toast('Membre ajouté (sans accès au tableau de bord) ✓', 'success');
      else toast(created.emailSent ? 'Invitation envoyée à ' + payload.email + ' ✓' : 'Membre créé, mais l’e-mail n’est pas parti : utilisez « Renvoyer l’invitation ».', created.emailSent ? 'success' : 'error');
      document.getElementById('memberModal').remove();
      loadTeam();
      return;
    }
    toast('Membre enregistré ✓', 'success');
    document.getElementById('memberModal').remove();
    loadTeam();
  } catch(e) { toast(e.message || 'Erreur', 'error'); }
}

async function resendInvite(id) {
  try { await api('/api/admin/team/' + id + '/invite', { method: 'POST' }); toast('Nouvelle invitation envoyée ✓', 'success'); loadTeam(); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}

async function deleteMember(id, name) {
  if (!confirm('Supprimer ' + name + ' ? Ses tâches seront détachées.')) return;
  try { await api('/api/admin/team/' + id, { method: 'DELETE' }); toast('Membre supprimé', 'success'); loadTeam(); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}

// =================== TÂCHES ===================
var TASKS = [];
var TASK_COLS = [
  { key: 'a_faire', label: 'À faire', icon: 'radio_button_unchecked' },
  { key: 'en_cours', label: 'En cours', icon: 'pending' },
  { key: 'en_revue', label: 'En revue', icon: 'rate_review' },
  { key: 'bloque', label: 'Bloqué', icon: 'block' },
  { key: 'termine', label: 'Terminé', icon: 'check_circle' },
];
async function loadTasks() {
  var board = document.getElementById('tasksBoard');
  if (!board) return;
  board.innerHTML = '<div class="empty">Chargement…</div>';
  try {
    if (!TEAM.length) { try { var td = await api('/api/admin/team'); TEAM = td.team || []; } catch(e){} }
    var data = await api('/api/admin/tasks');
    TASKS = data.tasks || [];
    var counts = data.counts || {};
    board.innerHTML = TASK_COLS.map(function(col){
      var cards = TASKS.filter(function(t){ return t.status === col.key; }).map(renderTaskCard).join('');
      return '<div class="task-col">' +
        '<div class="task-col__head"><span><span class="material-symbols-outlined" style="font-size:1rem;vertical-align:middle;">' + col.icon + '</span> ' + col.label + '</span><span class="task-col__count">' + (counts[col.key] || 0) + '</span></div>' +
        (cards || '<div style="font-size:0.74rem;color:var(--text-faint);text-align:center;padding:0.8rem 0;">—</div>') +
      '</div>';
    }).join('');
  } catch(e) { board.innerHTML = '<div class="empty" style="color:var(--danger);">Erreur : ' + escape(e.message) + '</div>'; }
}
function renderTaskCard(t) {
  var late = t.dueDate && t.status !== 'termine' && new Date(t.dueDate) < new Date();
  var due = t.dueDate ? '<span class="task-card__due' + (late ? ' is-late' : '') + '"><span class="material-symbols-outlined">schedule</span>' + fmtDate(t.dueDate) + '</span>' : '';
  var who = t.assignedToName && t.assignedToName !== '(non assigné)' ? '<span class="task-card__assignee"><span class="material-symbols-outlined" style="font-size:0.85rem;">person</span>' + escape(t.assignedToName) + '</span>' : '<span class="task-card__assignee" style="color:var(--text-faint);">non assigné</span>';
  return '<div class="task-card task-card--' + t.priority + '" onclick="openTaskEditor(\'' + t._id + '\')">' +
    '<div class="task-card__title">' + escape(t.title) + '</div>' +
    '<div class="task-card__meta">' + who + due + '</div></div>';
}
function openTaskEditor(id) {
  var t = id ? TASKS.find(function(x){ return x._id === id; }) : null;
  var old = document.getElementById('taskModal'); if (old) old.remove();
  var inp = 'width:100%;background:var(--field-bg);border:1px solid var(--border-2);color:var(--text);padding:0.6rem 0.8rem;border-radius:var(--r-sm);font-size:0.9rem;';
  var lbl = 'display:block;font-size:0.78rem;font-weight:600;margin:0.9rem 0 0.35rem;color:var(--text-muted);font-family:var(--font-ui);';
  var dueVal = t && t.dueDate ? new Date(t.dueDate).toISOString().slice(0,10) : '';
  var teamOpts = '<option value="">— Non assigné —</option>' + TEAM.map(function(m){ return '<option value="' + m._id + '"' + (t && String(t.assignedTo) === String(m._id) ? ' selected' : '') + '>' + escape(m.name) + (m.poste ? ' (' + escape(m.poste) + ')' : '') + '</option>'; }).join('');
  function opt(val, label, cur){ return '<option value="' + val + '"' + (cur === val ? ' selected' : '') + '>' + label + '</option>'; }
  var mod = document.createElement('div'); mod.id = 'taskModal';
  mod.className = 'modal';
  mod.innerHTML = '<div style="background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:1.6rem;max-width:34rem;width:100%;margin:auto;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;"><div class="modal__title">' + (t ? 'Modifier la tâche' : 'Nouvelle tâche') + '</div>' +
    '<button onclick="document.getElementById(\'taskModal\').remove()" class="modal__close" aria-label="Fermer"><span class="material-symbols-outlined">close</span></button></div>' +
    '<label style="' + lbl + '">Titre *</label><input id="tkTitle" style="' + inp + '" value="' + escape(t ? t.title : '') + '">' +
    '<label style="' + lbl + '">Description</label><textarea id="tkDesc" rows="3" style="' + inp + 'resize:vertical;font-family:inherit;">' + escape(t ? t.description : '') + '</textarea>' +
    '<label style="' + lbl + '">Assigner à</label><select id="tkAssign" style="' + inp + '">' + teamOpts + '</select>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">' +
      '<div><label style="' + lbl + '">Statut</label><select id="tkStatus" style="' + inp + '">' + opt('a_faire','À faire',t?t.status:'a_faire') + opt('en_cours','En cours',t?t.status:'') + opt('en_revue','En revue',t?t.status:'') + opt('bloque','Bloqué',t?t.status:'') + opt('termine','Terminé',t?t.status:'') + '</select></div>' +
      '<div><label style="' + lbl + '">Priorité</label><select id="tkPrio" style="' + inp + '">' + opt('basse','Basse',t?t.priority:'') + opt('normale','Normale',t?t.priority:'normale') + opt('haute','Haute',t?t.priority:'') + opt('urgente','Urgente',t?t.priority:'') + '</select></div>' +
    '</div>' +
    '<label style="' + lbl + '">Échéance</label><input id="tkDue" type="date" style="' + inp + '" value="' + dueVal + '">' +
    '<div style="display:flex;gap:0.5rem;justify-content:' + (t ? 'space-between' : 'flex-end') + ';align-items:center;margin-top:1.3rem;">' +
      (t ? '<button class="btn btn--ghost btn--sm btn--danger" onclick="deleteTask(\'' + t._id + '\')"><span class="material-symbols-outlined">delete</span> Supprimer</button>' : '') +
      '<div style="display:flex;gap:0.5rem;"><button class="btn btn--ghost btn--sm" onclick="document.getElementById(\'taskModal\').remove()">Annuler</button>' +
      '<button class="btn btn--sm" id="tkSave">' + (t ? 'Enregistrer' : 'Créer') + '</button></div>' +
    '</div></div>';
  document.body.appendChild(mod);
  document.getElementById('tkSave').onclick = function(){ saveTask(id); };
}
async function saveTask(id) {
  var payload = {
    title: document.getElementById('tkTitle').value.trim(),
    description: document.getElementById('tkDesc').value.trim(),
    assignedTo: document.getElementById('tkAssign').value || null,
    status: document.getElementById('tkStatus').value,
    priority: document.getElementById('tkPrio').value,
    dueDate: document.getElementById('tkDue').value || null,
  };
  if (!payload.title) { toast('Titre requis', 'error'); return; }
  try {
    if (id) await api('/api/admin/tasks/' + id, { method: 'PATCH', body: payload });
    else await api('/api/admin/tasks', { method: 'POST', body: payload });
    toast('Tâche enregistrée ✓', 'success');
    document.getElementById('taskModal').remove();
    loadTasks();
  } catch(e) { toast(e.message || 'Erreur', 'error'); }
}
async function deleteTask(id) {
  if (!confirm('Supprimer cette tâche ?')) return;
  try { await api('/api/admin/tasks/' + id, { method: 'DELETE' }); toast('Tâche supprimée', 'success'); var mo = document.getElementById('taskModal'); if (mo) mo.remove(); loadTasks(); }
  catch(e) { toast(e.message || 'Erreur', 'error'); }
}

