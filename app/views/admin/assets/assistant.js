// =================== ASSISTANT IA ===================
var AI_MODE = 'chef';
var AI_HISTORY = [];          // messages de la conversation ouverte
var AI_CONVO_ID = null;       // id de la conversation en cours (null = nouvelle, pas encore enregistrée)
var AI_MAIL = false;           // un e-mail a été lu dans cette conversation : toute action demande confirmation
var AI_CONVOS = [];           // liste des conversations du mode courant
var AI_BUSY = false;
var AI_INIT_DONE = false;
var AI_MODE_LABELS = { chef: 'Pilotage', commercial: 'Commercial', redacteur: 'Rédaction', analyste: 'Analyse',
  analyse: 'Analyse', redaction: 'Rédaction', equipe: 'Pilotage', libre: 'Pilotage' };
var AI_SUGGESTIONS = {
  chef: ['Quelles sont mes priorités aujourd’hui ?', 'Quels e-mails attendent une réponse ?', 'Où en sont les projets ?'],
  commercial: ['Qui relancer cette semaine ?', 'Cherche les derniers e-mails de mes prospects', 'Prépare un devis'],
  redacteur: ['Propose trois sujets d’articles', 'Rédige un article sur le SEO local à Cotonou'],
  analyste: ['Fais le point financier du mois', 'Quelles factures sont en retard ?'],
};
function initAssistant() {
  if (!AI_INIT_DONE) {
    AI_INIT_DONE = true;
    // Sous-menu : choix de l'IA
    document.querySelectorAll('#aiModeMenu .ai-mode-item').forEach(function(b){
      b.onclick = function(){ setAiMode(b.dataset.mode); };
    });
    document.getElementById('aiNewBtn').onclick = function(){ newConvo(); };
    var tgl = document.getElementById('aiSideToggle');
    if (tgl) tgl.onclick = function(){ document.getElementById('aiSidebar').classList.toggle('is-open'); };
    var input = document.getElementById('aiInput');
    input.addEventListener('input', function(){ input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 144) + 'px'; });
    input.addEventListener('keydown', function(e){ if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); aiSend(); } });
    document.getElementById('aiSend').onclick = aiSend;
  }
  if (!AI_CONVO_ID && !AI_HISTORY.length) newConvo();
  loadConvos();
  aiLoadPending();
}
// Actions préparées plus tôt et toujours en attente : visibles quelle que soit la conversation.
function aiLoadPending() {
  api('/api/admin/pending-actions').then(function (d) { (d.actions || []).forEach(function (p) { if (!document.getElementById('pa-' + p.id)) aiRenderPending(p); }); }).catch(function () {});
}
function setAiMode(mode) {
  AI_MODE = mode;
  document.querySelectorAll('#aiModeMenu .ai-mode-item').forEach(function(x){ x.classList.toggle('is-active', x.dataset.mode === mode); });
  newConvo();
  loadConvos();
}
async function loadConvos() {
  var box = document.getElementById('aiConvos');
  if (!box) return;
  try {
    var d = await api('/api/admin/conversations?mode=' + AI_MODE);
    AI_CONVOS = d.conversations || [];
    renderConvos();
  } catch(e) { box.innerHTML = '<div class="ai-convos-empty">Erreur de chargement</div>'; }
}
function renderConvos() {
  var box = document.getElementById('aiConvos');
  if (!AI_CONVOS.length) { box.innerHTML = '<div class="ai-convos-empty">Aucune conversation</div>'; return; }
  box.innerHTML = AI_CONVOS.map(function(c){
    var active = c._id === AI_CONVO_ID ? ' is-active' : '';
    return '<div class="ai-convo' + active + '" onclick="openConvo(\'' + c._id + '\')">' +
      '<div class="ai-convo__body"><div class="ai-convo__title">' + escape(c.title || 'Sans titre') + '</div>' +
      '<div class="ai-convo__date">' + aiRelDate(c.updatedAt) + '</div></div>' +
      '<button class="ai-convo__del" title="Supprimer" onclick="deleteConvo(event,\'' + c._id + '\')"><span class="material-symbols-outlined">delete</span></button>' +
    '</div>';
  }).join('');
}
function aiRelDate(d) {
  var diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 60) return 'à l\'instant';
  if (diff < 3600) return Math.floor(diff/60) + ' min';
  if (diff < 86400) return Math.floor(diff/3600) + ' h';
  if (diff < 604800) return Math.floor(diff/86400) + ' j';
  return fmtDate(d);
}
async function openConvo(id) {
  try {
    var d = await api('/api/admin/conversations/' + id);
    var c = d.conversation;
    AI_CONVO_ID = c._id; AI_MAIL = c.mailSeen === true;
    AI_MODE = c.mode;
    AI_HISTORY = (c.messages || []).map(function(m){ return { role: m.role, content: m.content }; });
    document.querySelectorAll('#aiModeMenu .ai-mode-item').forEach(function(x){ x.classList.toggle('is-active', x.dataset.mode === AI_MODE); });
    renderAiMessages();
    aiLoadPending();
    updateAiHead(c.title);
    renderConvos();
    document.getElementById('aiSidebar').classList.remove('is-open');
  } catch(e) { toast(e.message || 'Erreur', 'error'); }
}
function newConvo() {
  AI_CONVO_ID = null; AI_MAIL = false;
  AI_HISTORY = [];
  renderAiWelcome();
  aiLoadPending();
  updateAiHead('Nouvelle conversation');
  renderConvos();
  document.getElementById('aiSidebar').classList.remove('is-open');
}
async function deleteConvo(ev, id) {
  ev.stopPropagation();
  if (!confirm('Supprimer cette conversation ?')) return;
  try {
    await api('/api/admin/conversations/' + id, { method: 'DELETE' });
    if (id === AI_CONVO_ID) newConvo();
    loadConvos();
  } catch(e) { toast(e.message || 'Erreur', 'error'); }
}
function updateAiHead(title) {
  var t = document.getElementById('aiHeadTitle'); if (t) t.textContent = title || 'Nouvelle conversation';
  var s = document.getElementById('aiHeadSub'); if (s) s.textContent = AI_MODE_LABELS[AI_MODE] || '';
}
function renderAiMessages() {
  var chat = document.getElementById('aiChat');
  chat.innerHTML = '';
  if (!AI_HISTORY.length) { renderAiWelcome(); return; }
  AI_HISTORY.forEach(function(m){ aiAppendMessage(m.role, m.content); });
}
function renderAiWelcome() {
  document.getElementById('aiChat').innerHTML = '<div class="ai-welcome" id="aiWelcome"><h2>Que puis-je faire ?</h2><div class="ai-suggest">' +
    (AI_SUGGESTIONS[AI_MODE] || []).map(function(s){ return '<button type="button" onclick="aiQuick(this)">' + escape(s) + '</button>'; }).join('') + '</div></div>';
}
function aiQuick(btn) { document.getElementById('aiInput').value = btn.textContent; aiSend(); }

