// ============================================================
// NUMÉROS — écrire sur WhatsApp ou appeler les entreprises trouvées
// ============================================================
var NU = { view: 'todo', type: '', q: '', page: 1, req: 0, rows: {}, timer: null };
var NU_STATUS = { '': 'À contacter', contacte: 'Contacté', interesse: 'Intéressé', pas_interesse: 'Pas intéressé' };

function nuQuery(extra) {
  return '/api/admin/prospection/phones?view=' + encodeURIComponent(NU.view) + (NU.type ? '&type=' + NU.type : '') + (NU.q ? '&q=' + encodeURIComponent(NU.q) : '') + extra;
}
function nuFilter(view, btn) {
  NU.view = view;
  btn.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
  loadNumeros(1);
}
function nuType(v) { NU.type = v; loadNumeros(1); }
function nuSearch(v) { clearTimeout(NU.timer); NU.timer = setTimeout(function () { NU.q = v.trim(); loadNumeros(1); }, 350); }

async function loadNumeros(page) {
  NU.page = page || 1;
  var req = ++NU.req, body = document.getElementById('nuBody'), pager = document.getElementById('nuPager');
  try {
    var d = await api(nuQuery('&page=' + NU.page));
    if (req !== NU.req) return;
    NU.rows = {};
    d.phones.forEach(function (p) { NU.rows[p.id] = p; });
    document.getElementById('nuCount').textContent = Number(d.total).toLocaleString('fr-FR') + (d.total > 1 ? ' numéros' : ' numéro');
    body.innerHTML = d.phones.length ? d.phones.map(nuRow).join('') : '<tr><td colspan="4" class="empty">Aucun numéro ici</td></tr>';
    pager.innerHTML = d.pages > 1 ? '<button type="button" class="btn btn--ghost btn--sm"' + (d.page <= 1 ? ' disabled' : '') + ' onclick="loadNumeros(' + (d.page - 1) + ')">Précédent</button><span>Page ' + d.page + ' sur ' + d.pages + '</span><button type="button" class="btn btn--ghost btn--sm"' + (d.page >= d.pages ? ' disabled' : '') + ' onclick="loadNumeros(' + (d.page + 1) + ')">Suivant</button>' : '';
  } catch (e) { if (req === NU.req) body.innerHTML = '<tr><td colspan="4" class="empty empty--error" role="alert">' + escape(e.message) + '</td></tr>'; }
}
function nuRow(p) {
  var id = escape(String(p.id)), name = escape(p.name);
  var kind = p.whatsapp ? '<span class="tag tag--ok">WhatsApp</span>' : p.type === 'fixe' ? '<span class="tag">Fixe</span>' : p.type === 'mobile' ? '<span class="tag">Mobile</span>' : '';
  return '<tr><td><button type="button" class="nu-name" onclick="prOpenProspect(\'' + id + '\')">' + name + '</button><div class="muted">' + escape([p.trade, p.city].filter(Boolean).join(' · ')) + '</div></td>' +
    '<td><span class="nu-tel">' + escape(p.label) + '</span> ' + kind + '</td>' +
    '<td><select class="filter" id="nuS-' + id + '" aria-label="Suivi de ' + name + '" onchange="nuSetStatus(\'' + id + '\',this.value)">' + Object.keys(NU_STATUS).map(function (k) { return '<option value="' + k + '"' + (k === p.status ? ' selected' : '') + '>' + NU_STATUS[k] + '</option>'; }).join('') + '</select></td>' +
    '<td><div class="row row--end nu-actions">' +
      (p.wa ? '<a class="btn btn--whatsapp btn--sm" href="' + escape(p.wa) + '" target="_blank" rel="noopener noreferrer" aria-label="Écrire à ' + name + ' sur WhatsApp" onclick="nuContacted(\'' + id + '\')"><span class="material-symbols-outlined" aria-hidden="true">chat</span> Écrire</a>' : '') +
      '<a class="btn btn--ghost btn--sm btn--icon" href="tel:' + escape(p.tel) + '" title="Appeler" aria-label="Appeler ' + name + '"><span class="material-symbols-outlined" aria-hidden="true">call</span></a>' +
      '<button type="button" class="btn btn--ghost btn--sm btn--icon" title="Copier le numéro" aria-label="Copier le numéro de ' + name + '" onclick="copyText(\'' + escape(p.tel) + '\',\'Numéro copié\')"><span class="material-symbols-outlined" aria-hidden="true">content_copy</span></button>' +
    '</div></td></tr>';
}
// Ouvrir WhatsApp vaut « contacté » : la ligne reste affichée, le suivi se corrige dans la liste.
function nuContacted(id) { var p = NU.rows[id]; if (p && !p.status) nuSetStatus(id, 'contacte'); }
async function nuSetStatus(id, status) {
  var p = NU.rows[id], sel = document.getElementById('nuS-' + id), before = p ? p.status : '';
  try {
    await api('/api/admin/prospection/phones/' + id, { method: 'POST', body: { status: status, from: before } });
    if (p) p.status = status;
    if (sel) sel.value = status;
    toast(status === 'interesse' ? 'Ajouté à vos prospects' : NU_STATUS[status], 'success');
  } catch (e) { if (sel) sel.value = before; toast(e.message, 'error'); if (e.status === 409) loadNumeros(NU.page); }
}
async function nuCopyAll(btn) {
  btn.disabled = true;
  try {
    var d = await api(nuQuery('&all=1'));
    if (!d.phones.length) return toast('Aucun numéro à copier', 'error');
    copyText(d.phones.map(function (p) { return [p.name, p.trade, p.city].map(function (x) { return String(x || '').replace(/[\t\r\n]+/g, ' ').trim().replace(/^[=+@-]/, "'$&"); }).concat(p.tel).join('\t'); }).join('\n'), d.phones.length + ' numéros copiés, à coller dans un tableur');
  } catch (e) { toast(e.message, 'error'); } finally { btn.disabled = false; }
}
