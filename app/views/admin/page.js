// Assemble la page d'administration une fois par démarrage : fenêtres, scripts et
// numéro de version (empreinte des fichiers) pour que le navigateur recharge après une mise à jour.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ASSETS = path.join(__dirname, 'assets');
// L'ordre compte : core d'abord, shell en dernier.
const SCRIPTS = ['core', 'accueil', 'mail', 'messagerie', 'ventes', 'prospection', 'numeros', 'projets', 'finances', 'contenu', 'equipe', 'assistant', 'shell'];

let html = null;
function adminPage() {
  if (html && process.env.NODE_ENV === 'production') return html;
  const files = fs.readdirSync(ASSETS).filter((f) => /\.(js|css)$/.test(f)).sort();
  const v = crypto.createHash('sha256').update(files.map((f) => fs.readFileSync(path.join(ASSETS, f))).join('')).digest('hex').slice(0, 10);
  html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
    .replace('__MODALS__', () => fs.readFileSync(path.join(__dirname, 'modals.html'), 'utf8'))
    .replace('__SCRIPTS__', () => SCRIPTS.map((s) => `<script src="/api/admin/assets/${s}.js?v=${v}" defer></script>`).join('\n'))
    .replace('__V__', v);
  return html;
}

module.exports = { adminPage, ASSETS };