// Carte « Confirmer / Annuler » pour une action sensible préparée par un agent.
function aiRenderPending(p) {
  var chat = document.getElementById('aiChat');
  if (!chat) return;
  var eleve = p.risk === 'eleve';
  var card = document.createElement('div');
  card.className = 'ai-pending';
  card.id = 'pa-' + p.id;
  card.style.cssText = 'align-self:flex-start;max-width:92%;margin:.35rem 0;padding:.9rem 1rem;border-radius:12px;background:var(--bg-2);border:1px solid ' + (eleve ? 'rgba(248,113,113,.45)' : 'rgba(255,85,0,.4)') + ';';
  card.innerHTML =
    '<div style="display:flex;align-items:center;gap:.45rem;font-family:var(--font-display);font-weight:700;font-size:.85rem;color:' + (eleve ? 'var(--danger)' : 'var(--accent)') + ';margin-bottom:.5rem;">' +
      '<span class="material-symbols-outlined" style="font-size:1rem;">' + (eleve ? 'warning' : 'task_alt') + '</span>' +
      (eleve ? 'Irréversible, à confirmer' : 'À confirmer') + '</div>' +
    '<div style="font-size:.92rem;line-height:1.5;margin-bottom:.8rem;max-height:18rem;overflow-y:auto;overflow-wrap:anywhere;">' + escape(p.summary || p.tool).replace(/\n/g, '<br>') + '</div>' +
    '<div class="row" data-btns>' +
      '<button class="btn btn--sm" onclick="aiDecidePending(\'' + p.id + '\',\'confirmer\')"><span class="material-symbols-outlined">check</span> Confirmer</button>' +
      '<button class="btn btn--ghost btn--sm" onclick="aiDecidePending(\'' + p.id + '\',\'refuser\')">Annuler</button>' +
    '</div>';
  chat.appendChild(card);
  chat.scrollTop = chat.scrollHeight;
}

async function aiDecidePending(id, decision) {
  var card = document.getElementById('pa-' + id);
  var btns = card ? card.querySelector('[data-btns]') : null;
  if (btns) btns.innerHTML = '<span style="font-size:.85rem;color:var(--text-muted);">Traitement…</span>';
  try {
    var r = await api('/api/admin/pending-actions/' + id, { method: 'POST', body: { decision: decision } });
    if (btns) {
      var ok = r.status === 'confirmee';
      var refuse = r.status === 'refusee';
      btns.innerHTML = '<span style="font-size:.85rem;color:' + (ok ? 'var(--success)' : refuse ? 'var(--text-muted)' : 'var(--danger)') + ';">' +
        escape(r.message || '') + '</span>';
    }
    refreshCounts();
    if (r.status === 'confirmee') { TEAM = []; TASKS = []; toast(r.message || 'Action exécutée', 'success'); }
  } catch (e) {
    if (btns) btns.innerHTML = '<span style="font-size:.85rem;color:var(--danger);">' + escape((e && e.message) || 'Erreur') + '</span>';
  }
}
// Crée la conversation en base si nécessaire puis sauvegarde l'historique courant.
async function aiPersist() {
  try {
    if (!AI_CONVO_ID) {
      var created = await api('/api/admin/conversations', { method: 'POST', body: { mode: AI_MODE } });
      AI_CONVO_ID = created.conversation._id;
    }
    var saved = await api('/api/admin/conversations/' + AI_CONVO_ID, { method: 'PATCH', body: { messages: AI_HISTORY, mode: AI_MODE, mailSeen: AI_MAIL } });
    updateAiHead(saved.conversation.title);
    loadConvos();
  } catch(e) { /* sauvegarde silencieuse : ne bloque pas le chat */ }
}
function aiRenderMarkdown(text) {
  var html = escape(text);
  // blocs de code
  html = html.replace(/```([\s\S]*?)```/g, function(_, c){ return '<pre><code>' + c.trim() + '</code></pre>'; });
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // tableaux Markdown : | a | b | suivi de | --- | --- |
  html = html.replace(/(?:^|\n)(\|[^\n]+\|)\n\|[ :|-]+\|\n((?:\|[^\n]+\|(?:\n|$))+)/g, function(_, header, rows){
    function cells(line){ return line.trim().replace(/^\||\|$/g, '').split('|').map(function(c){ return c.trim(); }); }
    var th = cells(header).map(function(c){ return '<th>' + c + '</th>'; }).join('');
    var trs = rows.trim().split('\n').map(function(r){ return '<tr>' + cells(r).map(function(c){ return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('');
    return '\n<table class="ai-table"><thead><tr>' + th + '</tr></thead><tbody>' + trs + '</tbody></table>\n';
  });
  // titres
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>').replace(/^## (.+)$/gm, '<h2>$1</h2>');
  // listes
  html = html.replace(/(?:^|\n)((?:[-*] .+(?:\n|$))+)/g, function(m){
    var items = m.trim().split('\n').map(function(l){ return '<li>' + l.replace(/^[-*]\s+/, '') + '</li>'; }).join('');
    return '<ul>' + items + '</ul>';
  });
  html = html.replace(/(?:^|\n)((?:\d+\. .+(?:\n|$))+)/g, function(m){
    var items = m.trim().split('\n').map(function(l){ return '<li>' + l.replace(/^\d+\.\s+/, '') + '</li>'; }).join('');
    return '<ol>' + items + '</ol>';
  });
  // paragraphes (lignes restantes)
  html = html.split(/\n{2,}/).map(function(blk){
    if (/^\s*<(h2|h3|ul|ol|pre|table)/.test(blk)) return blk;
    return '<p>' + blk.replace(/\n/g, '<br>') + '</p>';
  }).join('');
  return html;
}
function aiAppendMessage(role, text) {
  var chat = document.getElementById('aiChat');
  var w = document.getElementById('aiWelcome'); if (w) w.remove();
  var div = document.createElement('div');
  div.className = 'ai-msg ai-msg--' + (role === 'user' ? 'user' : 'ai');
  var body = role === 'user' ? '<p>' + escape(text).replace(/\n/g, '<br>') + '</p>' : aiRenderMarkdown(text);
  var actions = role === 'assistant' ? '<div class="ai-msg__actions"><button class="ai-copy" onclick="aiCopy(this)"><span class="material-symbols-outlined">content_copy</span> Copier</button></div>' : '';
  div.innerHTML = '<div class="ai-msg__avatar">' + (role === 'user' ? 'Moi' : 'IA') + '</div><div style="max-width:80%;"><div class="ai-msg__bubble">' + body + '</div>' + actions + '</div>';
  if (role === 'assistant') div.querySelector('.ai-msg__bubble').dataset.raw = text;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return div;
}
function aiCopy(btn) {
  var bubble = btn.closest('.ai-msg').querySelector('.ai-msg__bubble');
  navigator.clipboard.writeText(bubble.dataset.raw || bubble.textContent).then(function(){ toast('Copié ✓', 'success'); });
}
function aiShowTyping() {
  var chat = document.getElementById('aiChat');
  var div = document.createElement('div');
  div.className = 'ai-msg ai-msg--ai'; div.id = 'aiTyping';
  div.innerHTML = '<div class="ai-msg__avatar">IA</div><div class="ai-msg__bubble"><div class="ai-typing"><span></span><span></span><span></span></div></div>';
  chat.appendChild(div); chat.scrollTop = chat.scrollHeight;
}
// L'IA tourne côté serveur (Groq). Le navigateur envoie l'historique, le serveur gère
// le contexte métier, les outils et la boucle d'agent, puis renvoie { reply, actions }.
async function aiSend() {
  if (AI_BUSY) return;
  var input = document.getElementById('aiInput');
  var text = input.value.trim();
  if (!text) return;
  input.value = ''; input.style.height = 'auto';
  AI_BUSY = true; document.getElementById('aiSend').disabled = true;
  aiAppendMessage('user', text);
  AI_HISTORY.push({ role: 'user', content: text });
  aiShowTyping();
  try {
    var data = await api('/api/admin/assistant', { method: 'POST', body: { agent: AI_MODE, mode: AI_MODE, messages: AI_HISTORY, conversationId: AI_CONVO_ID, mailSeen: AI_MAIL } });
    var t = document.getElementById('aiTyping'); if (t) t.remove();
    AI_MAIL = AI_MAIL || data.mailSeen === true;
    var reply = data.reply || '(réponse vide)';
    if (data.actions && data.actions.length) {
      reply += '\n\n' + data.actions.map(function(a){ return '- ' + a; }).join('\n');
      TEAM = []; TASKS = []; // forcer le rechargement des vues impactées
    }
    aiAppendMessage('assistant', reply);
    AI_HISTORY.push({ role: 'assistant', content: data.reply || reply });
    // Actions sensibles préparées par l'agent : carte de confirmation
    if (data.pending && data.pending.length) data.pending.forEach(aiRenderPending);
    aiPersist(); // sauvegarde la conversation (mémoire)
  } catch(e) {
    var ty = document.getElementById('aiTyping'); if (ty) ty.remove();
    var msg = (e && e.message) ? e.message : String(e);
    aiAppendMessage('assistant', /NO_KEY|pas configuré/i.test(msg) ? 'Je ne suis pas encore activée : il manque la clé de l’IA.' : /NO_CREDIT|crédit/i.test(msg) ? 'Le crédit de l’IA est épuisé.' : /RATE_LIMIT|débit/i.test(msg) ? 'Trop de demandes d’un coup. Réessayez dans quelques secondes.' : msg);
  } finally {
    AI_BUSY = false; document.getElementById('aiSend').disabled = false;
    input.focus();
  }
}

